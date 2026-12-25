// Qué versión soy (CONVENCIONES §14). Informa, no bloquea: el único mensaje entre dos personas es
// el aviso de invitación, que no cambia, así que no hay a quién juzgar. Se enseña al pie de la guía.
import { declare } from '@dotrino/compat';

export const VERSION = typeof __APP_VERSION__ === 'string' ? __APP_VERSION__ : '0.0.0'; // sin Vite no hay build que la ponga
export const MINE = declare({ product: 'diamonds', version: VERSION, protocol: 1, speaks: [1] });
