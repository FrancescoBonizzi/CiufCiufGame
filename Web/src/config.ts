// Ciò che cambia da un gioco all'altro, in un posto solo. Fuori da qui: index.html (testi, SEO) e la `base` di vite.config.ts.
// Il bilanciamento del gioco sta in config/livelli.ts.
export const GAME = {
  // Prefisso delle chiavi di localStorage: due giochi sullo stesso dominio non devono pestarsi le preferenze.
  storagePrefix: "ciufciuf",
  // Schermo in px di gioco, l'unità di velocità, salti e hitbox: cambiarlo cambia la difficoltà.
  // La finezza del disegno è GRANA, che si può toccare senza toccare il gioco.
  width: 480,
  height: 270,
  orientation: "landscape" as "landscape" | "portrait",
  // true: texture in "nearest" e niente antialias. Quanto si ingrandisce lo decide src/world/Schermo.ts.
  pixelArt: true,
  background: "#2b2133",
  // Lo stesso font serve il DOM (styles.css) e i Text di Pixi: va dichiarato in @font-face o caricato da index.html.
  // Sintassi di font-family CSS: i nomi vanno tra virgolette ('"Press Start 2P", monospace'). Con una parola
  // che comincia con una cifra, senza virgolette document.fonts.load lancia e la partita non parte.
  fontFamily: '"Pixelify Sans", system-ui, sans-serif',
};

/** Pixel disegnati per px di gioco: lo schermo mostra 960×540 pixel, e ogni PNG del mondo ne segue la misura. */
export const GRANA = 2;

/** Il pixel disegnato più vicino, in px di gioco: ciò che si muove da solo ci si aggancia, o trema fuori griglia. */
export const alPixel = (v: number): number => Math.round(v * GRANA) / GRANA;
