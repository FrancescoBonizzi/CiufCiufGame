import { MUSICA_SCENARIO, SUONI_LOCOMOTIVA } from "../config/audio.ts";
import type { IdLivello } from "../config/livelli.ts";
import { FOTOGRAMMA_LOCOMOTIVA, foglioLocomotiva, pxPerFotogramma } from "../grafica/locomotive.ts";
import { rampaDa } from "../grafica/palette.ts";
import { canvasDa } from "../grafica/immagini.ts";
import {
  COLORI,
  LIVELLI_IN_ORDINE,
  LOCOMOTIVE,
  leggiPreferenze,
  salvaPreferenze,
  type IdColore,
  type IdLocomotiva,
  type Preferenze,
} from "../preferenze.ts";
import { unlockHowler } from "../services/AudioUnlocker.ts";
import { SoundManagerInstance } from "../services/SoundInstance.ts";
import { TESTI } from "../testi.ts";
import { ICONE } from "../ui/icone.ts";
import router from "./router.ts";

/** px/s dell'anteprima: le ruote girano come a velocità moderata, ognuna secondo il suo raggio. */
const VELOCITA_ANTEPRIMA = 120;

/** Campione di colore 12×12 disegnato a pixel, coi toni della stessa rampa che ricolora la locomotiva. */
const campione = (colore: string): HTMLCanvasElement => {
  const canvas = document.createElement("canvas");
  canvas.width = 12;
  canvas.height = 12;
  canvas.className = "pixel campione";
  const ctx = canvas.getContext("2d")!;
  const [luce, pieno, ombra] = rampaDa(colore).map(([r, g, b]) => `rgb(${r} ${g} ${b})`);
  // Righe del disco: c contorno, l luce, p pieno, o ombra.
  const disco = [
    "....cccc....",
    "..ccllllcc..",
    ".clllpppppc.",
    ".cllppppppc.",
    "cllppppppppc",
    "clpppppppppc",
    "cppppppppooc",
    "cppppppppooc",
    ".cppppppoooc",
    ".cppppooooc.",
    "..ccooooocc.",
    "....cccc....",
  ];
  const tinte: Record<string, string> = { c: "#2b2133", l: luce!, p: pieno!, o: ombra! };
  disco.forEach((riga, y) =>
    [...riga].forEach((k, x) => {
      if (k === ".") return;
      ctx.fillStyle = tinte[k]!;
      ctx.fillRect(x, y, 1, 1);
    }),
  );
  return canvas;
};

// Menu illustrato, usabile da chi non legge: tre righe di figure e un grande bottone ▶. Le parole sono
// didascalie. Ogni scelta si salva subito, così la prossima visita riparte da lì.
export function renderMenuPage(container: HTMLElement): void {
  const preferenze = leggiPreferenze();
  const { larghezza, altezza } = FOTOGRAMMA_LOCOMOTIVA;

  const scelta = (riga: string, valore: string, etichetta: string, figura: string, selezionata: boolean) => `
    <button class="scelta" data-riga="${riga}" data-valore="${valore}" aria-pressed="${selezionata}" aria-label="${etichetta}">
      ${figura}
      <span class="didascalia">${etichetta}</span>
    </button>`;

  // Il ▶ viene dopo le scelte, nel markup come sullo schermo: chi sceglie finisce sul tasto per partire, e
  // anche il Tab ci arriva dopo le tre righe. La griglia di styles.css dispone i blocchi secondo l'orientamento.
  container.innerHTML = `
    <main class="menu">
      <h1 class="titolo-logo" aria-label="${TESTI.titolo}">${ICONE.titolo}</h1>
      <section class="menu__scelte">
        <div class="riga" role="group" aria-label="${TESTI.menu.locomotive}">
          ${LOCOMOTIVE.map((id) =>
            scelta("locomotiva", id, TESTI.locomotive[id], `<canvas class="pixel figura-locomotiva" data-locomotiva="${id}" width="${larghezza}" height="${altezza}"></canvas>`, id === preferenze.locomotiva),
          ).join("")}
        </div>
        <div class="riga riga--colori" role="group" aria-label="${TESTI.menu.colori}">
          ${(Object.keys(COLORI) as IdColore[]).map((id) =>
            scelta("colore", id, TESTI.colori[id], `<span class="segnaposto-campione" data-colore="${id}"></span>`, id === preferenze.colore),
          ).join("")}
        </div>
        <div class="riga" role="group" aria-label="${TESTI.menu.scenari}">
          ${LIVELLI_IN_ORDINE.map((id) =>
            scelta("livello", id, `${TESTI.scenari[id]} · ${TESTI.livelli[id]}`, `<span class="figura-scenario" data-scenario="${id}"></span>`, id === preferenze.livello),
          ).join("")}
        </div>
      </section>
      <section class="menu__avvio">
        <canvas id="anteprima" class="pixel anteprima" width="${larghezza}" height="${altezza}"></canvas>
        <div class="azioni">
          <button id="btn-gioca" class="tasto-grande" aria-label="${TESTI.menu.gioca}">${ICONE.gioca}</button>
          <button id="btn-audio" class="tasto-medio" aria-pressed="${preferenze.audio}"></button>
        </div>
      </section>
      <p class="crediti">${TESTI.menu.creditiMusiche}, <a href="https://creativecommons.org/licenses/by/4.0/" target="_blank" rel="noopener">CC BY 4.0</a></p>
    </main>
  `;

  for (const segnaposto of container.querySelectorAll<HTMLElement>(".segnaposto-campione")) {
    segnaposto.replaceWith(campione(COLORI[segnaposto.dataset["colore"] as IdColore]));
  }

  for (const segnaposto of container.querySelectorAll<HTMLElement>(".figura-scenario")) {
    const miniatura = canvasDa(`scenari/${segnaposto.dataset["scenario"] as IdLivello}-miniatura`);
    miniatura.classList.add("pixel");
    segnaposto.replaceWith(miniatura);
  }

  // Locomotive, colori e scenari stanno sempre su una riga: dove all'ingrandimento dell'interfaccia non ci
  // starebbero (telefoni, finestre strette), le figure si rimpiccioliscono. Il nuovo ingrandimento è intero in
  // pixel del dispositivo (×4 su un iPhone a densità 3 è 4/3 di px CSS), così ogni pixel del disegno resta un
  // quadrato netto. Il ResizeObserver scatta alla prima disposizione e a ogni rotazione o ridimensionamento.
  const menu = container.querySelector<HTMLElement>(".menu")!;
  const scelte = container.querySelector<HTMLElement>(".menu__scelte")!;
  const titolo = container.querySelector<HTMLElement>(".titolo-logo")!;
  const avvio = container.querySelector<HTMLElement>(".menu__avvio")!;
  let larghezzaDisegno = 0;
  const adattaScelte = new ResizeObserver(() => {
    // Il menu ha lasciato il posto a un'altra pagina.
    if (!menu.isConnected) {
      adattaScelte.disconnect();
      return;
    }
    const scala = parseFloat(getComputedStyle(document.documentElement).getPropertyValue("--scala"));
    // Una volta sola, alla prima disposizione, quando --pixel è ancora la scala intera dell'interfaccia: ogni
    // misura delle righe ne è un multiplo, e la riga più larga (dal bordo del primo pannello a quello
    // dell'ultimo) divisa per --pixel dà la sua larghezza in pixel del disegno. Più tardi, con un --pixel
    // frazionario, i browser arrotondano i bordi e la divisione non tornerebbe. Le didascalie non contano
    // (styles.css).
    if (larghezzaDisegno === 0) {
      const larghezzaRiga = (riga: Element) => riga.lastElementChild!.getBoundingClientRect().right - riga.firstElementChild!.getBoundingClientRect().left;
      larghezzaDisegno = Math.max(...[...scelte.querySelectorAll(".riga")].map(larghezzaRiga)) / scala;
    }
    const stile = getComputedStyle(menu);
    let disponibile = menu.clientWidth - parseFloat(stile.paddingLeft) - parseFloat(stile.paddingRight);
    // Due colonne (orizzontale): titolo, anteprima e ▶ occupano la seconda.
    if (stile.gridTemplateColumns.split(" ").length > 1) {
      disponibile -= parseFloat(stile.columnGap) + Math.max(titolo.offsetWidth, avvio.offsetWidth);
    }
    const passi = Math.max(1, Math.floor((disponibile * devicePixelRatio) / larghezzaDisegno));
    scelte.style.setProperty("--pixel", `${Math.min(scala, passi / devicePixelRatio)}px`);
  });
  adattaScelte.observe(menu);

  const anteprima = container.querySelector<HTMLCanvasElement>("#anteprima")!;

  // Le figure delle locomotive si ridipingono col colore scelto: l'anteprima dal vivo è la stessa
  // sostituzione di palette della partita.
  const ridipingi = () => {
    for (const figura of container.querySelectorAll<HTMLCanvasElement>(".figura-locomotiva")) {
      const ctx = figura.getContext("2d")!;
      ctx.clearRect(0, 0, larghezza, altezza);
      ctx.drawImage(foglioLocomotiva(figura.dataset["locomotiva"] as IdLocomotiva, preferenze.colore), 0, 0, larghezza, altezza, 0, 0, larghezza, altezza);
    }
  };
  ridipingi();

  const ctxAnteprima = anteprima.getContext("2d")!;
  // La strada si accumula come in Locomotiva: cambiando locomotiva il giro continua da dov'era.
  let strada = 0;
  let prima: number | null = null;
  const anima = (ora: number) => {
    // Si ferma da solo quando il menu lascia il posto a un'altra pagina.
    if (!anteprima.isConnected) return;
    strada += prima === null ? 0 : (VELOCITA_ANTEPRIMA * Math.min(ora - prima, 100)) / 1000;
    prima = ora;
    const passi = Math.floor(strada / pxPerFotogramma(preferenze.locomotiva));
    const fotogramma = passi % FOTOGRAMMA_LOCOMOTIVA.numero;
    ctxAnteprima.clearRect(0, 0, larghezza, altezza);
    ctxAnteprima.drawImage(foglioLocomotiva(preferenze.locomotiva, preferenze.colore), fotogramma * larghezza, 0, larghezza, altezza, 0, 0, larghezza, altezza);
    requestAnimationFrame(anima);
  };
  requestAnimationFrame(anima);

  // La musica dello scenario scelto: cambia con la scelta e prosegue senza interruzioni nella partita, che
  // avvia la stessa. Prima del primo gesto Howler la tiene in attesa e la fa partire allo sblocco.
  SoundManagerInstance.avviaLoop("musica", MUSICA_SCENARIO[preferenze.livello]);

  for (const bottone of container.querySelectorAll<HTMLButtonElement>(".scelta")) {
    bottone.addEventListener("click", () => {
      const { riga, valore } = bottone.dataset as { riga: keyof Preferenze; valore: string };
      (preferenze as unknown as Record<string, string>)[riga] = valore;
      salvaPreferenze(preferenze);
      for (const altro of container.querySelectorAll<HTMLButtonElement>(`.scelta[data-riga="${riga}"]`)) {
        altro.setAttribute("aria-pressed", String(altro === bottone));
      }
      if (riga === "colore") ridipingi();
      if (riga === "livello") SoundManagerInstance.avviaLoop("musica", MUSICA_SCENARIO[preferenze.livello]);
    });
  }

  container.querySelector("#btn-gioca")?.addEventListener("click", () => router.navigate("/game"));

  const audio = container.querySelector<HTMLButtonElement>("#btn-audio")!;
  const mostraAudio = () => {
    audio.innerHTML = preferenze.audio ? ICONE.audioAcceso : ICONE.audioSpento;
    audio.setAttribute("aria-label", preferenze.audio ? TESTI.menu.audioAcceso : TESTI.menu.audioSpento);
    audio.setAttribute("aria-pressed", String(preferenze.audio));
  };
  mostraAudio();
  audio.addEventListener("click", () => {
    preferenze.audio = !preferenze.audio;
    salvaPreferenze(preferenze);
    SoundManagerInstance.impostaAudio(preferenze.audio);
    mostraAudio();
    if (preferenze.audio) {
      // Nello stack del gesto, prima di ogni await: Safari sblocca solo così. Il fischio conferma che si sente.
      void unlockHowler().then(() => SoundManagerInstance.play(SUONI_LOCOMOTIVA[preferenze.locomotiva].fischi[0]!));
    }
  });
}
