import { GAME, GRANA } from "../config.ts";

// L'ingrandimento di tutto ciò che è pixel art nel DOM. Si calcola qui e non con le media query perché ogni pixel del
// disegno deve coprire un numero intero di pixel del dispositivo, e le densità sono tante (1,25 e 1,5 su Windows).

/** Unità di interfaccia (due pixel dei PNG) che occupa il menu in orizzontale: figure accanto a titolo e ▶. */
const MENU = { larghezza: 348, altezza: 150 };
/** Ciò che nel menu non si ingrandisce, in px CSS: i margini di 16 e, in larghezza, fino a 17 di barra di scorrimento. */
const MARGINI = { larghezza: 49, altezza: 32 };
const SCALA_MASSIMA = 4;
/** Sotto i 44 px un dito di bambino manca il bottone di pausa, e il tocco arriva alla partita, che fa saltare. */
const DITO = 44;
const LATO_PAUSA = 32;

const applica = (): void => {
  const densita = devicePixelRatio || 1;
  const stile = document.documentElement.style;
  const imposta = (nome: string, pixelDelDispositivo: number) => stile.setProperty(nome, String(pixelDelDispositivo / densita));

  const ciSta = Math.min(
    (innerWidth - MARGINI.larghezza) / MENU.larghezza,
    (innerHeight - MARGINI.altezza) / MENU.altezza,
    SCALA_MASSIMA,
  );
  // Sotto circa 2 px CSS i tasti sarebbero troppo piccoli: lì le figure si restringono da sole (menu.ts) o il menu va
  // in colonna.
  const passi = GRANA * Math.max(Math.round(densita), Math.floor((ciSta * densita) / GRANA));
  imposta("--scala", passi);
  imposta("--scala-grande", passi + GRANA);
  imposta("--lato-pausa", LATO_PAUSA * Math.ceil((DITO * densita) / LATO_PAUSA));

  // Il fondo di menu e pagine: il più piccolo che copre la finestra.
  const [w, h] = [GAME.width * GRANA, GAME.height * GRANA];
  imposta("--scala-sfondo", Math.ceil(Math.max((innerWidth * densita) / w, (innerHeight * densita) / h)));
};

/** Tiene aggiornate le scale di styles.css a ogni cambio di misura o di schermo. */
export const seguiScala = (): void => {
  applica();
  addEventListener("resize", applica);
  // Su mobile la barra degli indirizzi che compare e scompare non sempre emette resize sulla finestra.
  visualViewport?.addEventListener("resize", applica);
  // Spostando la finestra su uno schermo di densità diversa la misura può restare la stessa.
  const ascoltaDensita = () =>
    matchMedia(`(resolution: ${devicePixelRatio || 1}dppx)`).addEventListener(
      "change",
      () => {
        applica();
        ascoltaDensita();
      },
      { once: true },
    );
  ascoltaDensita();
};
