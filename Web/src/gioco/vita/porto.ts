import { Container, Sprite, Texture } from "pixi.js";
import { alPixel, GAME, GRANA } from "../../config.ts";
import { texturesVita } from "../../grafica/textures.ts";
import Numbers from "../../services/Numbers.ts";
import { type CreaVita, Stormo } from "./Vita.ts";

const PIXEL = 1 / GRANA;
/** L'orizzonte del cielo, dall'alto dello schermo, e la rotaia: in px di gioco. */
const ORIZZONTE = 150;
const ROTAIA = 234;

// Punti misurati su scenari/difficile/porto.png, in pixel disegnati.
const FARI_DEL_MOLO = [235, 602, 981, 1366] as const;
/** Bordo sinistro della gru, il suo piano d'appoggio, e dove prende e posa il container (il suo centro). */
const GRU = { x: 876, y: 151, prende: { x: 1034, y: 94 }, posa: { x: 1112, y: 150 }, braccio: 72 } as const;

const FASI_FASCIO = 7;
/** Il centro del vetro del faro, in pixel disegnati dall'angolo in alto a sinistra di vita/isola.png. */
const LANTERNA = { x: 55, y: 18 } as const;

const quadrato = (lato: number, colore: number): Sprite => {
  const s = new Sprite(Texture.WHITE);
  s.width = lato;
  s.height = lato;
  s.tint = colore;
  return s;
};

const stelle = (cielo: Container) => {
  const fisse = Array.from({ length: 42 }, () => {
    const s = quadrato(Math.random() < 0.4 ? PIXEL * 2 : PIXEL, Math.random() < 0.3 ? 0xffe9c0 : 0xffffff);
    // Più fitte in alto, dove il cielo è già scuro.
    const y = Math.random() ** 1.6 * 92;
    s.position.set(alPixel(Math.random() * GAME.width), alPixel(y));
    cielo.addChild(s);
    return { s, forza: 0.9 - (y / 92) * 0.6, fase: Math.random() * 7, ritmo: Numbers.randomBetween(0.8, 2.2) };
  });
  const cadente = new Container();
  const SCIA = 24;
  for (let i = SCIA - 1; i >= 0; i--) {
    // La testa si vede anche contro un cielo ancora chiaro, la scia si assottiglia.
    const p = quadrato(PIXEL * (i < 3 ? 3 : i < 12 ? 2 : 1), i < 3 ? 0xffffff : 0xfff3cf);
    p.position.set(i * PIXEL * 2, -i * PIXEL);
    p.alpha = 1 - i / SCIA;
    cadente.addChild(p);
  }
  cadente.visible = false;
  cielo.addChild(cadente);
  let attesa = Numbers.randomBetween(4, 8);
  const DURATA = 1.1;
  let volo = 0;
  let da = { x: 0, y: 0 };
  return (dt: number, tempo: number) => {
    for (const { s, forza, fase, ritmo } of fisse) {
      // A scalini: una dissolvenza continua di un pixel solo non si vede, uno scatto sì.
      s.alpha = forza * (Math.round((Math.sin(tempo * ritmo + fase) * 0.5 + 0.5) * 3) / 3) * 0.75 + forza * 0.25;
    }
    if (cadente.visible) {
      volo += dt;
      cadente.position.set(alPixel(da.x - volo * 190), alPixel(da.y + volo * 95));
      cadente.alpha = Math.min(1, (DURATA - volo) * 4);
      if (volo > DURATA) cadente.visible = false;
      return;
    }
    attesa -= dt;
    if (attesa > 0) return;
    attesa = Numbers.randomBetween(9, 18);
    volo = 0;
    da = { x: Numbers.randomBetween(200, GAME.width), y: Numbers.randomBetween(8, 30) };
    cadente.visible = true;
  };
};

/** Una lampada riflessa: trattini uno sotto l'altro che si allargano e si stringono con l'onda. */
const riflesso = (righe: number, larghezza: number, colore: number) => {
  const nodo = new Container();
  const trattini = Array.from({ length: righe }, (_, i) => {
    const s = new Sprite(Texture.WHITE);
    s.anchor.x = 0.5;
    s.height = PIXEL * 2;
    s.tint = colore;
    s.alpha = 0.75 - (i / righe) * 0.5;
    s.y = i * PIXEL * 5;
    nodo.addChild(s);
    return s;
  });
  const fase = Math.random() * 7;
  const anima = (tempo: number) => {
    for (const [i, s] of trattini.entries()) {
      const onda = Math.sin(tempo * 2.6 + fase + i * 1.9);
      s.width = Math.max(1, Math.round(larghezza * (0.65 + 0.35 * onda) * (1 - i / (righe * 2)))) * 2 * PIXEL;
      s.x = Math.round(Math.sin(tempo * 1.7 + fase + i * 2.3) * 2) * PIXEL;
    }
  };
  return { nodo, anima };
};

/** Prende il container dalla pila, lo porta oltre e lo posa sul molo; poi lo riporta indietro. */
const muoviGru = (tempo: number): { x: number; y: number } => {
  const { prende, posa, braccio } = GRU;
  const alto = braccio + 28;
  const durate = [2.5, 1.6, 4, 2.6, 3, 2.6, 4, 1.6];
  let t = tempo % durate.reduce((a, b) => a + b, 0);
  let fase = 0;
  while (t > durate[fase]!) t -= durate[fase++]!;
  const q = Numbers.clamp01(t / durate[fase]!);
  const dolce = q * q * (3 - 2 * q);
  switch (fase) {
    case 0: return { x: prende.x, y: prende.y };
    case 1: return { x: prende.x, y: Numbers.lerp(prende.y, alto, dolce) };
    case 2: return { x: Numbers.lerp(prende.x, posa.x, dolce), y: alto };
    case 3: return { x: posa.x, y: Numbers.lerp(alto, posa.y, dolce) };
    case 4: return { x: posa.x, y: posa.y };
    case 5: return { x: posa.x, y: Numbers.lerp(posa.y, alto, dolce) };
    case 6: return { x: Numbers.lerp(posa.x, prende.x, dolce), y: alto };
    default: return { x: prende.x, y: Numbers.lerp(alto, prende.y, dolce) };
  }
};

export const creaPorto: CreaVita = ({ cielo, strato }) => {
  const animaStelle = stelle(cielo);

  const costa = strato("costa");
  const basso = (ORIZZONTE + 5 - ROTAIA) * GRANA;
  const figura = (nome: "costa" | "isola") => {
    const s = new Sprite(texturesVita(nome)[0]);
    s.anchor.set(0, 1);
    return s;
  };
  const isola = figura("isola");
  const quadriFascio = texturesVita("fascio");
  const fascio = new Sprite(quadriFascio[0]);
  fascio.anchor.set(0, 0.5);
  fascio.blendMode = "add";
  costa.aggiungi(figura("costa"), 60, basso, { margine: 520 });
  costa.aggiungi(isola, 700, basso, { margine: 400 });
  // Il fascio si specchia attorno al centro del vetro: da un altro punto, a ogni mezzo giro la luce uscirebbe da
  // fuori la torre. Il margine è quello dell'isolotto visto da lì, così ricompaiono insieme.
  costa.aggiungi(fascio, 700 + LANTERNA.x, basso - isola.height * GRANA + LANTERNA.y, { margine: 400 - LANTERNA.x });

  const porto = strato("porto");
  const gru = new Container();
  const corpo = new Sprite(texturesVita("gru")[0]);
  corpo.anchor.set(0, 1);
  const funi = [-14, 14].map((dx) => {
    const fune = new Sprite(Texture.WHITE);
    fune.tint = 0x4a506a;
    fune.width = PIXEL;
    gru.addChild(fune);
    return { fune, dx };
  });
  const container = new Sprite(texturesVita("container")[0]);
  container.anchor.set(0.5, 1);
  gru.addChild(container, corpo);
  porto.aggiungi(gru, GRU.x, GRU.y, { margine: 260 });

  const riflessi = FARI_DEL_MOLO.map((x) => {
    const r = riflesso(8, 9, 0xffd98a);
    porto.aggiungi(r.nodo, x, 188, { margine: 40 });
    return r;
  });

  const rotta = new Container();
  const nave = new Sprite(texturesVita("nave")[0]);
  nave.anchor.set(0.5, 1);
  // Il disegno ha la prua a sinistra, la nave va verso destra.
  nave.scale.x = -1;
  for (const x of [-44, -30]) {
    const luce = riflesso(4, 6, 0xffd98a);
    luce.nodo.position.set(x, 1);
    rotta.addChild(luce.nodo);
    riflessi.push(luce);
  }
  rotta.addChild(nave);
  strato("nave").aggiungi(rotta, 820, -92, { margine: 270 });

  const acqua = strato("acqua");
  const barche = ([["barca", 210, -76], ["veliero", 760, -74], ["barca", 1290, -70]] as const).map(([nome, x, y], i) => {
    const posto = new Container();
    const barca = new Sprite(texturesVita(nome)[0]);
    barca.anchor.set(0.5, 1);
    const luce = riflesso(3, 5, 0xffd98a);
    luce.nodo.position.set(barca.width * 0.3, 1);
    posto.addChild(luce.nodo, barca);
    acqua.aggiungi(posto, x, y, { margine: 120 });
    riflessi.push(luce);
    return { barca, fase: i * 2.1 };
  });

  // Il mare dipinto sta fermo col cielo: sono queste increspature a farlo scorrere.
  for (let i = 0; i < 26; i++) {
    const onda = riflesso(1, Numbers.randomBetween(4, 11), i % 4 === 0 ? 0xf2b39a : 0x3f8fb4);
    acqua.aggiungi(onda.nodo, (i * 1700) / 26 + Math.random() * 40, -112 + Math.random() * 40, { margine: 40 });
    riflessi.push(onda);
  }

  const gabbiani = new Stormo(texturesVita("gabbiano"), texturesVita("gabbiano-volo"), true);
  const banchina = strato("banchina");
  for (const [giro, x] of [[0, 330], [1, 60], [1, 100], [2, 420], [3, 250]] as const) {
    const posto = new Container();
    banchina.aggiungi(posto, x + giro * banchina.larghezza, 3, { giri: 4, margine: 500 });
    gabbiani.aggiungi(posto);
  }

  let tempo = 0;
  return {
    update(dt, treno) {
      tempo += dt;
      animaStelle(dt, tempo);
      nave.y = alPixel(Math.sin(tempo * 0.8) * 0.7);

      // Il giro si legge da lunghezza e verso: sette disegni da faccia a di lato, specchiati per l'altra metà.
      const giro = Math.cos(tempo * 0.9);
      fascio.texture = quadriFascio[Math.min(FASI_FASCIO - 1, Math.floor(Math.abs(giro) * FASI_FASCIO))]!;
      fascio.scale.x = giro < 0 ? -1 : 1;

      const { x, y } = muoviGru(tempo);
      const [cx, cy] = [(x - GRU.x) / GRANA, (y - GRU.y) / GRANA];
      container.position.set(alPixel(cx), alPixel(cy));
      const braccio = (GRU.braccio - GRU.y) / GRANA;
      for (const { fune, dx } of funi) {
        fune.position.set(alPixel(cx + dx * PIXEL), braccio);
        fune.height = Math.max(0, alPixel(cy) - container.height - braccio);
      }

      for (const r of riflessi) r.anima(tempo);
      for (const { barca, fase } of barche) barca.y = alPixel(Math.sin(tempo * 1.4 + fase) * 1.1);
      gabbiani.update(dt, treno);
    },
  };
};
