import { type Container, Sprite, type Texture } from "pixi.js";
import { alPixel, GAME } from "../../config.ts";
import type Strato from "../Strato.ts";

// Ciò che si muove nello sfondo da solo. Regole comuni: tutto dipende da dt e mai da timer, così la pausa ferma
// anche questo; i disegni cambiano, non scalano né ruotano; le posizioni stanno sul pixel disegnato.

/** Dove sta il treno sullo schermo, in px di gioco. */
export interface Treno {
  x: number;
}

export interface Vita {
  update(dt: number, treno: Treno): void;
  destroy?(): void;
}

export interface Luogo {
  /** Dietro a tutto, fermo: origine nell'angolo in alto a sinistra dello schermo. */
  cielo: Container;
  /** Davanti alle colline e dietro al resto: origine sulla rotaia, al bordo sinistro. */
  volo: Container;
  strato(nome: string): Strato;
}

export type CreaVita = (luogo: Luogo) => Vita;

/** Uno sprite che mostra i suoi fotogrammi in ciclo. */
export class Animato extends Sprite {
  private _tempo = Math.random() * 10;

  constructor(
    private readonly _quadri: Texture[],
    private readonly _alSecondo: number,
    ancora: [number, number] = [0, 0],
  ) {
    super(_quadri[0]);
    this.anchor.set(...ancora);
  }

  avanza(dt: number): void {
    this._tempo += dt;
    this.texture = this._quadri[Math.floor(this._tempo * this._alSecondo) % this._quadri.length]!;
  }
}

interface Posato {
  sprite: Sprite;
  /** Il punto dello strato in cui sta: scorre con lui, e lo sprite se ne allontana volando. */
  posto: Container;
  tempo: number;
  volo: number | null;
  /** Quanto prima degli altri si spaventa: uno stormo che parte tutto insieme sembra un pezzo solo. */
  anticipo: number;
}

/** Uccelli posati che si alzano quando arriva il treno, e si ritrovano posati quando il loro punto torna in vista. */
export class Stormo implements Vita {
  private readonly _uccelli: Posato[] = [];

  constructor(
    private readonly _fermi: Texture[],
    private readonly _inVolo: Texture[],
    /** I disegni a terra guardano a sinistra, quelli in volo a destra. */
    private readonly _specchiaFermi: boolean,
  ) {}

  aggiungi(posto: Container): void {
    const sprite = new Sprite(this._fermi[0]);
    sprite.anchor.set(0.5, 1);
    posto.addChild(sprite);
    this._uccelli.push({ sprite, posto, tempo: Math.random() * 9, volo: null, anticipo: Math.random() * 50 });
  }

  update(dt: number, treno: Treno): void {
    for (const u of this._uccelli) {
      u.tempo += dt;
      if (u.volo === null) {
        // Per lo più fermo: becca o si guarda intorno ogni tanto.
        const passo = Math.floor(u.tempo * 7) % (this._fermi.length * 4);
        u.sprite.texture = this._fermi[Math.min(passo, this._fermi.length - 1)]!;
        u.sprite.scale.x = this._specchiaFermi ? -1 : 1;
        u.sprite.position.set(0, 0);
        if (u.posto.x > treno.x && u.posto.x < treno.x + 70 + u.anticipo) u.volo = 0;
        continue;
      }
      u.volo += dt;
      const t = u.volo;
      u.sprite.texture = this._inVolo[Math.floor(t * 14) % this._inVolo.length]!;
      u.sprite.scale.x = 1;
      // Avanti e in alto, sempre più in fretta: supera il treno dall'alto senza passargli davanti.
      u.sprite.position.set(alPixel(t * 70 + t * t * 45), alPixel(-t * 75 - t * t * 40));
      // Il suo posto ha fatto il giro ed è oltre il bordo destro: lì si riposa senza che lo si veda comparire.
      if (u.posto.x > GAME.width + 20) u.volo = null;
    }
  }
}
