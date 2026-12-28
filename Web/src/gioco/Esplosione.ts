import { Container, Sprite } from "pixi.js";
import { COMUNE } from "../config/livelli.ts";
import { alPixel } from "../config.ts";
import { type PezzoLocomotiva, pezziLocomotiva, texturePezzo, texturesEffetto } from "../grafica/textures.ts";
import ParticleSystem from "../particles/ParticleSystem.ts";
import type { Preferenze } from "../preferenze.ts";
import Numbers from "../services/Numbers.ts";

const POSE = 16;
const QUARTO = POSE / 4;
/** Quanto accelera un pezzo che si ribalta, in sedicesimi di giro al secondo quadrato. */
const CADUTA = 60;
/** Da dove esce l'ultimo fumo: il pezzo più in alto di ogni treno. */
const FUMANTI = new Set(["fumaiolo", "cappa", "pantografo"]);
const ULTIMO_FUMO = { da: 0.5, a: 2, ogni: 0.17 };

interface Frammento {
  pezzo: PezzoLocomotiva;
  sprite: Sprite;
  ruota: boolean;
  /** Posizione esatta del centro; lo sprite ne prende l'arrotondamento al pixel disegnato. */
  x: number;
  y: number;
  vx: number;
  vy: number;
  /** In sedicesimi di giro, senso orario; lo sprite ne mostra la posa più vicina. */
  posa: number;
  /** Sedicesimi al secondo. */
  giro: number;
  aTerra: boolean;
}

// Lo schianto nel medio e nel difficile: la locomotiva si smonta nei suoi pezzi, nel colore scelto, che volano,
// rimbalzano sul binario e si fermano; le ruote rotolano via. Nuvolette e stelline, niente fuoco: un giocattolo che si
// rompe. Le pose girate sono disegnate (strumenti/treni.py): ruotare lo sprite di una frazione sgranerebbe la griglia.
class Esplosione {
  private readonly _strato = new Container();
  private readonly _frammenti: Frammento[] = [];
  private readonly _nuvole: ParticleSystem;
  private readonly _stelle: ParticleSystem;
  private readonly _fumo: ParticleSystem;
  private _tempo = 0;
  private _prossimoFumo = ULTIMO_FUMO.da;

  constructor(parent: Container, private readonly _preferenze: Preferenze) {
    const dietro = new Container();
    parent.addChild(dietro, this._strato);
    const fermo = { rotationSpeed: { min: 0, max: 0 }, scale: { min: 1, max: 1 }, crescita: false };
    this._nuvole = new ParticleSystem(dietro, {
      ...fermo,
      fotogrammi: texturesEffetto("fumo"),
      density: 1,
      numParticles: { min: 14, max: 14 },
      speed: { min: 40, max: 120 },
      acceleration: { min: -60, max: -30 },
      lifetimeSeconds: { min: 0.45, max: 0.7 },
      spawnAngleDegrees: { min: -10, max: 190 },
    });
    this._stelle = new ParticleSystem(this._strato, {
      ...fermo,
      fotogrammi: [texturePezzo("stella")],
      density: 1,
      numParticles: { min: 9, max: 9 },
      speed: { min: 110, max: 190 },
      acceleration: { min: -150, max: -110 },
      lifetimeSeconds: { min: 0.5, max: 0.75 },
      spawnAngleDegrees: { min: 10, max: 170 },
    });
    this._fumo = new ParticleSystem(dietro, {
      ...fermo,
      fotogrammi: texturesEffetto("fumo"),
      density: 10,
      numParticles: { min: 1, max: 1 },
      speed: { min: 22, max: 34 },
      acceleration: { min: -12, max: -4 },
      lifetimeSeconds: { min: 0.8, max: 1.1 },
      spawnAngleDegrees: { min: 75, max: 105 },
    });
  }

  /** @param x, y la base della locomotiva (ancora 0.5, 1). */
  scoppia(x: number, y: number): void {
    const { lato, slancio, su, giri } = COMUNE.esplosione;
    const pezzi = pezziLocomotiva(this._preferenze.locomotiva, this._preferenze.colore);
    const mezzo = Math.max(...pezzi.map((p) => Math.abs(p.x)));
    for (const pezzo of pezzi) {
      const sprite = new Sprite(pezzo.pose[0]);
      sprite.anchor.set(0.5);
      this._strato.addChild(sprite);
      const verso = pezzo.x / mezzo;
      const ruota = pezzo.nome.startsWith("ruota");
      const giro = Numbers.randomBetweenInterval(giri) * POSE * (Math.random() < 0.5 + verso * 0.4 ? 1 : -1);
      const frammento: Frammento = {
        pezzo,
        sprite,
        ruota,
        x: x + pezzo.x,
        y: y + pezzo.y,
        vx: verso * lato + slancio + Numbers.randomBetween(-25, 25),
        // Le ruote saltano poco: devono toccare presto il binario e rotolare via.
        vy: -Numbers.randomBetweenInterval(su) * (ruota ? 0.5 : 1),
        posa: 0,
        giro,
        aTerra: false,
      };
      this._frammenti.push(frammento);
      this.disponi(frammento);
    }
    const centro = y - 20;
    this._nuvole.emit(x, centro);
    this._stelle.emit(x, centro);
  }

  update(dt: number): void {
    this._nuvole.update(dt);
    this._stelle.update(dt);
    this._fumo.update(dt);
    if (this._frammenti.length === 0) return;
    this._tempo += dt;
    for (const f of this._frammenti) {
      this.muovi(f, dt);
      this.disponi(f);
    }
    if (this._tempo >= this._prossimoFumo && this._tempo < ULTIMO_FUMO.a) {
      this._prossimoFumo += ULTIMO_FUMO.ogni;
      const fumante = this._frammenti.find((f) => FUMANTI.has(f.pezzo.nome));
      if (fumante) this._fumo.emit(fumante.x, fumante.y);
    }
  }

  destroy(): void {
    this._nuvole.destroy();
    this._stelle.destroy();
    this._fumo.destroy();
    this._strato.destroy({ children: true });
  }

  private muovi(f: Frammento, dt: number): void {
    const { gravita, rimbalzo, attrito } = COMUNE.esplosione;
    if (!f.aTerra) f.vy += gravita * dt;
    f.x += f.vx * dt;
    f.y += f.vy * dt;
    f.posa += f.giro * dt;

    if (f.aTerra) {
      // Una ruota perde poca velocità; gli altri pezzi strisciano e si fermano.
      f.vx *= Math.pow(f.ruota ? 0.75 : 0.02, dt);
      if (Math.abs(f.vx) < 4) f.vx = 0;
      if (f.ruota) f.giro = this.rotolamento(f);
      else this.corica(f, dt);
    } else if (f.vy > 0 && f.y + this.fondo(f) > 0) {
      f.vy *= -rimbalzo;
      if (!f.ruota) f.vx *= attrito;
      f.giro = f.ruota ? this.rotolamento(f) : f.giro * attrito;
      if (Math.abs(f.vy) < 45) {
        f.vy = 0;
        f.aTerra = true;
        if (!f.ruota) f.giro = 0;
      }
    }
    // Un pezzo lungo che gira vicino al binario ci affonderebbe: poggia sempre sul suo punto più basso.
    if (f.aTerra || f.y + this.fondo(f) > 0) f.y = -this.fondo(f);
  }

  /** Il giro di una ruota che non striscia. */
  private rotolamento(f: Frammento): number {
    return (f.vx / (2 * Math.PI * this.fondo(f))) * POSE;
  }

  /** Un pezzo in bilico su uno spigolo cade sul lato più vicino, uno lungo sempre di piatto: ritto sembrerebbe un palo. */
  private corica(f: Frammento, dt: number): void {
    const [sdraiato, ritto] = [f.pezzo.fondo[0]!, f.pezzo.fondo[QUARTO]!];
    const lungo = Math.max(sdraiato, ritto) > 1.3 * Math.min(sdraiato, ritto);
    const [passo, primo] = lungo ? [QUARTO * 2, sdraiato < ritto ? 0 : QUARTO] : [QUARTO, 0];
    const piatta = Math.round((f.posa - primo) / passo) * passo + primo;
    const manca = piatta - f.posa;
    // Cade sempre più in fretta, come ciò che si ribalta.
    f.giro += Math.sign(manca) * CADUTA * dt;
    if (Math.abs(manca) > Math.abs(f.giro * dt)) return;
    f.posa = piatta;
    f.giro = 0;
  }

  private sedicesimo(f: Frammento): number {
    return ((Math.round(f.posa) % POSE) + POSE) % POSE;
  }

  private fondo(f: Frammento): number {
    return f.pezzo.fondo[this.sedicesimo(f)]!;
  }

  private disponi(f: Frammento): void {
    const posa = this.sedicesimo(f);
    f.sprite.texture = f.pezzo.pose[posa % QUARTO]!;
    f.sprite.rotation = (Math.floor(posa / QUARTO) * Math.PI) / 2;
    f.sprite.position.set(alPixel(f.x), alPixel(f.y));
  }
}

export default Esplosione;
