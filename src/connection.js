// Conexión única al proxy del ecosistema (dotrino-proxy-client). Al conectar
// nos IDENTIFICAMOS con la clave del vault (identify firmado), habilitando la cola
// offline y el ruteo por pubkey (necesario para los acuses de referido). Mismo
// patrón que el messenger/pronosticador.
import { getWebSocketProxyClient, identitySealing } from '@dotrino/proxy-client';
import { getIdentity } from './identity.js';

const WS_URL = (import.meta.env && import.meta.env.VITE_WS_URL) || 'wss://proxy.dotrino.com';

/** @typedef {import('@dotrino/proxy-client').WebSocketProxyClient} ProxyClient */

/** @type {ProxyClient | null} */
let client = null;
/** @type {Promise<ProxyClient> | null} */
let connecting = null;
let handlersReady = false;
/** @type {string | null} */
let myPublickey = null;

/** El cliente único del proxio (sella todo). @returns {ProxyClient} */
export function getProxyClient () {
  // `requireSealed` desde el primer instante: el proxio no cifra (CONVENCIONES §4.1), y por
  // aquí salen los acuses de referido, que dicen quién abrió el enlace de quién.
  if (!client) client = getWebSocketProxyClient({ url: WS_URL, requireSealed: true });
  return client;
}

/** @returns {string | null} */
export function getMyPublickey () { return myPublickey; }

/** @param {ProxyClient} c */
async function identifyWithVault (c) {
  const id = await getIdentity();
  const publickey = id && id.me && id.me.publickey;
  if (!id || !publickey || !c.token) return;
  try {
    // La llave de cifrado ANTES del identify, que es quien la anuncia (firmada): sin ese
    // anuncio nadie puede sellarnos un acuse. Quien sella es la bóveda, no la app.
    c.updateConfig({
      myEncPub: await id.getEncryptionPubkey(),
      sealing: identitySealing(id, { app: 'diamonds' }),
    });
    // El sobre lo arma el pilar (`identifyAs`), con su destinatario.
    await c.identifyAs({ publickey, sign: (/** @type {unknown} */ d) => id.signData(d) });
    myPublickey = publickey;
  } catch (e) {
    console.warn('identify (vault) failed:', e);
  }
}

/** @param {ProxyClient} c */
function setupHandlers (c) {
  if (handlersReady) return;
  handlersReady = true;
  c.on('connect', () => { identifyWithVault(c).catch(() => {}); });
  c.on('token', () => { identifyWithVault(c).catch(() => {}); });
}

/**
 * Conecta (una sola vez) y se identifica con el vault. Idempotente.
 * @returns {Promise<ProxyClient>}
 */
export function ensureConnected () {
  const c = getProxyClient();
  // `connecting` va primero: con el socket ya abierto pero sin identificar no se puede sellar.
  if (connecting) return connecting;
  if (c.isConnected) return myPublickey ? Promise.resolve(c) : identifyWithVault(c).then(() => c);
  setupHandlers(c);
  connecting = c.connect()
    .then(async () => { await identifyWithVault(c); return c; })
    .catch((/** @type {unknown} */ e) => { console.warn('Could not connect to proxy:', e); return c; })
    .finally(() => { connecting = null; });
  return connecting;
}
