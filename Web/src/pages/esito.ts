import { canvasDa, CADUTE_SCONFITTA, CADUTE_VITTORIA } from "../grafica/immagini.ts";
import { COLORI } from "../preferenze.ts";
import Numbers from "../services/Numbers.ts";
import { TESTI } from "../testi.ts";
import { ICONE } from "../ui/icone.ts";
import router from "./router.ts";

type Esito = "vittoria" | "sconfitta";

/** Quanti oggetti cadono insieme su un telefono in orizzontale: la vittoria è una festa fitta, la sconfitta una
 * manciata di pezzi del treno. Su schermi più larghi crescono, fino a 2,2 volte (il doppio a 1440 px): con lo
 * stesso numero, su desktop la pioggia sembrava rada. */
const QUANTE: Record<Esito, number> = { vittoria: 36, sconfitta: 16 };
const LARGHEZZA_TELEFONO = 844;
/** Coriandoli nei colori della carrozzeria, tranne il nero, che sul paesaggio scurito non si vedrebbe. */
const COLORI_CORIANDOLI = Object.entries(COLORI)
  .filter(([nome]) => nome !== "nero")
  .map(([, colore]) => colore);

const aCaso = <T,>(elenco: readonly T[]): T => elenco[Math.floor(Math.random() * elenco.length)]!;

// Una cosa che cade: un'immagine pixel art (stella filante, pezzo di treno) o un coriandolo, che è solo un
// rettangolino di 4×3 pixel. Scende in verticale e intanto gira a scatti di 90°, così i pixel restano dritti;
// le stelle filanti invece sventolano, specchiate a scatti: girate di lato sembrerebbero una «W».
const caduta = (esito: Esito): HTMLElement => {
  const contenitore = document.createElement("div");
  contenitore.className = "caduta";
  const durata = Numbers.randomBetween(3, 6);
  // La figura parte tutta dentro lo schermo: la colonna è quella del suo bordo sinistro.
  contenitore.style.left = `calc(${Math.random()} * (100% - 16 * var(--pixel)))`;
  contenitore.style.animationDuration = `${durata}s`;
  // Ritardo negativo: all'apertura la pioggia è già a metà, non parte tutta insieme dal bordo in alto.
  contenitore.style.animationDelay = `${-Math.random() * durata}s`;

  let figura: HTMLElement;
  if (esito === "vittoria" && Math.random() < 0.7) {
    figura = document.createElement("span");
    figura.className = "coriandolo";
    figura.style.setProperty("--colore", aCaso(COLORI_CORIANDOLI));
  } else if (esito === "vittoria") {
    figura = canvasDa(`esito/${aCaso(CADUTE_VITTORIA)}`);
    figura.classList.add("pixel", "filante");
  } else {
    figura = canvasDa(`esito/${aCaso(CADUTE_SCONFITTA)}`);
    figura.classList.add("pixel");
  }
  figura.style.animationDuration = `${Numbers.randomBetween(0.6, 1.6)}s`;
  if (Numbers.headOrTail()) figura.style.animationDirection = "reverse";
  contenitore.appendChild(figura);
  return contenitore;
};

// Fine partita: si capisce dall'esito prima che dalla scritta. Alla vittoria piovono coriandoli e stelle
// filanti, alla sconfitta i pezzi del treno. Il paesaggio si scurisce dietro titolo e bottoni come nel menu.
// Nessun punteggio: il traguardo è arrivare.
export function renderEsitoPage(container: HTMLElement, esito: Esito): void {
  const testi = esito === "vittoria" ? TESTI.vittoria : TESTI.gameOver;
  const rigioca = esito === "vittoria" ? TESTI.vittoria.ancora : TESTI.gameOver.riprova;

  container.innerHTML = `
    <main class="page esito esito--${esito}">
      <div class="esito__pioggia" aria-hidden="true"></div>
      <h1 class="titolo">${testi.titolo}</h1>
      <nav class="azioni">
        <button id="btn-ancora" class="tasto-grande" aria-label="${rigioca}">${ICONE.ancora}</button>
        <button id="btn-menu" class="tasto-medio" aria-label="${testi.menu}">${ICONE.casa}</button>
      </nav>
    </main>
  `;

  const pioggia = container.querySelector(".esito__pioggia")!;
  const fattore = Numbers.clamp(1 + (innerWidth - LARGHEZZA_TELEFONO) / 600, 1, 2.2);
  const quante = Math.round(QUANTE[esito] * fattore);
  for (let i = 0; i < quante; i++) pioggia.appendChild(caduta(esito));

  container.querySelector("#btn-ancora")?.addEventListener("click", () => router.navigate("/game"));
  container.querySelector("#btn-menu")?.addEventListener("click", () => router.navigate("/"));
}
