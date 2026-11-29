import { Container, Rectangle, Sprite, Texture } from "pixi.js";
import { COMUNE } from "../config/livelli.ts";

interface Frammento {
  sprite: Sprite;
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
   * @param alfa i pixel del foglio da cui viene, per scartare i pezzi tutti trasparenti.
   * @param x, y la base della locomotiva (ancora 0.5, 1).
   */
  scoppia(fotogramma: Texture, alfa: ImageData, x: number, y: number): void {
    const { frame } = fotogramma;
    const rettangoli: Rectangle[] = [];
    taglia(0, 0, frame.width, frame.height, rettangoli);
    const sinistra = x - frame.width / 2;
    const alto = y - frame.height;
    const centroX = x;
    const centroY = y - frame.height / 2;
    const { esplosione } = COMUNE;

    for (const r of rettangoli) {
      if (!this.pieno(alfa, frame.x + r.x, frame.y + r.y, r.width, r.height)) continue;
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
      const velocita = esplosione.velocita.min + Math.random() * (esplosione.velocita.max - esplosione.velocita.min);
      // I pezzi piccoli ruotano più in fretta, quelli grossi a volte non girano affatto.
      const area = r.width * r.height;
      const periodoGiro = area > 40 && Math.random() < 0.3 ? Infinity : 0.04 + (area / 64) * 0.12 + Math.random() * 0.05;
      this._frammenti.push({
        sprite,
        vx: Math.cos(angolo) * velocita,
        vy: Math.sin(angolo) * velocita - esplosione.spintaVerso,
        periodoGiro,
        quarti: 0,
        verso: Math.random() < 0.5 ? 1 : -1,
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
      s.x += f.vx * dt;
      s.y += f.vy * dt;

      // Il binario è y = 0: i pezzi ci rimbalzano sopra e poi strisciano fino a fermarsi.
      const { width, height } = s.texture.frame;
      const mezzo = (f.quarti % 2 === 0 ? height : width) / 2;
      if (s.y + mezzo > 0 && f.vy > 0) {
        s.y = -mezzo;
        f.vy = -f.vy * rimbalzo;
        f.vx *= attrito;
        if (Math.abs(f.vy) < 40) {
          f.vy = 0;
          f.aTerra = true;
          // Appoggiato: smette di girare su un lato dritto.
          f.periodoGiro = Infinity;
        }
      }
      if (f.aTerra) f.vx *= Math.pow(attrito, dt * 10);

      if (f.periodoGiro !== Infinity) {
        f.attesaGiro -= dt;
        if (f.attesaGiro <= 0) {
          f.attesaGiro += f.periodoGiro;
          f.quarti = (f.quarti + f.verso + 4) % 4;
          s.rotation = (f.quarti * Math.PI) / 2;
        }
      }
    }
  }

  destroy(): void {
    // Le texture dei frammenti sono ritagli del foglio in cache: si distrugge la vista, non la sorgente.
    for (const f of this._frammenti) f.sprite.texture.destroy(false);
    this._strato.destroy({ children: true });
  }

  private pieno(alfa: ImageData, x0: number, y0: number, w: number, h: number): boolean {
    let pieni = 0;
    for (let y = y0; y < y0 + h; y++) {
      for (let x = x0; x < x0 + w; x++) if (alfa.data[(y * alfa.width + x) * 4 + 3]! > 0) pieni++;
    }
    // Un pezzo con un pixel solo sembrerebbe polvere: almeno un quarto pieno.
    return pieni * 4 >= w * h;
  }
}

export default Esplosione;
