import { GRANA } from "../config.ts";
import { COLORI, type IdColore, type IdLocomotiva } from "../preferenze.ts";
import { ricolora } from "./palette.ts";
import { canvasDa, FOTOGRAMMA_LOCOMOTIVA } from "./immagini.ts";

/** Diametro delle ruote in pixel disegnati. WARNING: copia di TRENI in strumenti/treni.py, che le disegna: chi ne
 * cambia uno cambia l'altro, o le ruote slittano sul terreno. */
const DIAMETRO_RUOTE: Record<IdLocomotiva, number> = { vapore: 31, diesel: 17, elettrica: 15 };

/** px percorsi per fotogramma: le ruote rotolano senza strisciare, un giro per circonferenza. */
export const pxPerFotogramma = (tipo: IdLocomotiva): number =>
  (Math.PI * DIAMETRO_RUOTE[tipo]) / GRANA / FOTOGRAMMA_LOCOMOTIVA.numero;

/**
 * Altezza della hitbox di ogni treno in px di gioco, se il livello non ne chiede una più bassa. Conta solo sotto la
 * trave. Non si legge dal disegno: un pantografo o un fumaiolo più alti cambierebbero la difficoltà senza errori.
 */
export const ALTEZZA_HITBOX: Record<IdLocomotiva, number> = { vapore: 39, diesel: 32, elettrica: 20 };

// Unico punto da cui partita e menu prendono il foglio della locomotiva colorata.
const colorati = new Map<string, HTMLCanvasElement>();

const colorata = (nome: `locomotive/${IdLocomotiva}` | `locomotive/${IdLocomotiva}-pezzi`, colore: IdColore) => {
  const chiave = `${nome}:${colore}`;
  let canvas = colorati.get(chiave);
  if (!canvas) {
    canvas = ricolora(canvasDa(nome), COLORI[colore]);
    colorati.set(chiave, canvas);
  }
  return canvas;
};

/** Il foglio dei fotogrammi con la carrozzeria nel colore scelto. Non va modificato. */
export const foglioLocomotiva = (tipo: IdLocomotiva, colore: IdColore): HTMLCanvasElement =>
  colorata(`locomotive/${tipo}`, colore);

/** I pezzi in cui si rompe, nello stesso colore: SMONTAGGIO dice dove sta ognuno. Non va modificato. */
export const foglioPezzi = (tipo: IdLocomotiva, colore: IdColore): HTMLCanvasElement =>
  colorata(`locomotive/${tipo}-pezzi`, colore);
