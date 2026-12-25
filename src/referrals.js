// Referidos con recompensa (mecánica "por diversión", sin anti-trampa: es
// autohosteado y los puntos viven en el store del propio usuario).
//
// - Compartes tu enlace de invitación `#i=<pack(tu pubkey)>`.
// - Quien lo abre te manda un acuse `kind:'referral'` por la cola del proxy.
// - Acumulas las pubkeys ÚNICAS de quienes abrieron (dedup por contacto) en
//   el store; cada referido te suma estrellas-bonus que desbloquean mundos antes.
//
// Reusa el motor común @dotrino/notifications (createShareReceipts
// + onReceipt + packPubkey/unpackPubkey).
import { createShareReceipts, packPubkey, unpackPubkey } from '@dotrino/notifications';
import { ensureConnected, getProxyClient, getMyPublickey } from './connection.js';
import { getIdentity } from './identity.js';
import { getNotificationsController } from './notifications.js';
import { loadDoc, saveDoc, REFERRALS_THREAD, CONSUMED_THREAD } from './store.js';

const BASE = 'https://diamonds.dotrino.com/';
const LS_REF = 'diamonds_referrals';       // cache: pubkeys que abrieron MI link (invitador)
const LS_CONSUMED = 'diamonds_consumed';   // cache: pubkeys de links que YO abrí (consumidor)
const LS_REPORTED = 'diamonds_invited_by'; // (legacy) invitadores ya reportados → migra a consumed
const LS_PENDING = 'diamonds_report_pending'; // invitadores a los que todavía no les salió el aviso

// Recompensa en estrellas-bonus (cuentan para desbloquear mundos):
//  - invitar (que abran tu link) premia más, porque difunde el juego.
//  - consumir (abrir el link de otro) también premia, pero un poco menos.
export const STARS_PER_REFERRAL = 3;
export const STARS_PER_CONSUMED = 1;

/** @typedef {{ referrals: number, consumed: number }} ReferralCounts */

/** @type {Set<string>} */
let _set = new Set();        // referidos (invitador)
/** @type {Set<string>} */
let _consumed = new Set();   // links consumidos (consumidor)
/** @type {(counts: ReferralCounts) => void} */
let _onChange = () => {};
/** @type {import('@dotrino/notifications').ShareReceipts | null} */
let _receipts = null;

/** @returns {number} */
export function referralCount () { return _set.size; }
/** @returns {number} */
export function consumedCount () { return _consumed.size; }
/** @returns {number} */
export function referralBonusStars () { return _set.size * STARS_PER_REFERRAL; }
/** @returns {number} */
export function consumedBonusStars () { return _consumed.size * STARS_PER_CONSUMED; }
/** @param {((counts: ReferralCounts) => void) | null | undefined} fn */
export function onReferralsChange (fn) { _onChange = fn || (() => {}); }

function emit () { try { _onChange({ referrals: _set.size, consumed: _consumed.size }); } catch {} }

function loadLocal () {
  try { const a = JSON.parse(/** @type {string} */ (localStorage.getItem(LS_REF))); if (Array.isArray(a)) _set = new Set(a); } catch {}
  try { const a = JSON.parse(/** @type {string} */ (localStorage.getItem(LS_CONSUMED))); if (Array.isArray(a)) _consumed = new Set(a); } catch {}
  // Migración del flag legacy de invitadores reportados → set de consumidos.
  try { const a = JSON.parse(/** @type {string} */ (localStorage.getItem(LS_REPORTED))); if (Array.isArray(a)) for (const pk of a) _consumed.add(pk); } catch {}
}
function saveSet () { try { localStorage.setItem(LS_REF, JSON.stringify([..._set])); } catch {} }
function saveConsumed () { try { localStorage.setItem(LS_CONSUMED, JSON.stringify([..._consumed])); } catch {} }

/** @param {string | null | undefined} pk */
function addReferral (pk) {
  if (!pk || _set.has(pk)) return;
  _set.add(pk);
  saveSet();
  syncReferrals();
  emit();
}

// Marca un link de OTRO como consumido (me da estrellas-bonus). Dedup por pubkey.
/**
 * @param {string | null | undefined} pk
 * @returns {boolean} true si se contó
 */
function addConsumed (pk) {
  if (!pk || _consumed.has(pk)) return false;
  _consumed.add(pk);
  saveConsumed();
  syncConsumed();
  emit();
  return true;
}

/** @returns {import('@dotrino/notifications').ShareReceipts} */
function receipts () {
  if (!_receipts) {
    _receipts = createShareReceipts({
      proxyClient: () => getProxyClient(),
      identity: () => getIdentity(),
      notifications: getNotificationsController(),
      category: 'referrals',
      onReceipt: (env) => { if (env.kind === 'referral' && env.from && env.from.pubkey) addReferral(env.from.pubkey); },
    });
  }
  return _receipts;
}

/**
 * Mi enlace de invitación (`#i=<pubkey empacada>`), o null si no hay identidad.
 * @returns {Promise<string | null>}
 */
export async function inviteLink () {
  const id = await getIdentity();
  const pk = id && id.me && id.me.publickey;
  if (!pk) return null;
  return BASE + '#i=' + packPubkey(pk);
}

/**
 * Junta un conjunto local con su hilo del almacén y guarda la UNIÓN en los dos (best-effort).
 * Escribir sin leer antes borraría lo que ya había en el almacén y este navegador aún no tiene.
 * @param {string} thread
 * @param {() => Set<string>} current el conjunto vigente: loadLocal() lo reemplaza, así que se lee tras la espera
 * @param {() => void} save guarda el conjunto en localStorage
 * @returns {Promise<void>}
 */
async function mergeRemoteSet (thread, current, save) {
  try {
    const doc = await loadDoc(thread);
    const remote = new Set(Array.isArray(doc) ? doc : []);
    const set = current();
    let changed = false;
    for (const pk of remote) if (!set.has(pk)) { set.add(pk); changed = true; }
    if (changed) { save(); emit(); }
    if (set.size > remote.size) await saveDoc(thread, [...set]);
  } catch (e) { console.warn('[diamonds] could not sync', thread, e); }
}
// En fila: dos escrituras a la vez sobre un hilo se pisan.
let _syncing = Promise.resolve();
function syncReferrals () { _syncing = _syncing.then(() => mergeRemoteSet(REFERRALS_THREAD, () => _set, saveSet)); }
function syncConsumed () { _syncing = _syncing.then(() => mergeRemoteSet(CONSUMED_THREAD, () => _consumed, saveConsumed)); }

/** @returns {string[]} */
function pendingReports () {
  try { const a = JSON.parse(localStorage.getItem(LS_PENDING) || '[]'); return Array.isArray(a) ? a : []; } catch { return []; }
}
/** @param {string[]} list */
function savePending (list) { try { localStorage.setItem(LS_PENDING, JSON.stringify(list)); } catch {} }

async function sendPending () {
  for (const toPubkey of pendingReports()) {
    try {
      await ensureConnected();
      // Sin identificarse el aviso saldría sin remitente y el invitador no podría contarlo.
      if (!getMyPublickey()) return;
      await receipts().report({ toPubkey, kind: 'referral', url: BASE });
      savePending(pendingReports().filter(pk => pk !== toPubkey));
    } catch (e) { console.warn('[diamonds] invite notice not sent, will retry:', e); }
  }
}
let _flushing = Promise.resolve();
/** Manda los avisos a invitadores que no salieron. @returns {Promise<void>} */
function flushReports () { _flushing = _flushing.then(sendPending); return _flushing; }

let _retrying = false;
function retryWhenBack () {
  if (_retrying) return;
  _retrying = true;
  getProxyClient().on('token', () => { flushReports().catch(() => {}); });
  window.addEventListener('online', () => { flushReports().catch(() => {}); });
}

/**
 * Lado AUTOR: cargar el set (local + store), escuchar acuses entrantes. Idempotente.
 */
export async function startReferrals () {
  loadLocal();
  emit();
  // Se escucha ANTES de conectar: el proxio entrega la cola nada más identificarse, y lo que
  // llega sin nadie escuchando se da por recibido y se pierde.
  receipts().start();
  syncReferrals();
  syncConsumed();
  retryWhenBack();
  await ensureConnected();
  await flushReports();
}

/**
 * Lado del que ABRE/CONSUME: si la URL trae `#i=<pubkey>`, cuenta el link como
 * CONSUMIDO (te da estrellas-bonus, dedup por contacto) y avisa al invitador
 * (best-effort). Limpia el hash. No-op si es tu propia invitación.
 */
export async function handleInviteHash () {
  const m = (location.hash || '').match(/[#&]i=([^&]+)/);
  if (!m) return;
  const inviter = unpackPubkey(m[1]);
  try { history.replaceState(null, '', location.pathname + location.search); } catch {}
  if (!inviter) return;
  loadLocal();
  const mine = getMyPublickey() || (await getIdentity().then(id => id && id.me && id.me.publickey).catch(() => null));
  if (mine && mine === inviter) return;   // no auto-consumirse
  if (_consumed.has(inviter)) return;     // ya consumido: no recuenta ni re-reporta
  // 1) Beneficio del consumidor: cuenta local (no necesita red).
  addConsumed(inviter);
  // 2) Avisar al invitador: queda apuntado hasta que el aviso salga (sin red se reintenta).
  savePending([...new Set([...pendingReports(), inviter])]);
  retryWhenBack();
  await flushReports();
}
