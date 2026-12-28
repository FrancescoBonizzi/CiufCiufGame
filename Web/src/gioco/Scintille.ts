import { Container, Graphics, Sprite, Texture } from "pixi.js";
import { alPixel, GRANA } from "../config.ts";
import Numbers from "../services/Numbers.ts";

// L'elettrica si riconosce dal pantografo che fa contatto: un arco a zigzag che lampeggia per un attimo, e
// scintille di uno, due o tre pixel che schizzano sparse e ricadono. Tutto sulla griglia dei pixel disegnati: niente
// sprite ingranditi né ruotati, posizioni agganciate.
// NOTE: non usa ParticleSystem: lì l'accelerazione è lungo la velocità e non c'è gravità, né scia, né
// sfarfallio, né aggancio alla griglia. Ne riprende il pool fisso con la lista degli slot liberi.

const CONFIG = {
  /**
   * Testa del pantografo, rispetto alla base al centro dello sprite (misurata su locomotive/elettrica.png):
   * la riga più alta della barra nera, che il lampo del contatto copre per metà.
   */
  origine: { x: -16.5, y: -28 },
  arco: {
    /** px percorsi ad arco spento prima del successivo: il ritmo segue la velocità, come il fumo. */
    ogniPx: { min: 50, max: 160 },
    durataSecondi: { min: 0.08, max: 0.16 },
    /** Ogni quanto l'arco acceso cambia forma. */
    cambioFormaSecondi: 0.03,
    /** Forme disegnate una volta all'avvio, fra cui si sceglie: in partita nessun ridisegno. */
    forme: 10,
    altezza: { min: 9, max: 16 },
    /** Salita e spostamento laterale di ogni zigzag, in pixel disegnati. */
    salita: { min: 4, max: 6 },
    scarto: { min: 3, max: 5 },
    probabilitaRamo: 0.4,
  },
  scintille: {
    /** Quelle sparse lungo la corsa, fra un arco e l'altro. */
    ogniPx: 14,
    probabilita: 0.6,
    perArco: { min: 8, max: 14 },
    /** 0° avanti, 90° in alto, 180° indietro: schizzano soprattutto all'indietro e in alto. */
    angoloGradi: { min: 25, max: 175 },
    velocita: { min: 50, max: 150 },
    /** px/s² verso il basso: le scintille vere ricadono. */
    gravita: 320,
    vitaSecondi: { min: 0.25, max: 0.55 },
    /** Lato in pixel disegnati, a sorte. */
    lati: [1, 2, 2, 3],
    // A 380 px/s (massima del difficile): ~16 sparse e ~30 d'arco al secondo, vive al più 0,55 s, quindi
    // circa 25 in volo con punte vicino a 40.
    pool: 64,
  },
  // Saturi e con un bordo blu: su muri e cieli chiari un bianco puro sparirebbe.
  colori: { nucleo: 0xffffff, alone: 0x5fd8ff, bordo: 0x1f5fff, scintille: [0xfff04a, 0x5fd8ff, 0x2f8bff, 0xffffff] },
} as const;

interface Scintilla {
  sprite: Sprite;
  /** Un pixel più tenue dov'era la scintilla al frame prima: la scarica lascia una riga, non un punto. */
  scia: Sprite;
  /** Posizione esatta; lo sprite sta sul pixel disegnato più vicino. */
  x: number;
  y: number;
  vx: number;
  vy: number;
  vita: number;
  eta: number;
}

class Scintille {
  /** Scorre col binario: le scintille restano indietro alla velocità del terreno. */
  private readonly _scorre = new Container();
  /** Davanti alla locomotiva, perché il lampo del contatto si vede sopra il pantografo. */
  private readonly _arco = new Container();
  private readonly _forme: Graphics[];
  private readonly _pool: Scintilla[];
  private readonly _libere: Scintilla[];
  private readonly _inVolo: Scintilla[] = [];
  private _distanzaScintille = 0;
  private _prossimoArco = Numbers.randomBetweenInterval(CONFIG.arco.ogniPx);
  private _arcoResiduo = 0;
  private _cambioForma = 0;

  /**
   * @param dietro contenitore sotto la locomotiva, per le scintille
   * @param davanti contenitore sopra la locomotiva, per l'arco
   */
  constructor(dietro: Container, davanti: Container) {
    dietro.addChild(this._scorre);
    davanti.addChild(this._arco);
    this._forme = Array.from({ length: CONFIG.arco.forme }, () => {
      const forma = disegnaArco();
      forma.visible = false;
      this._arco.addChild(forma);
      return forma;
    });
    this._pool = Array.from({ length: CONFIG.scintille.pool }, () => {
      const scia = new Sprite(Texture.WHITE);
      scia.visible = false;
      this._scorre.addChild(scia);
      const sprite = new Sprite(Texture.WHITE);
      sprite.visible = false;
      this._scorre.addChild(sprite);
      return { sprite, scia, x: 0, y: 0, vx: 0, vy: 0, vita: 0, eta: 0 };
    });
    this._libere = [...this._pool];
  }

  /** Ogni frame, anche a locomotiva ferma: le scintille già partite finiscono di cadere. */
  update(dt: number): void {
    // Lo sprite si aggancia al pixel disegnato nel mondo, non solo dentro il contenitore che scorre.
    const scorreX = this._scorre.x;
    for (let i = this._inVolo.length - 1; i >= 0; i--) {
      const s = this._inVolo[i]!;
      s.eta += dt;
      if (s.eta >= s.vita) {
        s.sprite.visible = false;
        s.scia.visible = false;
        this._inVolo[i] = this._inVolo[this._inVolo.length - 1]!;
        this._inVolo.pop();
        this._libere.push(s);
        continue;
      }
      s.scia.position.copyFrom(s.sprite.position);
      s.scia.visible = true;
      s.vy += CONFIG.scintille.gravita * dt;
      s.x += s.vx * dt;
      s.y += s.vy * dt;
      s.sprite.position.set(alPixel(s.x + scorreX) - scorreX, alPixel(s.y));
      // Sfarfallio: ogni frame una scintilla può affievolirsi, come una scarica.
      s.sprite.alpha = Math.random() < 0.25 ? 0.35 : 1;
    }

    if (this._arcoResiduo > 0) {
      this._arcoResiduo -= dt;
      this._cambioForma -= dt;
      if (this._arcoResiduo <= 0) this.mostraForma(-1);
      else if (this._cambioForma <= 0) this.mostraForma(Math.floor(Math.random() * this._forme.length));
    }
  }

  /** px percorsi in questo frame; x, y: la base della locomotiva. */
  avanza(passo: number, x: number, y: number): void {
    this._scorre.x -= passo;
    const ox = alPixel(x + CONFIG.origine.x);
    const oy = alPixel(y + CONFIG.origine.y);
    // L'arco segue il pantografo anche in salto, a differenza delle scintille che restano indietro.
    this._arco.position.set(ox, oy);

    this._distanzaScintille += passo;
    while (this._distanzaScintille >= CONFIG.scintille.ogniPx) {
      this._distanzaScintille -= CONFIG.scintille.ogniPx;
      if (Math.random() < CONFIG.scintille.probabilita) this.lancia(ox, oy, 1);
    }

    // Il conto verso il prossimo arco corre solo ad arco spento: veloce, gli archi si fanno più fitti ma
    // restano lampi, non una luce fissa.
    if (this._arcoResiduo > 0) return;
    this._prossimoArco -= passo;
    if (this._prossimoArco <= 0) {
      this._prossimoArco = Numbers.randomBetweenInterval(CONFIG.arco.ogniPx);
      this._arcoResiduo = Numbers.randomBetweenInterval(CONFIG.arco.durataSecondi);
      this.mostraForma(Math.floor(Math.random() * this._forme.length));
      this.lancia(ox, oy, Math.round(Numbers.randomBetweenInterval(CONFIG.scintille.perArco)));
    }
  }

  /** L'arco del pantografo resterebbe sospeso sui pezzi fino a fine durata. */
  spegni(): void {
    this._arcoResiduo = 0;
    this.mostraForma(-1);
  }

  destroy(): void {
    this._arco.destroy({ children: true });
    this._scorre.destroy({ children: true });
  }

  /** -1 spegne l'arco. */
  private mostraForma(indice: number): void {
    this._cambioForma = CONFIG.arco.cambioFormaSecondi;
    for (let i = 0; i < this._forme.length; i++) this._forme[i]!.visible = i === indice;
  }

  private lancia(ox: number, oy: number, quante: number): void {
    const c = CONFIG.scintille;
    for (let i = 0; i < quante; i++) {
      const s = this._libere.pop();
      if (!s) return;
      this._inVolo.push(s);
      const angolo = Numbers.toRadians(Numbers.randomBetweenInterval(c.angoloGradi));
      const velocita = Numbers.randomBetweenInterval(c.velocita);
      s.vx = Math.cos(angolo) * velocita;
      s.vy = -Math.sin(angolo) * velocita;
      s.vita = Numbers.randomBetweenInterval(c.vitaSecondi);
      s.eta = 0;
      const lato = c.lati[Math.floor(Math.random() * c.lati.length)]! / GRANA;
      const colore = CONFIG.colori.scintille[Math.floor(Math.random() * CONFIG.colori.scintille.length)]!;
      s.sprite.width = lato;
      s.sprite.height = lato;
      s.sprite.tint = colore;
      s.scia.width = lato;
      s.scia.height = lato;
      s.scia.tint = colore;
      s.sprite.alpha = 1;
      s.scia.alpha = 0.5;
      s.scia.visible = false;
      s.x = ox - this._scorre.x;
      s.y = oy;
      s.sprite.position.set(alPixel(s.x + this._scorre.x) - this._scorre.x, s.y);
      s.sprite.visible = true;
    }
  }
}

/**
 * Un fulmine di pixel che sale dal pantografo: disegnato in pixel e poi portato in px di gioco: vertici spostati di lato,
 * uniti da tratti diagonali. Nucleo bianco con alone azzurro a destra e bordo blu a sinistra; a volte un ramo.
 */
function disegnaArco(): Graphics {
  const a = CONFIG.arco;
  const g = new Graphics();
  g.scale.set(1 / GRANA);
  const altezza = Math.round(Numbers.randomBetweenInterval(a.altezza) * GRANA);
  const punto = (x: number, y: number) => {
    g.rect(x - 2, y, 1, 1).fill(CONFIG.colori.bordo);
    g.rect(x + 1, y, 1, 1).fill(CONFIG.colori.alone);
    g.rect(x - 1, y, 2, 1).fill(CONFIG.colori.nucleo);
  };
  let x = 0;
  let y = 0;
  let verso = Math.random() < 0.5 ? -1 : 1;
  let ramoFatto = false;
  while (-y < altezza) {
    const salita = Math.round(Numbers.randomBetweenInterval(a.salita));
    const scarto = verso * Math.round(Numbers.randomBetweenInterval(a.scarto));
    // Tratto diagonale fino al vertice successivo, un pixel per riga.
    for (let k = 1; k <= salita; k++) punto(x + Math.round((scarto * k) / salita), y - k);
    x += scarto;
    y -= salita;
    verso = -verso;
    if (!ramoFatto && -y > altezza / 3 && Math.random() < a.probabilitaRamo) {
      ramoFatto = true;
      for (let k = 1; k <= 7; k++) g.rect(x + verso * k, y - k, 1, 1).fill(k > 5 ? CONFIG.colori.alone : CONFIG.colori.nucleo);
    }
  }
  // Lampo nel punto di contatto.
  g.rect(-5, -1, 10, 2).fill(CONFIG.colori.alone);
  g.rect(-3, -3, 6, 5).fill(CONFIG.colori.alone);
  g.rect(-2, -2, 4, 4).fill(CONFIG.colori.nucleo);
  return g;
}

export default Scintille;
