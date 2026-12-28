import { ASSETS_ROOT } from "../assets/paths.ts";
import { GRANA } from "../config.ts";
import type { IdLivello } from "../config/livelli.ts";
import { SCENARI } from "../config/scenari.ts";
import { OSTACOLI, type TipoOstacolo } from "../config/ostacoli.ts";
import { LIVELLI_IN_ORDINE, LOCOMOTIVE, type IdLocomotiva } from "../preferenze.ts";

// La pixel art (public/assets/images, prodotta da strumenti/pulisci-immagini.py) si carica una volta sola,
// prima del menu: chi disegna (menu, partita, fine partita) la trova pronta e resta sincrono.

export type Effetto = "fumo" | "scarico";
const EFFETTI: Effetto[] = ["fumo", "scarico"];
/** Le figure che si muovono nello sfondo, coi loro fotogrammi. WARNING: li decide strumenti/scenari.py. */
export const VITA = {
  mulino: 9, mucca: 16, farfalle: 24, rondini: 3, mongolfiera: 1,
  finestre: 1, gatto: 16, falena: 2, piccione: 8, "piccione-volo": 8,
  costa: 1, isola: 1, fascio: 7, nave: 1, barca: 1, veliero: 1, gru: 1, container: 1, gabbiano: 8, "gabbiano-volo": 8,
} as const;
export type FiguraViva = keyof typeof VITA;
export type Pezzo = "legna" | "paglia" | "asse" | "stella" | "polvere";
const PEZZI: Pezzo[] = ["legna", "paglia", "asse", "stella", "polvere"];
// Fine partita: cadono dall'alto stelle filanti quando si vince, pezzi del treno quando si perde.
export const CADUTE_VITTORIA = ["festa-filante-rossa", "festa-filante-gialla", "festa-filante-azzurra"] as const;
export const CADUTE_SCONFITTA = [
  "rottame-ruota", "rottame-bullone", "rottame-fumaiolo", "rottame-campanella", "rottame-portellone",
  "rottame-manometro", "rottame-pistone", "rottame-biella", "rottame-ruota-motrice", "rottame-respingente",
  "rottame-gancio", "rottame-fischio",
] as const;
type Caduta = (typeof CADUTE_VITTORIA)[number] | (typeof CADUTE_SCONFITTA)[number];
// Usate dal DOM (icone.ts, styles.css): precaricate anche loro, così il menu non compare a pezzi.
const INTERFACCIA = [
  "tasti/gioca", "tasti/pausa", "tasti/casa", "tasti/ancora", "tasti/audio", "tasti/muto", "icone/ruota",
  "titolo", "menu-sfondo", "interfaccia/cornice", "interfaccia/cornice-scelta",
] as const;

export type NomeImmagine =
  | `locomotive/${IdLocomotiva}`
  | `locomotive/${IdLocomotiva}-pezzi`
  | `ostacoli/${TipoOstacolo}-${number}`
  | `effetti/${Effetto}`
  | `scenari/${IdLivello}/${string}`
  | `vita/${FiguraViva}`
  | `pezzi/${Pezzo}`
  | `esito/${Caduta}`
  | (typeof INTERFACCIA)[number]
  | `stazione/${IdLivello}`;

// Un file per variante di ostacolo: ostacoli/<tipo>-<indice>, come le varianti di OSTACOLI.
const NOMI: NomeImmagine[] = [
  ...LOCOMOTIVE.flatMap((tipo) => [`locomotive/${tipo}`, `locomotive/${tipo}-pezzi`] as const),
  ...(Object.keys(OSTACOLI) as TipoOstacolo[]).flatMap((tipo) =>
    OSTACOLI[tipo].map((_, i) => `ostacoli/${tipo}-${i}` as const),
  ),
  ...LIVELLI_IN_ORDINE.map((livello) => `stazione/${livello}` as const),
  ...EFFETTI.map((nome) => `effetti/${nome}` as const),
  ...PEZZI.map((nome) => `pezzi/${nome}` as const),
  ...[...CADUTE_VITTORIA, ...CADUTE_SCONFITTA].map((nome) => `esito/${nome}` as const),
  ...INTERFACCIA,
  ...LIVELLI_IN_ORDINE.flatMap((livello) => [
    ...["cielo", "miniatura"].map((nome) => `scenari/${livello}/${nome}` as const),
    ...SCENARI[livello].filter((strato) => !strato.periodo).map((strato) => `scenari/${livello}/${strato.nome}` as const),
  ]),
  ...(Object.keys(VITA) as FiguraViva[]).map((nome) => `vita/${nome}` as const),
];

/**
 * Fotogrammi del foglio, in pixel disegnati: le ruote fanno un giro in 16 passi. WARNING: copia di TELA e FOTOGRAMMI
 * in strumenti/treni.py, che monta ruote e bielle sulla carrozzeria generata.
 */
export const FOTOGRAMMA_LOCOMOTIVA = { larghezza: 136, altezza: 92, numero: 16 };

const caricate = new Map<NomeImmagine, HTMLImageElement>();

const carica = (nome: NomeImmagine) =>
  new Promise<void>((risolvi, rifiuta) => {
    const img = new Image();
    img.onload = () => {
      caricate.set(nome, img);
      risolvi();
    };
    img.onerror = () => rifiuta(new Error(`Immagine non caricata: ${nome}`));
    img.src = `${ASSETS_ROOT}images/${nome}.png`;
  });

/** `avanzamento` riceve le immagini già arrivate e il totale, a ogni immagine caricata. */
export const caricaImmagini = async (avanzamento?: (fatte: number, totale: number) => void): Promise<void> => {
  let fatte = 0;
  await Promise.all(NOMI.map((nome) => carica(nome).then(() => avanzamento?.(++fatte, NOMI.length))));
  // La hitbox si calcola dalla misura in ostacoli.ts: uno sprite di misura diversa farebbe urtare l'aria.
  // pulisci-immagini.py ne tiene una copia (OSTACOLI): chi cambia una misura rigenera lo sprite.
  const sbagliate = (Object.keys(OSTACOLI) as TipoOstacolo[]).flatMap((tipo) =>
    OSTACOLI[tipo].flatMap(({ larghezza, altezza }, i) => {
      const img = caricate.get(`ostacoli/${tipo}-${i}`)!;
      const [w, h] = [larghezza * GRANA, altezza * GRANA];
      return img.width === w && img.height === h
        ? []
        : [`ostacoli/${tipo}-${i}: ${img.width}×${img.height} invece di ${w}×${h}`];
    }),
  );
  for (const tipo of LOCOMOTIVE) {
    const img = caricate.get(`locomotive/${tipo}`)!;
    const [w, h] = [FOTOGRAMMA_LOCOMOTIVA.larghezza * FOTOGRAMMA_LOCOMOTIVA.numero, FOTOGRAMMA_LOCOMOTIVA.altezza];
    if (img.width !== w || img.height !== h) sbagliate.push(`locomotive/${tipo}: ${img.width}×${img.height} invece di ${w}×${h}`);
  }
  if (sbagliate.length > 0) throw new Error(`Sprite fuori misura: ${sbagliate.join("; ")}`);
};

/** Copia su canvas, da ricolorare o ritagliare senza toccare l'originale. */
export const canvasDa = (nome: NomeImmagine): HTMLCanvasElement => {
  const img = caricate.get(nome);
  if (!img) throw new Error(`Immagine "${nome}" usata prima di caricaImmagini()`);
  const canvas = document.createElement("canvas");
  canvas.width = img.width;
  canvas.height = img.height;
  canvas.getContext("2d")!.drawImage(img, 0, 0);
  return canvas;
};
