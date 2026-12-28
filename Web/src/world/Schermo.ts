import { Container, RenderTexture, Sprite, UPDATE_PRIORITY, type Application } from "pixi.js";
import { GAME, GRANA } from "../config.ts";

// Il gioco si disegna su un'immagine di 960×540 pixel, che poi riempie la finestra: così tutto cade sulla stessa
// griglia di pixel qualunque sia lo schermo. Disegnando direttamente sul canvas ingrandito, `roundPixels`
// aggancerebbe ai pixel del canvas e ogni strato scorrerebbe su una griglia sua.
class Schermo {
  private readonly _immagine = RenderTexture.create({
    width: GAME.width,
    height: GAME.height,
    resolution: GRANA,
    scaleMode: "nearest",
  });
  private readonly _quadro = new Container();
  private _densita: MediaQueryList | null = null;

  constructor(
    private readonly _app: Application,
    private readonly _contenitore: HTMLElement,
  ) {
    this._quadro.addChild(new Sprite(this._immagine));
    // Al posto del disegno di Pixi, che va dritto sul canvas, e alla sua stessa priorità: dopo ogni update.
    _app.ticker.remove(_app.render, _app);
    _app.ticker.add(this.disegna, this, UPDATE_PRIORITY.LOW);
    this.ascoltaDensita();
  }

  /** Adatta il canvas al contenitore, che deve avere una misura. */
  adatta(): void {
    const dpr = window.devicePixelRatio || 1;
    const larghezza = this._contenitore.clientWidth * dpr;
    const altezza = this._contenitore.clientHeight * dpr;
    const [w, h] = [GAME.width * GRANA, GAME.height * GRANA];

    // In pixel del dispositivo, mai in px CSS: a densità 2 un ingrandimento intero può essere 1,5 px CSS.
    let scala = Math.min(larghezza / w, altezza / h);
    const intera = Math.floor(scala);
    // Un filo di bordo vale pixel perfettamente netti; di più no, e si riempie la finestra.
    if (intera >= 1 && scala / intera < 1.03) scala = intera;
    const netta = scala === intera;

    // Con una scala frazionaria "nearest" farebbe pixel da 2 e da 3 mescolati: si disegna all'intero sopra e il
    // browser riduce sfumando meno di un pixel.
    this._app.renderer.resize(GAME.width, GAME.height, netta ? GRANA : GRANA * Math.ceil(scala));
    const { canvas } = this._app;
    const [cw, ch] = [Math.round(w * scala), Math.round(h * scala)];
    // Dopo resize(), che con autoDensity riscrive la misura CSS. A pixel interi del dispositivo, o sfuma anche la
    // scala intera.
    canvas.style.width = `${cw / dpr}px`;
    canvas.style.height = `${ch / dpr}px`;
    canvas.style.left = `${Math.floor((larghezza - cw) / 2) / dpr}px`;
    canvas.style.top = `${Math.floor((altezza - ch) / 2) / dpr}px`;
    canvas.style.imageRendering = netta ? "pixelated" : "auto";
    // Cambiare misura svuota il canvas, e in pausa il ticker è fermo.
    this.disegna();
  }

  destroy(): void {
    this._densita?.removeEventListener("change", this.cambiaDensita);
    this._app.ticker.remove(this.disegna, this);
    this._quadro.destroy({ children: true });
    this._immagine.destroy(true);
  }

  private disegna(): void {
    const { renderer, stage } = this._app;
    renderer.render({ container: stage, target: this._immagine, clear: true, clearColor: GAME.background });
    renderer.render({ container: this._quadro });
  }

  /** Spostando la finestra su uno schermo di densità diversa il contenitore non cambia, i suoi pixel sì. */
  private ascoltaDensita(): void {
    this._densita?.removeEventListener("change", this.cambiaDensita);
    this._densita = window.matchMedia(`(resolution: ${window.devicePixelRatio || 1}dppx)`);
    this._densita.addEventListener("change", this.cambiaDensita);
  }

  private readonly cambiaDensita = (): void => {
    this.ascoltaDensita();
    this.adatta();
  };
}

export default Schermo;
