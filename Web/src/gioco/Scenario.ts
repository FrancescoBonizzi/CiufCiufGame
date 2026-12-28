import { Container, Sprite } from "pixi.js";
import type { IdLivello } from "../config/livelli.ts";
import { SCENARI } from "../config/scenari.ts";
import { textureCielo, textureStrato } from "../grafica/textures.ts";
import Strato from "./Strato.ts";
import { creaCampagna } from "./vita/campagna.ts";
import { creaCittadina } from "./vita/cittadina.ts";
import { creaPorto } from "./vita/porto.ts";
import type { CreaVita, Treno, Vita } from "./vita/Vita.ts";

const VITA: Record<IdLivello, CreaVita> = { facile: creaCampagna, medio: creaCittadina, difficile: creaPorto };

// Il cielo e ciò che ci sta dentro (mongolfiera, stelle, nave) sullo stage, fermi; gli strati nel mondo, con lo
// scossone. Quelli davanti al treno in un contenitore a parte, che Game mette sopra a tutto.
class Scenario {
  private readonly _strati: Strato[] = [];
  private readonly _vita: Vita;

  constructor(stage: Container, mondo: Container, davanti: Container, livello: IdLivello) {
    const cielo = new Container();
    cielo.addChild(new Sprite(textureCielo(livello)));
    stage.addChildAt(cielo, 0);
    // Fra le colline e il resto: qui volano le rondini.
    const volo = new Container();

    const perNome = new Map<string, Strato>();
    for (const [i, config] of SCENARI[livello].entries()) {
      const strato = new Strato(config.davanti ? davanti : mondo, config, config.periodo ? null : textureStrato(livello, config.nome));
      this._strati.push(strato);
      perNome.set(config.nome, strato);
      if (i === 0) mondo.addChild(volo);
    }
    this._vita = VITA[livello]({
      cielo,
      volo,
      strato: (nome) => {
        const strato = perNome.get(nome);
        if (!strato) throw new Error(`Strato "${nome}" assente in ${livello}`);
        return strato;
      },
    });
  }

  /** px percorsi dal terreno in questo frame. */
  scorri(passo: number): void {
    for (const strato of this._strati) strato.scorri(passo);
  }

  /** Ogni frame, anche a treno fermo: il mulino gira lo stesso. */
  anima(dt: number, treno: Treno): void {
    this._vita.update(dt, treno);
  }

  destroy(): void {
    this._vita.destroy?.();
  }
}

export default Scenario;
