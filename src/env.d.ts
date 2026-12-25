/** La pone Vite desde package.json. */
declare const __APP_VERSION__: string;

// El pilar no trae tipos: solo lo que se usa.
declare module '@dotrino/compat' {
  export function declare (d: { product: string, version: string, protocol: number, speaks: number[] }):
    { product: string, version: string, protocol: number, speaks: number[] };
}
