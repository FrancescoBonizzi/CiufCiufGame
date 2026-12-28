import { Container, type Texture, TilingSprite } from "pixi.js";
import { alPixel, GAME, GRANA } from "../config.ts";
import type { ConfigStrato } from "../config/scenari.ts";

/** Di quanto lo strato sporge dallo schermo: lo scossone dell'urto lo sposta di 8 px di gioco. */
const SPORGENZA = 12;

const resto = (v: number, periodo: number): number => ((v % periodo) + periodo) % periodo;

interface Oggetto {
  nodo: Container;
  x: number;
  periodo: number;
  margine: number;
}

/**
 * Una fascia dello sfondo: la figura che si ripete e gli oggetti appoggiati sopra, che scorrono con lei.
 * WARNING: figura e oggetti si agganciano allo stesso pixel disegnato: arrotondati ognuno per conto suo, il mulino
 * tremerebbe di un pixel sul suo colle.
 */
class Strato {
  readonly vista = new Container();
  private readonly _figura: TilingSprite | null = null;
  private readonly _oggetti: Oggetto[] = [];
  private readonly _periodo: number;
  private _scorso = 0;

  constructor(
    parent: Container,
    private readonly _config: ConfigStrato,
    figura: Texture | null,
  ) {
    if (!figura && !_config.periodo) throw new Error(`Strato ${_config.nome}: senza figura serve il periodo`);
    this._periodo = figura?.width ?? _config.periodo! / GRANA;
    this.vista.y = _config.cima / GRANA;
    if (figura) {
      this._figura = new TilingSprite({ texture: figura, width: GAME.width + SPORGENZA * 2, height: figura.height });
      this._figura.x = -SPORGENZA;
      this.vista.addChild(this._figura);
    }
    parent.addChild(this.vista);
    this.disponi();
  }

  /** Quanto è lunga la figura prima di ripetersi, in pixel disegnati. */
  get larghezza(): number {
    return this._periodo * GRANA;
  }

  /**
   * @param x, y in pixel disegnati, dall'angolo in alto a sinistra della figura.
   * @param giri ogni quante ripetizioni della figura torna l'oggetto: una figura corta ne mostrerebbe più d'uno.
   * @param margine quanto sporge dal suo punto, per non vederlo sparire al bordo dello schermo.
   */
  aggiungi(nodo: Container, x: number, y: number, { giri = 1, margine = 60 } = {}): void {
    nodo.y = y / GRANA;
    this.vista.addChild(nodo);
    this._oggetti.push({ nodo, x: x / GRANA, periodo: this._periodo * giri, margine: margine / GRANA });
    this.disponi();
  }

  /** @param passo px percorsi dal terreno. */
  scorri(passo: number): void {
    this._scorso += passo * this._config.parallasse;
    this.disponi();
  }

  private disponi(): void {
    const scorso = alPixel(this._scorso);
    if (this._figura) this._figura.tilePosition.x = SPORGENZA - resto(scorso, this._periodo);
    for (const o of this._oggetti) o.nodo.x = resto(o.x - scorso + o.margine, o.periodo) - o.margine;
  }
}

export default Strato;
