import { canvasDa, CADUTE_SCONFITTA, CADUTE_VITTORIA } from "../grafica/immagini.ts";
import { COLORI } from "../preferenze.ts";
import Numbers from "../services/Numbers.ts";
import { TESTI } from "../testi.ts";
import { ICONE } from "../ui/icone.ts";
import { apriMenu, SORDA_DOPO_LA_PARTITA } from "../ui/tastiMenu.ts";
import router from "./router.ts";

type Esito = "vittoria" | "sconfitta";

/** Quanti oggetti cadono insieme su un telefono in orizzontale: la vittoria è una festa fitta, la sconfitta una
 * manciata di pezzi del treno. Su schermi più larghi crescono, fino a 2,2 volte (il doppio a 1440 px): con lo
 * stesso numero, su desktop la pioggia sembrava rada. */
const QUANTE: Record<Esito, number> = { vittoria: 36, sconfitta: 8 };
const LARGHEZZA_TELEFONO = 844;
/** Coriandoli nei colori della carrozzeria, tranne il nero, che sul paesaggio scurito non si vedrebbe, e il grigio,
 * che non fa festa. */
const COLORI_CORIANDOLI = Object.entries(COLORI)
  .filter(([nome]) => nome !== "nero" && nome !== "grigio")
  .map(([, colore]) => colore);

const aCaso = <T,>(elenco: readonly T[]): T => elenco[Math.floor(Math.random() * elenco.length)]!;

/** Dove può cadere una figura grande: tratti [da, a] della colonna del suo bordo sinistro, in px. */
type Tratti = [number, number][];

/** La colonna alla frazione `u` (0-1) della lunghezza totale dei tratti: con `u` a caso, ogni tratto è scelto
 * in proporzione alla sua lunghezza. La stessa `u` ridà la colonna corrispondente quando i tratti cambiano. */
const colonnaNei = (tratti: Tratti, u: number): number => {
  let resto = u * tratti.reduce((somma, [da, a]) => somma + (a - da), 0);
  for (const [da, a] of tratti) {
    if (resto <= a - da) return da + resto;
    resto -= a - da;
  }
  return tratti[0]![0];
};

// Una cosa che cade: un'immagine pixel art (stella filante, pezzo di treno) o un coriandolo, che è solo un
// rettangolino di 4×3 pixel. Scende in verticale e intanto gira a scatti di 90°, così i pixel restano dritti;
// le stelle filanti invece sventolano, specchiate a scatti: girate di lato sembrerebbero una «W».
// Le immagini cadono solo nei tratti ai lati di titolo e bottoni: grandi e tonde come una ruota, accanto ai
// tasti sembrerebbero altri tasti. I coriandoli, piccoli, cadono ovunque. La colonna delle immagini la mette
// disponi(), che la ricalcola quando lo schermo ruota.
const caduta = (esito: Esito): HTMLElement => {
  const contenitore = document.createElement("div");
  contenitore.className = "caduta";
  const durata = Numbers.randomBetween(3, 6);
  contenitore.style.animationDuration = `${durata}s`;
  // Ritardo negativo: all'apertura la pioggia è già a metà, non parte tutta insieme dal bordo in alto.
  contenitore.style.animationDelay = `${-Math.random() * durata}s`;

  let figura: HTMLElement;
  if (esito === "vittoria" && Math.random() < 0.8) {
    figura = document.createElement("span");
    figura.className = "coriandolo";
    figura.style.setProperty("--colore", aCaso(COLORI_CORIANDOLI));
    contenitore.style.left = `calc(${Math.random()} * (100% - 4 * var(--pixel)))`;
  } else if (esito === "vittoria") {
    figura = canvasDa(`esito/${aCaso(CADUTE_VITTORIA)}`);
    figura.classList.add("pixel", "filante");
    contenitore.dataset["u"] = String(Math.random());
  } else {
    figura = canvasDa(`esito/${aCaso(CADUTE_SCONFITTA)}`);
    figura.classList.add("pixel");
    contenitore.dataset["u"] = String(Math.random());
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
      <nav class="azioni" data-fila>
        <button id="btn-ancora" class="tasto-grande" aria-label="${rigioca}">${ICONE.ancora}</button>
        <button id="btn-menu" data-indietro class="tasto-medio" aria-label="${testi.menu}">${ICONE.casa}</button>
      </nav>
    </main>
  `;

  const pagina = container.querySelector<HTMLElement>(".esito")!;
  const pioggia = container.querySelector(".esito__pioggia")!;
  const fattore = Numbers.clamp(1 + (innerWidth - LARGHEZZA_TELEFONO) / 600, 1, 2.2);
  const quante = Math.round(QUANTE[esito] * fattore);
  for (let i = 0; i < quante; i++) pioggia.appendChild(caduta(esito));

  // Le immagini cadono ai lati della colonna di titolo e bottoni, con un margine, e partono tutte dentro lo
  // schermo. Le colonne si rifanno a ogni cambio di misura (dopo la partita l'orientamento si sblocca e si
  // può ruotare), il numero di pezzi resta quello dell'apertura. Si osserva anche la pioggia: nascosta da
  // «riduci animazioni» misura zero, e quando ricompare le colonne vanno rifatte con la figura vera.
  const titolo = container.querySelector(".titolo")!;
  const azioni = container.querySelector(".azioni")!;
  const disponi = new ResizeObserver(() => {
    // La pagina ha lasciato il posto a un'altra.
    if (!pagina.isConnected) {
      disponi.disconnect();
      return;
    }
    const immagini = [...pioggia.querySelectorAll<HTMLElement>(".caduta[data-u]")];
    if (immagini.length === 0) return;
    // La misura della figura com'è disegnata (offsetWidth ignora il giro), non ricopiata dal CSS.
    const figura = immagini[0]!.querySelector("canvas")!.offsetWidth;
    const t = titolo.getBoundingClientRect();
    const a = azioni.getBoundingClientRect();
    const larghezza = pagina.clientWidth;
    const sinistra = Math.min(t.left, a.left) - figura / 4 - figura;
    const destra = Math.max(t.right, a.right) + figura / 4;
    const tratti = ([[0, sinistra], [destra, larghezza - figura]] as Tratti).filter(([da, fine]) => fine > da);
    // Su uno schermo troppo stretto per i lati, meglio una pioggia su tutto che nessuna.
    const aiLati: Tratti = tratti.length > 0 ? tratti : [[0, Math.max(0, larghezza - figura)]];
    for (const c of immagini) c.style.left = `${colonnaNei(aiLati, Number(c.dataset["u"]))}px`;
  });
  disponi.observe(pagina);
  disponi.observe(pioggia);

  container.querySelector("#btn-ancora")?.addEventListener("click", () => router.navigate("/game"));
  container.querySelector("#btn-menu")?.addEventListener("click", () => router.navigate("/"));
  apriMenu(pagina, container.querySelector<HTMLElement>("#btn-ancora"), SORDA_DOPO_LA_PARTITA);
}
