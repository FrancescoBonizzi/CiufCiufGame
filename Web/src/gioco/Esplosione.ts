import { Container, Rectangle, Sprite, Texture } from "pixi.js";
import { COMUNE } from "../config/livelli.ts";
import { alPixel, GRANA } from "../config.ts";
import Numbers from "../services/Numbers.ts";

interface Frammento {
  sprite: Sprite;
  /** Posizione esatta; lo sprite ne prende l'arrotondamento al pixel disegnato, come le scintille. */
  x: number;
  y: number;
  vx: number;
  vy: number;
  /** Secondi fra due scatti di 90°; Infinity per chi non gira. */
  periodoGiro: number;
  /** Quarti di giro fatti: con un numero dispari il pezzo poggia sull'altro lato. */
  quarti: number;
  verso: 1 | -1;
  attesaGiro: number;
  aTerra: boolean;
}

/** Lato in px dei frammenti: pari, così il centro cade su un pixel intero e un quarto di giro resta in griglia. */
const LATO = { min: 4, max: 14 };

/**
 * Taglia il rettangolo in rettangoli irregolari, con lati pari fra LATO.min e LATO.max: tagli a ghigliottina
 * casuali, così i pezzi non sembrano una scacchiera.
 */
const taglia = (x: number, y: number, w: number, h: number, out: Rectangle[]): void => {
  const dividiW = w > LATO.max || (w >= 2 * LATO.min && Math.random() < 0.35);
  const dividiH = h > LATO.max || (h >= 2 * LATO.min && Math.random() < 0.35);
  if (!dividiW && !dividiH) {
    out.push(new Rectangle(x, y, w, h));
    return;
  }
  const lungo = dividiW && (!dividiH || w >= h);
  const lato = lungo ? w : h;
  const metaPari = (LATO.min + 2 * Math.floor(Math.random() * ((lato - 2 * LATO.min) / 2 + 1))) | 0;
  if (lungo) {
    taglia(x, y, metaPari, h, out);
    taglia(x + metaPari, y, w - metaPari, h, out);
  } else {
    taglia(x, y, w, metaPari, out);
    taglia(x, y + metaPari, w, h - metaPari, out);
  }
};

// Lo schianto nel medio e nel difficile: la locomotiva sparisce e al suo posto volano i pezzi del suo stesso
// fotogramma, nel colore e nel modello scelti, a 360° dal centro. Niente fuoco né fumo: un giocattolo che va
// in pezzi. Rotazione solo a scatti di 90°, come la pioggia della schermata finale: una frazione di giro
// sgranerebbe la griglia.
class Esplosione {
  private readonly _strato = new Container();
  private readonly _frammenti: Frammento[] = [];

  constructor(parent: Container) {
    parent.addChild(this._strato);
  }

  /**
   * @param fotogramma la texture che la locomotiva mostra in questo istante.
   * @param x, y la base della locomotiva (ancora 0.5, 1).
   */
  scoppia(fotogramma: Texture, x: number, y: number): void {
    const { frame } = fotogramma;
    // I pixel dello stesso foglio da cui si ritagliano i pezzi, per scartare quelli vuoti.
    const foglio = fotogramma.source.resource as HTMLCanvasElement;
    const alfa = foglio.getContext("2d")!.getImageData(0, 0, foglio.width, foglio.height);
    x = alPixel(x);
    y = alPixel(y);
    const rettangoli: Rectangle[] = [];
    taglia(0, 0, frame.width, frame.height, rettangoli);
    const sinistra = x - frame.width / 2;
    const alto = y - frame.height;
    const centroX = x;
    const centroY = y - frame.height / 2;
    const { esplosione } = COMUNE;

    for (const r of rettangoli) {
      if (!this.haPixel(alfa, frame.x + r.x, frame.y + r.y, r.width, r.height)) continue;
      const sprite = new Sprite(
        new Texture({
          source: fotogramma.source,
          frame: new Rectangle(frame.x + r.x, frame.y + r.y, r.width, r.height),
        }),
      );
      sprite.anchor.set(0.5);
      sprite.x = sinistra + r.x + r.width / 2;
      sprite.y = alto + r.y + r.height / 2;
      this._strato.addChild(sprite);

      // Direzione dal centro della locomotiva; un po' di caso perché i pezzi vicini non viaggino paralleli.
      const angolo = Math.atan2(sprite.y - centroY, sprite.x - centroX) + (Math.random() - 0.5) * 1.2;
      const velocita = Numbers.randomBetweenInterval(esplosione.velocita);
      // I pezzi piccoli ruotano più in fretta, quelli grossi a volte non girano affatto.
      const area = r.width * r.height;
      const periodoGiro = area > 40 && Math.random() < 0.3 ? Infinity : 0.04 + (area / 64) * 0.12 + Math.random() * 0.05;
      this._frammenti.push({
        sprite,
        x: sprite.x,
        y: sprite.y,
        vx: Math.cos(angolo) * velocita,
        vy: Math.sin(angolo) * velocita - esplosione.spintaVerso,
        periodoGiro,
        quarti: 0,
        verso: Numbers.headOrTail() ? 1 : -1,
        attesaGiro: Math.random() * 0.05,
        aTerra: false,
      });
    }
  }

  update(dt: number): void {
    const { gravita, rimbalzo, attrito } = COMUNE.esplosione;
    for (const f of this._frammenti) {
      const s = f.sprite;
      if (!f.aTerra) f.vy += gravita * dt;
      f.x += f.vx * dt;
      f.y += f.vy * dt;

      // Il binario è y = 0: i pezzi ci rimbalzano sopra e poi strisciano fino a fermarsi.
      if (f.y + this.mezzaAltezza(f) > 0 && f.vy > 0) {
        f.y = -this.mezzaAltezza(f);
        f.vy = -f.vy * rimbalzo;
        f.vx *= attrito;
        if (Math.abs(f.vy) < 40) {
          f.vy = 0;
          f.aTerra = true;
          // Appoggiato: smette di girare su un lato dritto.
          f.periodoGiro = Infinity;
        }
      }
      if (f.aTerra) {
        f.vx *= Math.pow(attrito, dt * 10);
        // Il decadimento non arriva mai a zero: sotto questa soglia il pezzo si ferma davvero.
        if (Math.abs(f.vx) < 5) f.vx = 0;
      }

      if (f.periodoGiro !== Infinity) {
        f.attesaGiro -= dt;
        if (f.attesaGiro <= 0) {
          f.attesaGiro += f.periodoGiro;
          f.quarti = (f.quarti + f.verso + 4) % 4;
          s.rotation = (f.quarti * Math.PI) / 2;
          // Un pezzo lungo che si gira vicino al binario ci affonderebbe: lo si appoggia sopra.
          if (f.y + this.mezzaAltezza(f) > 0) f.y = -this.mezzaAltezza(f);
        }
      }
      s.x = alPixel(f.x);
      s.y = alPixel(f.y);
    }
  }

  destroy(): void {
    // Le texture dei frammenti sono ritagli del foglio in cache: si distrugge la vista, non la sorgente.
    for (const f of this._frammenti) f.sprite.texture.destroy(false);
    this._strato.destroy({ children: true });
  }

  /** Metà dell'ingombro verticale, che con un quarto di giro diventa la metà della larghezza. */
  private mezzaAltezza(f: Frammento): number {
    const { width, height } = f.sprite.texture.frame;
    return (f.quarti % 2 === 0 ? height : width) / 2;
  }

  // Si scartano solo i rettangoli vuoti: la locomotiva sparisce tutta, e un pezzo quasi trasparente scartato
  // farebbe svanire pantografo e bielle invece di farli volare.
  private haPixel(alfa: ImageData, x0: number, y0: number, w: number, h: number): boolean {
    // Il rettangolo è in px di gioco, il foglio in pixel disegnati.
    for (let y = y0 * GRANA; y < (y0 + h) * GRANA; y++) {
      for (let x = x0 * GRANA; x < (x0 + w) * GRANA; x++) if (alfa.data[(y * alfa.width + x) * 4 + 3]! > 0) return true;
    }
    return false;
  }
}

export default Esplosione;
