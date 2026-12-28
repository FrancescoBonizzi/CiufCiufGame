// I tasti di menu, pausa e fine partita. Una pagina è un elemento con data-menu, fatta di file (data-fila): ← → si
// muovono nella fila, ↑ ↓ passano all'altra, Invio e Spazio premono la voce, Esc torna indietro (data-indietro).
// La voce è quella col fuoco, così a premerla ci pensa il browser.

/** Chi arriva dalla partita sta ancora battendo lo spazio per saltare: non deve farne ripartire subito un'altra. */
export const SORDA_DOPO_LA_PARTITA = 800;

const voci = (fila: Element): HTMLButtonElement[] => [...fila.querySelectorAll<HTMLButtonElement>("button")];
const giro = (indice: number, passo: number, quanti: number): number => (indice + passo + quanti) % quanti;

/** Nelle file di scelte si entra dalla voce già scelta, nelle altre dalla prima. */
const ingresso = (fila: Element): HTMLButtonElement | undefined =>
  fila.querySelector<HTMLButtonElement>('.scelta[aria-pressed="true"]') ?? voci(fila)[0];

const muovi = (pagina: HTMLElement, tasto: string): void => {
  // La pausa è una fila sola: la pagina stessa.
  const file = pagina.matches("[data-fila]") ? [pagina] : [...pagina.querySelectorAll<HTMLElement>("[data-fila]")];
  const qui = document.activeElement;
  const fila = file.find((f) => f.contains(qui));
  if (!fila) {
    ingresso(file[file.length - 1]!)?.focus();
    return;
  }
  const passo = tasto === "ArrowRight" || tasto === "ArrowDown" ? 1 : -1;
  const verticale = tasto === "ArrowUp" || tasto === "ArrowDown";
  // Con una fila sola anche ↑ e ↓ la percorrono: due bottoni affiancati non lasciano altro da fare.
  if (verticale && file.length > 1) {
    ingresso(file[giro(file.indexOf(fila), passo, file.length)]!)?.focus();
    return;
  }
  const elenco = voci(fila);
  const nuova = elenco[giro(elenco.indexOf(qui as HTMLButtonElement), passo, elenco.length)]!;
  nuova.focus();
  // Una figura si sceglie passandoci sopra: due evidenze diverse, dove sono e cosa ho scelto, confonderebbero.
  if (nuova.matches(".scelta")) nuova.click();
};

/** Su una pagina appena disegnata, o mostrata: da qui i tasti sono suoi, a partire da `voce`. */
export const apriMenu = (pagina: HTMLElement, voce: HTMLElement | null, sordaMs = 0): void => {
  pagina.dataset["menu"] = "";
  pagina.dataset["prontaAlle"] = String(performance.now() + sordaMs);
  voce?.focus();
};

export const chiudiMenu = (pagina: HTMLElement): void => {
  delete pagina.dataset["menu"];
  // Col fuoco rimasto su un bottone, anche fuori dalla pagina (col Tab si arriva a quello di pausa), lo spazio
  // premerebbe lui invece di far saltare.
  (document.activeElement as HTMLElement | null)?.blur();
};

/** Una volta sola, all'avvio: i tasti valgono per la pagina aperta in quel momento. */
export const ascoltaTasti = (): void => {
  // Il segno su dove si è (data-tasti, in styles.css) serve a chi usa la tastiera: su un telefono non compare mai.
  const radice = document.documentElement;
  radice.toggleAttribute("data-tasti", matchMedia("(hover: hover) and (pointer: fine)").matches);
  document.addEventListener("pointerdown", () => radice.removeAttribute("data-tasti"));
  // Un clic a vuoto toglierebbe il fuoco, e Invio non farebbe più niente.
  document.addEventListener("mousedown", (e) => {
    const bersaglio = e.target as Element;
    if (bersaglio.closest("[data-menu]") && !bersaglio.closest("a, button")) e.preventDefault();
  });

  let premutoSu: HTMLElement | null = null;
  document.addEventListener("keydown", (e) => {
    const pagina = document.querySelector<HTMLElement>("[data-menu]");
    if (!e.repeat) premutoSu = pagina;
    if (!pagina || e.metaKey || e.ctrlKey || e.altKey) return;
    radice.setAttribute("data-tasti", "");
    const preme = e.key === "Enter" || e.key === " ";
    // Anche un tasto tenuto premuto da un'altra pagina non è una risposta a questa.
    if ((preme && performance.now() < Number(pagina.dataset["prontaAlle"])) || (e.repeat && (preme || premutoSu !== pagina))) {
      e.preventDefault();
      return;
    }
    if (e.key.startsWith("Arrow")) muovi(pagina, e.key);
    else if (e.key === "Escape" && !e.repeat) {
      const indietro = pagina.querySelector<HTMLElement>("[data-indietro]");
      if (!indietro) return;
      indietro.click();
    } else if (e.key === "Enter" && document.activeElement?.matches('.scelta[aria-pressed="true"]')) {
      // La figura è già scelta: Invio porta avanti, al bottone che fa partire.
      pagina.querySelector<HTMLElement>("[data-avanti]")?.focus();
    } else return;
    e.preventDefault();
  });
};
