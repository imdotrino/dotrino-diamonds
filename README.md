# Diamonds

> **Parte del ecosistema [Dotrino](https://dotrino.com).** Dotrino es un ecosistema de aplicaciones centradas en la privacidad de los datos: tu información es tuya, y las decisiones sobre ella también — qué compartes, con quién, cuándo y por qué. Sin anuncios, sin cookies, sin rastreo de datos, sin vender tu identidad a nadie.

Juego casual de **combinar diamantes** (match-3) con un **mapa de mundos y niveles**:
intercambia gemas adyacentes para alinear **3 o más** del mismo color, crea **poderes**,
encadena **combos en cascada** y gana **estrellas** para abrir mundos. Bilingüe es/en,
tema claro u oscuro, sonido, vibración y funcionamiento **sin conexión** (PWA instalable).

🔗 **https://diamonds.dotrino.com/** · Todos los juegos: [wiki](https://wiki.dotrino.com/apps/juegos/)

## Qué tiene

- **Niveles deterministas**: 10 por mundo, sin final. El tablero inicial de cada nivel es
  el mismo para todos. La meta es llegar a unos puntos o romper los diamantes objetivo,
  con movimientos limitados.
- **Seis mundos** que van sumando dificultad (diamantes de 2 y 3 golpes, un color más,
  menos movimientos). Después del sexto la dificultad sigue subiendo.
- **Estrellas**: de 1 a 3 por nivel. Abren la entrada a cada mundo y su último nivel.
- **Poderes**: rayo (4 en línea), bomba (L o T), estrella (5 en línea) y cometa (cuadrado
  2×2). Intercambiar dos poderes combina su efecto. La guía del juego los explica.
- **Modo libre**: al terminar un nivel puedes seguir en ese tablero sin límite de movimientos.
- **Invitaciones**: el enlace para compartir de la moneda de apoyo lleva tu llave pública
  en el `#fragment`. Ganas 3 estrellas por cada persona que lo abre, y 1 por cada
  invitación ajena que abres.
- Si no quedan jugadas, las gemas sin poder estallan y el tablero se rellena.

## Qué guarda y qué envía

- El **progreso** (niveles y estrellas) y las invitaciones se guardan en tu almacén
  (`@dotrino/store`), atado a tu perfil, con una copia rápida en `localStorage`. La
  partida a medias no se guarda. Si el almacén no abre, la app lo avisa.
- Al abrir una invitación se manda un **acuse sellado** a quien te invitó, por el proxy del
  ecosistema (`@dotrino/proxy-client`, con `requireSealed`). Si no sale (sin conexión), queda
  apuntado y se reintenta al volver la red o al abrir la app. Si quien invitó está desconectado,
  el aviso le espera en la cola del proxy. Cada persona cuenta una sola vez.
- La versión que estás usando está al pie de la guía del juego.
- Sin conexión abre desde la primera visita: el build le da al service worker la lista de sus
  archivos.
- Analítica: GoatCounter autohospedado y sin cookies, solo en producción.

## Desarrollo

Vite sin framework, JavaScript con tipos en JSDoc (`checkJs` + `strict`).

- `src/engine/`: combinaciones, poderes, cascadas y generación del tablero.
- `src/config.js` y `src/rng.js`: mundos, puertas de estrellas y definición de cada nivel.
- `src/progress.js`, `src/referrals.js` y `src/store.js`: progreso, invitaciones y guardado.
- `src/ui/`, `src/render.js` y `src/fx.js`: mapa, marcador, guía y dibujo del tablero.

```bash
npm ci
npm run dev         # desarrollo, puerto 3300
npm run type-check  # tipos
npm test            # pruebas en navegador (Playwright)
npm run build       # build a dist/
```

Despliegue: **dotrino-forge** (S3 + CloudFront). Un `git push` a `main` corre el
`type-check`, construye y publica; la configuración es el bloque `dotrino` del `package.json`.

## Filosofía

El eje del ecosistema **[Dotrino](https://dotrino.com)** es el **autohosteo**
y el **control sobre la propia información**: qué comparto, cómo lo comparto y
cuándo lo comparto.

### Manifiesto

> **Tu información, en tu servidor, bajo tus reglas.**
> Dotrino nace de una idea simple: lo que es tuyo, se queda contigo. Tú decides **qué** compartes, **cómo** lo compartes y **cuándo** lo compartes. Sin intermediarios, sin nubes ajenas, sin letra pequeña.
>
> Cada aplicación del ecosistema Dotrino vive donde tú quieras: tu propio servidor, tu propia infraestructura. Tus datos no viajan a empresas que los monetizan. Tú eres el dueño y el administrador. Compartes solo lo que eliges, con quien eliges, durante el tiempo que eliges.

### Tres pilares

> - **Qué comparto:** solo la información que decido exponer, nada más.
> - **Cómo lo comparto:** con el formato, el acceso y las condiciones que yo defino.
> - **Cuándo lo comparto:** en el momento que quiero, y lo retiro cuando quiero.
>
> Todo sobre infraestructura que tú controlas. Eso es autohosteo. Eso es soberanía digital.

---
