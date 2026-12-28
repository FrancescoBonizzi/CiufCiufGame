import { Container, Sprite } from "pixi.js";
import { alPixel, GAME } from "../../config.ts";
import { texturesVita } from "../../grafica/textures.ts";
import { Animato, type CreaVita } from "./Vita.ts";

/** x sullo schermo a cui la mucca comincia ad alzare la testa e a cui torna all'erba, in px di gioco. */
const MUCCA_GUARDA = 260;
const MUCCA_SMETTE = 30;
const ALZA = 8; // fotogrammi per alzare la testa; gli altri la riabbassano

export const creaCampagna: CreaVita = ({ cielo, volo, strato }) => {
  const mulino = new Animato(texturesVita("mulino"), 9);
  strato("fattoria").aggiungi(mulino, 626, -2, { margine: 120 });

  const quadriMucca = texturesVita("mucca");
  const mucche = [380, 960].map((x) => {
    const mucca = new Sprite(quadriMucca[0]);
    mucca.anchor.set(0, 1);
    strato("alberi").aggiungi(mucca, x, 124, { margine: 100 });
    return mucca;
  });

  const mongolfiera = new Sprite(texturesVita("mongolfiera")[0]);
  cielo.addChild(mongolfiera);

  const rondini = Array.from({ length: 6 }, () => {
    const rondine = new Animato(texturesVita("rondini"), 9);
    volo.addChild(rondine);
    return rondine;
  });

  const quadriFarfalle = texturesVita("farfalle");
  const farfalle = Array.from({ length: 7 }, (_, i) => {
    const colore = i % 3;
    const posto = new Container();
    const farfalla = new Animato(quadriFarfalle.slice(colore * 8, colore * 8 + 8), 12, [0.5, 0.5]);
    posto.addChild(farfalla);
    strato("farfalle").aggiungi(posto, i * 167 + 40, -34 - ((i * 37) % 46), { margine: 80 });
    return { farfalla, fase: i * 1.7 };
  });

  let tempo = 0;
  return {
    update(dt) {
      tempo += dt;
      mulino.avanza(dt);

      for (const mucca of mucche) {
        const x = mucca.x;
        let quadro = 0;
        if (x < MUCCA_GUARDA) quadro = Math.min(ALZA, Math.floor((MUCCA_GUARDA - x) / 5.5));
        if (x < MUCCA_SMETTE) quadro = Math.min(quadriMucca.length - 1, ALZA + Math.floor((MUCCA_SMETTE - x) / 7));
        mucca.texture = quadriMucca[quadro]!;
      }

      const giro = GAME.width + 70;
      mongolfiera.position.set(alPixel(GAME.width + 25 - ((tempo * 4.5 + 150) % giro)), alPixel(48 + Math.sin(tempo * 0.5) * 3.5));

      for (const [i, rondine] of rondini.entries()) {
        rondine.avanza(dt);
        const avanti = ((tempo * 31 + i * 6) % 750) - 60;
        const fila = (i % 3) * 9.5 + i * 3;
        rondine.position.set(alPixel(avanti - fila), alPixel(-174 + i * 4.5 + Math.abs(i - 3) * 2 + Math.sin(tempo * 1.3 + i) * 2.5));
      }

      for (const { farfalla, fase } of farfalle) {
        farfalla.avanza(dt);
        farfalla.position.set(alPixel(Math.sin(tempo * 0.9 + fase) * 20), alPixel(Math.sin(tempo * 2.3 + fase) * 5));
      }
    },
  };
};
