import { Rectangle, Texture } from "pixi.js";
import type { IdLivello } from "../config/livelli.ts";
import type { TipoOstacolo } from "../config/ostacoli.ts";
import type { IdColore, IdLocomotiva } from "../preferenze.ts";
import { GRANA } from "../config.ts";
import { canvasDa, type Effetto, type FiguraViva, type Pezzo, VITA, FOTOGRAMMA_LOCOMOTIVA } from "./immagini.ts";
import { foglioLocomotiva, foglioPezzi } from "./locomotive.ts";
import SMONTAGGIO from "./smontaggio.json";
import { disegnaCavo } from "./cavo.ts";

// Le texture si creano una volta e restano per le partite successive, come quelle nella cache di Assets:
// ogni partita nuova crea solo le Sprite. Va chiamato dopo aver impostato lo scaleMode "nearest".
const cache = new Map<string, Texture>();

const daCanvas = (chiave: string, crea: () => HTMLCanvasElement): Texture => {
  let texture = cache.get(chiave);
  if (!texture) {
    // WARNING: la risoluzione va data qui. Impostata sulla sorgente a texture creata lascia il frame vecchio,
    // e lo sprite compare grande il doppio.
    texture = Texture.from({ resource: crea(), resolution: GRANA });
    cache.set(chiave, texture);
  }
  return texture;
};

/** Misure in pixel del PNG; Pixi vuole i frame in px di gioco. */
const fotogrammi = (foglio: Texture, larghezza: number, altezza: number, numero: number): Texture[] => {
  const [w, h] = [larghezza / GRANA, altezza / GRANA];
  return Array.from({ length: numero }, (_, i) => new Texture({ source: foglio.source, frame: new Rectangle(i * w, 0, w, h) }));
};

const cacheFotogrammi = new Map<string, Texture[]>();

export const texturesLocomotiva = (tipo: IdLocomotiva, colore: IdColore): Texture[] => {
  const chiave = `locomotiva:${tipo}:${colore}`;
  let frames = cacheFotogrammi.get(chiave);
  if (!frames) {
    const foglio = daCanvas(chiave, () => foglioLocomotiva(tipo, colore));
    const { larghezza, altezza, numero } = FOTOGRAMMA_LOCOMOTIVA;
    frames = fotogrammi(foglio, larghezza, altezza, numero);
    cacheFotogrammi.set(chiave, frames);
  }
  return frames;
};

/** Un pezzo della locomotiva rotta. Misure in px di gioco. */
export interface PezzoLocomotiva {
  nome: string;
  /** Il centro nel treno intero, dalla sua base al centro. */
  x: number;
  y: number;
  /** I primi quattro sedicesimi di giro; gli altri sono questi, girati di un quarto. */
  pose: Texture[];
  /** Quanto scende sotto il centro in ognuna delle sedici pose. */
  fondo: number[];
}

const cachePezzi = new Map<string, PezzoLocomotiva[]>();

export const pezziLocomotiva = (tipo: IdLocomotiva, colore: IdColore): PezzoLocomotiva[] => {
  const chiave = `pezzi:${tipo}:${colore}`;
  let pezzi = cachePezzi.get(chiave);
  if (!pezzi) {
    const foglio = daCanvas(chiave, () => foglioPezzi(tipo, colore));
    const lato = SMONTAGGIO[tipo].lato / GRANA;
    pezzi = SMONTAGGIO[tipo].pezzi.map((p, riga) => ({
      nome: p.nome,
      x: (p.x - FOTOGRAMMA_LOCOMOTIVA.larghezza / 2) / GRANA,
      y: (p.y - FOTOGRAMMA_LOCOMOTIVA.altezza) / GRANA,
      pose: Array.from(
        { length: 4 },
        (_, i) => new Texture({ source: foglio.source, frame: new Rectangle(i * lato, riga * lato, lato, lato) }),
      ),
      fondo: p.fondo.map((v) => v / GRANA),
    }));
    cachePezzi.set(chiave, pezzi);
  }
  return pezzi;
};

export const textureOstacolo = (tipo: TipoOstacolo, indice: number): Texture =>
  daCanvas(`ostacolo:${tipo}:${indice}`, () => canvasDa(`ostacoli/${tipo}-${indice}`));

export const textureCavo = () => daCanvas("cavo", disegnaCavo);
// Il cielo è fermo e largo quanto lo schermo; strati e binario si ripetono in orizzontale (TilingSprite).
export const textureCielo = (livello: IdLivello) => textureStrato(livello, "cielo");
export const textureStrato = (livello: IdLivello, nome: string) =>
  daCanvas(`strato:${livello}:${nome}`, () => canvasDa(`scenari/${livello}/${nome}`));
export const textureStazione = (livello: IdLivello) => daCanvas(`stazione:${livello}`, () => canvasDa(`stazione/${livello}`));
/** Una figura dello sfondo che si muove, coi suoi fotogrammi in fila (VITA in immagini.ts dice quanti). */
export const texturesVita = (nome: FiguraViva): Texture[] => {
  let frames = cacheFotogrammi.get(`vita:${nome}`);
  if (!frames) {
    const foglio = daCanvas(`vita:${nome}`, () => canvasDa(`vita/${nome}`));
    frames = fotogrammi(foglio, foglio.source.pixelWidth / VITA[nome], foglio.source.pixelHeight, VITA[nome]);
    cacheFotogrammi.set(`vita:${nome}`, frames);
  }
  return frames;
};
/** Fogli in fila, un disegno quadrato per misura della nuvola. */
export const texturesEffetto = (nome: Effetto): Texture[] => {
  let frames = cacheFotogrammi.get(`effetto:${nome}`);
  if (!frames) {
    const foglio = daCanvas(`effetto:${nome}`, () => canvasDa(`effetti/${nome}`));
    const lato = foglio.source.pixelHeight;
    frames = fotogrammi(foglio, lato, lato, foglio.source.pixelWidth / lato);
    cacheFotogrammi.set(`effetto:${nome}`, frames);
  }
  return frames;
};
export const texturePezzo = (nome: Pezzo) => daCanvas(`pezzo:${nome}`, () => canvasDa(`pezzi/${nome}`));
