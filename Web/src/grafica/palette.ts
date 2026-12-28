// Colore della locomotiva per sostituzione di palette: negli sprite la carrozzeria è disegnata con questa
// rampa di magenta, che nient'altro usa. Al caricamento quei pixel prendono la rampa del colore scelto,
// con la stessa luminosità gradino per gradino. Un'immagine per locomotiva, nessuno strato separato.

/** Dalla luce all'ombra. Le stesse tinte di RAMPA in strumenti/treni.py. */
export const RAMPA_MAGENTA = ["#ffb8ff", "#ff7aff", "#ff3dff", "#ff00ff", "#cc00cc", "#9e009e", "#700070"] as const;

type Rgb = [number, number, number];

const daHex = (hex: string): Rgb => {
  const n = parseInt(hex.slice(1), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
};

const aHsl = ([r, g, b]: Rgb): [number, number, number] => {
  const [rr, gg, bb] = [r / 255, g / 255, b / 255];
  const max = Math.max(rr, gg, bb);
  const min = Math.min(rr, gg, bb);
  const l = (max + min) / 2;
  if (max === min) return [0, 0, l];
  const d = max - min;
  const s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
  const h = max === rr ? (gg - bb) / d + (gg < bb ? 6 : 0) : max === gg ? (bb - rr) / d + 2 : (rr - gg) / d + 4;
  return [h / 6, s, l];
};

const daHsl = (h: number, s: number, l: number): Rgb => {
  if (s === 0) return [l * 255, l * 255, l * 255].map(Math.round) as Rgb;
  const q = l < 0.5 ? l * (1 + s) : l + s - l * s;
  const p = 2 * l - q;
  const canale = (t: number) => {
    if (t < 0) t += 1;
    if (t > 1) t -= 1;
    if (t < 1 / 6) return p + (q - p) * 6 * t;
    if (t < 1 / 2) return q;
    if (t < 2 / 3) return p + (q - p) * (2 / 3 - t) * 6;
    return p;
  };
  return [canale(h + 1 / 3), canale(h), canale(h - 1 / 3)].map((c) => Math.round(c * 255)) as Rgb;
};

// Sotto questa luminosità il colore base scurisce la rampa: il nero con le luminosità del magenta
// diventerebbe un grigio chiaro. L'ombra però non scende sotto OMBRA_MINIMA, o si confonderebbe col
// contorno (#2b2133, luminosità 0,16).
const LUMINOSITA_SCURO = 0.3;
const OMBRA_MINIMA = 0.22;
// Sopra questa la schiarisce: il grigio chiaro con le luminosità del magenta, che nel pieno è a metà, sarebbe un grigio
// medio. Il rosa, il più chiaro degli altri, resta sotto.
const LUMINOSITA_CHIARO = 0.75;
const OMBRA_DEL_CHIARO = 0.42;

/** Le tinte del colore scelto, con la luminosità dei gradini magenta. */
export const rampaDa = (coloreBase: string): Rgb[] => {
  const [h, s, l] = aHsl(daHex(coloreBase));
  const luminosita = RAMPA_MAGENTA.map((m) => aHsl(daHex(m))[2]);
  if (l > LUMINOSITA_CHIARO) {
    const pieno = aHsl(daHex(RAMPA_MAGENTA[3]))[2];
    const [luce, ombra] = [Math.max(...luminosita), Math.min(...luminosita)];
    return luminosita.map((lm) =>
      daHsl(h, s, lm > pieno ? l + ((lm - pieno) / (luce - pieno)) * (0.97 - l) : OMBRA_DEL_CHIARO + ((lm - ombra) / (pieno - ombra)) * (l - OMBRA_DEL_CHIARO)),
    );
  }
  if (l >= LUMINOSITA_SCURO) return luminosita.map((lm) => daHsl(h, s, lm));
  // Colore scuro: la luce scende in proporzione, l'ombra si ferma a OMBRA_MINIMA, i gradini in mezzo seguono.
  const [luce, ombra] = [Math.max(...luminosita), Math.min(...luminosita)];
  const nuovaLuce = luce * (l / LUMINOSITA_SCURO);
  return luminosita.map((lm) => daHsl(h, s, OMBRA_MINIMA + ((lm - ombra) * (nuovaLuce - OMBRA_MINIMA)) / (luce - ombra)));
};

/** Copia dell'immagine con la carrozzeria magenta ridipinta nel colore scelto. */
export const ricolora = (sorgente: HTMLCanvasElement, coloreBase: string): HTMLCanvasElement => {
  const copia = document.createElement("canvas");
  copia.width = sorgente.width;
  copia.height = sorgente.height;
  const ctx = copia.getContext("2d")!;
  ctx.drawImage(sorgente, 0, 0);
  const immagine = ctx.getImageData(0, 0, copia.width, copia.height);
  const dati = immagine.data;

  const sostituzioni = new Map<number, Rgb>();
  const rampa = rampaDa(coloreBase);
  RAMPA_MAGENTA.forEach((m, i) => {
    const [r, g, b] = daHex(m);
    sostituzioni.set((r << 16) | (g << 8) | b, rampa[i]!);
  });

  for (let i = 0; i < dati.length; i += 4) {
    // Solo pixel pieni: un bordo semitrasparente lasciato dal generatore non ha una tinta esatta.
    if (dati[i + 3] !== 255) continue;
    const nuovo = sostituzioni.get((dati[i]! << 16) | (dati[i + 1]! << 8) | dati[i + 2]!);
    if (!nuovo) continue;
    [dati[i], dati[i + 1], dati[i + 2]] = nuovo;
  }
  ctx.putImageData(immagine, 0, 0);
  return copia;
};
