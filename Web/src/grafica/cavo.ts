/** Misure in pixel disegnati: largo quanto la trave, col bordo basso sulla cima dei suoi golfari. */
const LARGHEZZA = 192;
const ALTEZZA = 400;
/** Centro dei due golfari di ostacoli/trave-0.png, dal bordo sinistro. */
const GOLFARI = [45, 145] as const;
const GANCIO_Y = 356;
const ACCIAIO = "#5b5466";
const ACCIAIO_LUCE = "#8a8494";

/** Il cavo della gru che regge la trave: scenografia, non ostacolo. */
export const disegnaCavo = (): HTMLCanvasElement => {
  const canvas = document.createElement("canvas");
  canvas.width = LARGHEZZA;
  canvas.height = ALTEZZA;
  const ctx = canvas.getContext("2d")!;
  const punto = (x: number, y: number, l: number, a: number, colore: string) => {
    ctx.fillStyle = colore;
    ctx.fillRect(x, y, l, a);
  };
  // Acciaio grigio e niente contorno: il contorno scuro spetta a ciò che si urta. Disegnato a codice perché
  // le funi devono arrivare esattamente ai golfari della trave.
  const centro = (GOLFARI[0] + GOLFARI[1]) / 2;
  for (const golfare of GOLFARI) {
    const passi = Math.abs(centro - golfare);
    const verso = Math.sign(centro - golfare);
    for (let i = 0; i <= passi; i++) {
      const y = ALTEZZA - 1 - Math.round((i * (ALTEZZA - GANCIO_Y - 8)) / passi);
      punto(golfare + verso * i, y - 1, 1, 1, ACCIAIO_LUCE);
      punto(golfare + verso * i, y, 1, 2, ACCIAIO);
    }
  }
  // WARNING: 400 pixel bastano perché il cavo esca dal bordo alto finché sollevamento + altezza della trave (60 px
  // di gioco) + BINARIO_DAL_BASSO di Game.ts (36) + 200 superano i 270 px dello schermo con margine per lo scossone.
  punto(centro - 2, 0, 1, GANCIO_Y, ACCIAIO_LUCE);
  punto(centro - 1, 0, 3, GANCIO_Y, ACCIAIO);
  // La fune è intrecciata: un trattino scuro a ogni passo del trefolo.
  for (let y = 3; y < GANCIO_Y; y += 6) punto(centro - 1, y, 2, 1, "#3d3646");
  // Bozzello giallo col gancio.
  punto(centro - 7, GANCIO_Y - 12, 15, 12, "#c98a1c");
  punto(centro - 7, GANCIO_Y - 12, 15, 9, "#f2c230");
  punto(centro - 7, GANCIO_Y - 12, 15, 2, "#ffe07a");
  punto(centro - 2, GANCIO_Y - 8, 5, 4, ACCIAIO);
  punto(centro - 2, GANCIO_Y, 5, 9, ACCIAIO);
  return canvas;
};
