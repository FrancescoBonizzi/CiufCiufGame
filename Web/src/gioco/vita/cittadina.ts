import { Container, Sprite, Texture, Rectangle } from "pixi.js";
import { alPixel, GRANA } from "../../config.ts";
import FINESTRE from "../../grafica/finestre.json";
import { texturesEffetto, texturesVita } from "../../grafica/textures.ts";
import ParticleSystem from "../../particles/ParticleSystem.ts";
import { Animato, type CreaVita, Stormo } from "./Vita.ts";

// Punti misurati su scenari/medio/case.png e banchina.png, in pixel disegnati.
const COMIGNOLI = [[95, 62], [305, 64], [676, 54], [1027, 20], [1201, 55]] as const;
const GATTO = [354, 108] as const;
const LAMPIONI = [16, 232] as const;
const LAMPIONE_Y = 18;
/** Cime delle panchine e bordo della banchina su cui stanno i piccioni: ripetizione della banchina, x, y. */
const PICCIONI = [[0, 118, 109], [0, 146, 109], [0, 210, 109], [2, 52, 74], [2, 84, 74], [2, 330, 109]] as const;
const GIRI = 4;

/** Quasi tutte accese a fine viaggio (60 secondi): la sera arriva mentre si gioca. */
const PRIMA_FINESTRA = 1.5;
const OGNI = 1.4;

export const creaCittadina: CreaVita = ({ strato }) => {
  const case_ = strato("case");
  const banchina = strato("banchina");

  const luci = texturesVita("finestre")[0]!;
  const finestre = FINESTRE.map(([x, y, l, a]) => {
    const vetro = new Sprite(new Texture({ source: luci.source, frame: new Rectangle(x! / GRANA, y! / GRANA, l! / GRANA, a! / GRANA) }));
    vetro.visible = false;
    case_.aggiungi(vetro, x!, y!, { margine: 80 });
    return vetro;
  });
  // Un ordine a caso a ogni partita, ma le prime due o tre fra quelle già in vista: si deve notare subito.
  const ordine = finestre
    .map((vetro) => ({ vetro, peso: Math.random() + (vetro.x > 40 && vetro.x < 400 ? 0 : 0.35) }))
    .sort((a, b) => a.peso - b.peso)
    .map((o) => o.vetro);

  const gatto = new Animato(texturesVita("gatto"), 7, [0.5, 1]);
  case_.aggiungi(gatto, ...GATTO);

  const fumi = COMIGNOLI.map(([x, y], i) => {
    const bocca = new Container();
    case_.aggiungi(bocca, x, y, { margine: 120 });
    const sbuffi = new ParticleSystem(bocca, {
      fotogrammi: texturesEffetto("fumo").slice(0, 2),
      density: 6,
      numParticles: { min: 1, max: 1 },
      speed: { min: 9, max: 13 },
      acceleration: { min: -1, max: 0 },
      rotationSpeed: { min: 0, max: 0 },
      lifetimeSeconds: { min: 2.4, max: 3.2 },
      scale: { min: 1, max: 1 },
      crescita: false,
      colors: ["#ffd9dc", "#f3c6dc"],
      spawnAngleDegrees: { min: 95, max: 125 },
    });
    return { sbuffi, attesa: i * 0.3 };
  });

  const quadriFalena = texturesVita("falena");
  const falene = Array.from({ length: GIRI }, (_, giro) => giro).flatMap((giro) =>
    LAMPIONI.map((x, i) => {
      const lampada = new Container();
      banchina.aggiungi(lampada, x + giro * banchina.larghezza, LAMPIONE_Y, { giri: GIRI });
      return Array.from({ length: 3 }, (_, k) => {
        const falena = new Animato(quadriFalena, 11, [0.5, 0.5]);
        lampada.addChild(falena);
        return { falena, fase: giro * 1.3 + i * 2.1 + k * 2.4, raggio: 6 + k * 3 };
      });
    }).flat(),
  );

  const piccioni = new Stormo(texturesVita("piccione"), texturesVita("piccione-volo"), true);
  for (const [giro, x, y] of PICCIONI) {
    const posto = new Container();
    // Il margine è largo: chi vola via si allontana dal suo posto, che non deve saltare a destra con lui in vista.
    banchina.aggiungi(posto, x + giro * banchina.larghezza, y, { giri: GIRI, margine: 500 });
    piccioni.aggiungi(posto);
  }

  let tempo = 0;
  let accese = 0;
  return {
    update(dt, treno) {
      tempo += dt;
      while (accese < ordine.length && tempo > PRIMA_FINESTRA + accese * OGNI) ordine[accese++]!.visible = true;
      gatto.avanza(dt);
      for (const f of fumi) {
        f.sbuffi.update(dt);
        f.attesa -= dt;
        if (f.attesa > 0) continue;
        f.attesa = 0.7 + Math.random() * 0.4;
        f.sbuffi.emit(0, 0);
      }
      for (const { falena, fase, raggio } of falene) {
        falena.avanza(dt);
        falena.position.set(
          alPixel(Math.sin(tempo * 2.7 + fase) * raggio),
          alPixel(Math.cos(tempo * 3.9 + fase * 1.7) * raggio * 0.6 + Math.sin(tempo * 7 + fase)),
        );
      }
      piccioni.update(dt, treno);
    },
    destroy() {
      for (const f of fumi) f.sbuffi.destroy();
      // Ritagli del foglio in cache: si distrugge il ritaglio, non la sorgente.
      for (const vetro of finestre) vetro.texture.destroy(false);
    },
  };
};
