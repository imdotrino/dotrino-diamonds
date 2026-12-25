// Flujo de nivel: chequeo de victoria/derrota, estrellas, inicio de nivel, modo
// libre (endless), pantalla de fin y compartir. Verbatim del juego original salvo
// el fallback de compartir, que usa toast (no window.prompt: §5 sin prompts).
import { $ } from './dom.js';
import { S, def as currentDef, prog } from './state.js';
import { levelDef } from './rng.js';
import { generateLevel, countTargets } from './engine/levelgen.js';
import { hasMoves } from './engine/matching.js';
import { recover } from './engine/resolve.js';
import { isUnlocked, saveProgress } from './progress.js';
import { showView } from './ui/map.js';
import { updateHUD } from './ui/hud.js';
import { measure } from './render.js';
import { tr } from './i18n.js';
import { beep, endChime } from './audio.js';

/** @returns {'win' | 'lose' | null} null = la partida sigue */
export function checkResult () {
  if (S.endless) return null;   // en modo libre el nivel nunca termina
  const def = currentDef();
  if (def.type === 'points' && S.score >= def.targetPoints) return 'win';
  if (def.type === 'break' && S.targetsLeft <= 0) return 'win';
  if (S.moves <= 0) return 'lose';
  return null;
}

/** @returns {number} 1..3 */
export function starsEarned () {
  const def = currentDef();
  if (def.type === 'points') { const r = S.score / def.targetPoints; return r >= 1.6 ? 3 : r >= 1.2 ? 2 : 1; }
  const r = S.moves / def.moves; return r >= 0.5 ? 3 : r >= 0.25 ? 2 : 1;
}

/** @param {number} n */
export function startLevel (n) {
  if (!isUnlocked(n)) { beep(300, 0.18, 0.3); return; }
  const def = S.def = levelDef(n);
  S.score = 0; S.moves = def.moves; S.sel = null; S.status = 'idle'; S.endless = false;
  generateLevel();
  S.targetsLeft = countTargets();
  showView('game');
  measure();
  updateHUD();
}

/** Continúa el tablero actual sin límite de movimientos (modo libre). @returns {Promise<void>} */
export async function enterEndless () {
  $('endModal').classList.remove('open');
  S.endless = true;
  S.moves = Infinity;
  S.status = 'idle';
  updateHUD();
  if (!hasMoves()) await recover();
  S.status = 'idle';
}

/** @type {ReturnType<typeof setTimeout> | undefined} */
let toastTimer;
/**
 * Aviso breve abajo de la pantalla (el #toast se crea la primera vez).
 * @param {string} txt
 * @param {number} [ms]
 */
export function toast (txt, ms = 1800) {
  let t = document.getElementById('toast');
  if (!t) {
    t = document.createElement('div');
    t.id = 'toast';
    t.style.cssText = 'position:fixed;left:50%;bottom:32px;transform:translateX(-50%);background:#0f172a;color:#e2e8f0;border:1px solid #334155;padding:10px 18px;border-radius:10px;font-size:14px;z-index:9999;box-shadow:0 6px 24px rgba(0,0,0,.4);transition:opacity .25s;pointer-events:none;';
    document.body.appendChild(t);
  }
  t.textContent = txt;
  t.style.opacity = '1';
  const el = t;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => { el.style.opacity = '0'; }, ms);
}

/** Comparte el nivel recién superado; sin Web Share, copia el texto. @returns {Promise<void>} */
export async function shareLevel () {
  if (!S.endShare) return;
  const url = 'https://diamonds.dotrino.com/';
  const msgs = tr('shareMsgs');
  const share = S.endShare;
  const pick = msgs[Math.floor(Math.random() * msgs.length)];
  const text = pick(share.level, share.starsEarned, url);
  try {
    if (navigator.share) { await navigator.share({ title: 'Diamonds', text: text, url }); return; }
  } catch (_) { return; /* el usuario canceló el diálogo nativo */ }
  try {
    await navigator.clipboard.writeText(text);
    toast(tr('copied'));
  } catch (_) {
    toast(text);   // sin Web Share ni portapapeles: mostramos el texto (sin window.prompt, §5)
  }
}

/** Guarda las estrellas del nivel y abre la pantalla de fin (superado). @returns {void} */
export function levelCompleted () {
  const def = currentDef(), p = prog();
  const e = starsEarned();
  p.stars[def.n] = Math.max(p.stars[def.n] || 0, e);
  p.max = Math.max(p.max, def.n + 1);
  saveProgress();
  $('endTitle').textContent = tr('cleared');
  paintStars(e);
  $('endMsg').textContent = def.type === 'points' ? tr('pointsN')(S.score) : tr('movesLeft')(Math.max(0, S.moves));
  S.endShare = { level: def.n, starsEarned: e };
  $('btnNext').style.display = ''; $('btnRetry').style.display = 'none';
  $('btnEndless').style.display = '';
  $('btnShare').style.display = '';
  $('endModal').classList.add('open');
  endChime();
}
/** Abre la pantalla de fin (sin movimientos). @returns {void} */
export function levelFailed () {
  const def = currentDef();
  $('endTitle').textContent = tr('noMoves');
  paintStars(0);
  $('endMsg').textContent = def.type === 'points'
    ? tr('missingPoints')(Math.max(0, def.targetPoints - S.score))
    : tr('diamondsLeft')(Math.max(0, S.targetsLeft));
  $('btnNext').style.display = 'none'; $('btnRetry').style.display = '';
  $('btnEndless').style.display = '';
  $('btnShare').style.display = 'none';
  $('endModal').classList.add('open');
  beep(300, 0.25, 0.35);
}
/** Abre la pantalla de fin si la partida ya terminó. @returns {void} */
export function finishIfDone () {
  const r = checkResult();
  if (r === 'win') levelCompleted();
  else if (r === 'lose') levelFailed();
}

/** @param {number} e estrellas ganadas (0..3) */
export function paintStars (e) {
  let h = '';
  for (let i = 0; i < 3; i++) h += '<span class="' + (i < e ? 'on' : 'off') + '">★</span>';
  $('endStars').innerHTML = h;
}
