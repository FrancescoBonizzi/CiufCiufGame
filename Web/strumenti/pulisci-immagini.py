"""Dalle immagini del generatore (.grezze/fine/, non committate) ai PNG del gioco (public/assets/images/).

    python strumenti/pulisci-immagini.py            tutto
    python strumenti/pulisci-immagini.py <nome> …   solo quelli: vapore, legna, scenario-facile, …
    python strumenti/pulisci-immagini.py anteprima  tutti i PNG prodotti in .grezze/anteprima.png

Serve `pip install pillow numpy`. Un pixel del PNG è mezzo px di gioco (GRANA in src/config.ts).
"""
from __future__ import annotations

import colorsys
import json
import sys
from pathlib import Path

import numpy as np
from PIL import Image

import interfaccia
import scenari
import treni
from griglia import CONTORNO, adegua, contorno, luminanza, nativa, prevalente, raffina, raggruppa, ritaglia, tinta

QUI = Path(__file__).parent
GREZZE = QUI / ".grezze"
IMMAGINI = QUI.parent / "public" / "assets" / "images"
LIVELLI = ("facile", "medio", "difficile")


def grezza(nome: str) -> Image.Image:
    return Image.open(GREZZE / "fine" / f"{nome}.png").convert("RGBA")


def scrivi(im: Image.Image, file: Path) -> None:
    """PNG con tavolozza: gli stessi pixel in circa un terzo dei byte. Oltre 256 colori resta com'è."""
    a = np.array(im.convert("RGBA"))
    a[a[..., 3] == 0] = 0
    colori, indici = np.unique(a.reshape(-1, 4), axis=0, return_inverse=True)
    file.parent.mkdir(parents=True, exist_ok=True)
    if len(colori) > 256:
        im.save(file, optimize=True)
        return
    con_tavolozza = Image.fromarray(indici.reshape(a.shape[:2]).astype(np.uint8), "P")
    con_tavolozza.putpalette(colori[:, :3].astype(np.uint8).tobytes())
    con_tavolozza.save(file, optimize=True, transparency=bytes(colori[:, 3].astype(np.uint8)))


def salva(im: Image.Image, percorso: str) -> None:
    scrivi(im, IMMAGINI / percorso)
    print(f"{percorso}: {im.width}×{im.height}")


def _figura(nome: str, colori: float = 14) -> Image.Image:
    return raggruppa(nativa(grezza(nome)), colori)


# --- Ostacoli -------------------------------------------------------------------------------------------------

# Grezza, misura e se le proporzioni si possono allargare. WARNING: le misure sono quelle di OSTACOLI in
# src/config/ostacoli.ts, per GRANA: il gioco ne ricava le hitbox e non parte se non tornano.
OSTACOLI = {
    "legna": ("o-legna-1", 72, 56, False), "fieno": ("o-fieno-2", 64, 64, True),
    "staccionata": ("m-staccionata-1", 80, 48, True), "cassa": ("o-cassa-1", 56, 56, True),
    "carrello": ("m-carrello-1", 80, 56, True), "sbarra": ("o-sbarra-2", 88, 48, True),
    "segnale": ("o-segnale-1", 40, 64, False), "pallet": ("m-pallet-2", 72, 32, True),
    "trave": ("o-trave-1", 192, 24, True),
}


def ostacolo(tipo: str) -> None:
    nome, l, a, allarga = OSTACOLI[tipo]
    salva(contorno(adegua(_figura(nome), l, a, allarga)), f"ostacoli/{tipo}-0.png")


def barili() -> None:
    uno = contorno(adegua(_figura("m-barile-1"), 36, 52))
    salva(uno, "ostacoli/barili-0.png")
    due = Image.new("RGBA", (72, 52))
    for x in (0, 36):
        due.alpha_composite(uno, (x, 0))
    salva(due, "ostacoli/barili-1.png")


def container() -> None:
    # Un container solo, ridipinto: generati uno per colore uscivano con porte e proporzioni diverse, e in pila si vede.
    verde = contorno(adegua(_figura("m-container-verde-2"), 40, 40))
    e_verde = lambda h, l, s: s > 0.35 and 0.2 < h < 0.45
    rosso, blu = tinta(verde, e_verde, 0.99, 0.78, 0.02), tinta(verde, e_verde, 0.6, 0.75, 0.03)
    giallo = tinta(verde, e_verde, 0.125, 0.92, 0.05)
    salva(rosso, "ostacoli/container-0.png")
    pila = Image.new("RGBA", (40, 80))
    pila.alpha_composite(giallo, (0, 0))
    pila.alpha_composite(verde, (0, 40))
    salva(pila, "ostacoli/container-1.png")
    piramide = Image.new("RGBA", (80, 80))
    piramide.alpha_composite(rosso, (0, 40))
    piramide.alpha_composite(blu, (40, 40))
    piramide.alpha_composite(giallo, (20, 0))
    salva(piramide, "ostacoli/container-2.png")


# --- Effetti e pezzi dell'urto ----------------------------------------------------------------------------------

# Una nuvola che si allarga cambia disegno, non scala: ingrandita di una frazione perderebbe la griglia.
EFFETTI = {"fumo": (14, 20, 28, 34), "scarico": (10, 14, 20, 24)}


def effetto(nome: str) -> None:
    misure = EFFETTI[nome]
    im, lato = ritaglia(grezza(nome)), max(misure) + 2
    foglio = Image.new("RGBA", (lato * len(misure), lato))
    for i, d in enumerate(misure):
        nuvola = prevalente(im, d, round(d * im.height / im.width), 8)
        foglio.alpha_composite(nuvola, (i * lato + (lato - nuvola.width) // 2, (lato - nuvola.height) // 2))
    salva(foglio, f"effetti/{nome}.png")


PEZZI = ("legna", "paglia", "asse", "stella", "polvere")


def pezzo(nome: str) -> None:
    # Disegnati con pochi pixel molto grandi. La polvere è un effetto: il contorno scuro la farebbe sembrare un sasso.
    im = nativa(grezza(f"pezzo-{nome}"), passo_massimo=70)
    if max(im.size) > 18:
        scala = 18 / max(im.size)
        im = prevalente(im, round(im.width * scala), round(im.height * scala), 8)
    out = Image.new("RGBA", (18, 18))
    out.alpha_composite(im, ((18 - im.width) // 2, (18 - im.height) // 2))
    salva(out if nome == "polvere" else contorno(out), f"pezzi/{nome}.png")


# --- Arrivo -------------------------------------------------------------------------------------------------------

STAZIONI = {"facile": "stazione-grande-1", "medio": "stazione-medio", "difficile": "stazione-difficile"}


def stazione(livello: str) -> None:
    # Le tre luci sono tre ridisegni della stessa grezza: si riportano alla stessa misura, o fra un livello e l'altro
    # la stazione cambierebbe di statura.
    im = nativa(grezza(STAZIONI["facile"]))
    questa = nativa(grezza(STAZIONI[livello]))
    salva(contorno(raggruppa(adegua(questa, *im.size), 12)), f"stazione/{livello}.png")


# --- Scenari ------------------------------------------------------------------------------------------------------

def scenario(livello: str) -> None:
    fatti = scenari.strati(livello, grezza)
    vive = scenari.figure_vive(livello, fatti, grezza)
    fatti["cielo"] = scenari.cielo(livello, grezza)
    for nome, im in fatti.items():
        salva(im, f"scenari/{livello}/{nome}.png")
    for nome, im in vive.items():
        salva(im, f"vita/{nome}.png")
    if livello == "medio":
        riquadri = [list(r) for r in scenari.finestre(fatti["case"])[1]]
        (QUI.parent / "src" / "grafica" / "finestre.json").write_text(json.dumps(riquadri) + "\n")


# --- Interfaccia --------------------------------------------------------------------------------------------------

def titolo() -> None:
    """La scritta esce larga la metà e coi due nomi attaccati: si raffina e si scosta il secondo."""
    im = raffina(raggruppa(nativa(grezza("titolo-fine-1")), 18))
    a = np.array(im)
    scuro = np.array([[luminanza(c) < 70 for c in riga] for riga in a[..., :3]])
    lettere = (a[..., 3] > 0) & ~scuro
    spazio, meta = 12, a.shape[1] // 2
    seconda = np.zeros_like(lettere)
    da_vedere = lettere.copy()
    while da_vedere.any():
        pila, forma = [tuple(np.argwhere(da_vedere)[0])], []
        da_vedere[pila[0]] = False
        while pila:
            y, x = pila.pop()
            forma.append((y, x))
            for v in ((y - 1, x), (y + 1, x), (y, x - 1), (y, x + 1)):
                if 0 <= v[0] < a.shape[0] and 0 <= v[1] < a.shape[1] and da_vedere[v]:
                    da_vedere[v] = False
                    pila.append(v)
        if np.mean([x for _, x in forma]) > meta:
            seconda[tuple(np.array(forma).T)] = True
    out = np.zeros((a.shape[0] + 4, a.shape[1] + spazio, 4), np.uint8)
    out[:a.shape[0], :a.shape[1]][lettere & ~seconda] = a[lettere & ~seconda]
    out[:a.shape[0], spazio:][seconda] = a[seconda]
    # Il contorno si rifà attorno alle lettere scostate, più spesso sotto: dà corpo alla scritta.
    pieni = out[..., 3] > 0
    attorno = np.zeros_like(pieni)
    for dy in range(-2, 5):
        for dx in range(-2, 3):
            if abs(dx) + max(0, abs(dy) - (2 if dy > 0 else 0)) <= 3:
                attorno |= np.roll(pieni, (dy, dx), (0, 1))
    out[attorno & ~pieni] = (*CONTORNO, 255)
    salva(Image.fromarray(out), "titolo.png")


# Fine partita: chi è uscito grosso il doppio si raffina. Il numero è il passo massimo della griglia nella grezza.
CADUTE_LATO = 72
FILANTI = ("rossa", "gialla", "azzurra")
ROTTAMI = {n: 23 for n in ("ruota", "bullone", "fumaiolo", "campanella", "portellone", "manometro", "pistone", "biella")} | {
    n: 60 for n in ("ruota-motrice", "respingente", "gancio", "fischio")}


def caduta(nome: str, passo: int, doppia: bool) -> None:
    im = raggruppa(nativa(grezza(nome), passo), 14)
    if doppia:
        im = raffina(im)
    if max(im.size) > CADUTE_LATO:  # il pistone: si accorcia lo stelo, che è tutto uguale
        im = adegua(im, min(im.width, CADUTE_LATO), min(im.height, CADUTE_LATO))
    out = Image.new("RGBA", (CADUTE_LATO, CADUTE_LATO))
    out.alpha_composite(im, ((CADUTE_LATO - im.width) // 2, (CADUTE_LATO - im.height) // 2))
    salva(out, f"esito/{nome}.png")


def menu_sfondo() -> None:
    im = prevalente(grezza("menu-sfondo-2"), 960, 640, 64)
    salva(im.crop((0, 56, 960, 596)), "menu-sfondo.png")


def _disegno(percorso: str) -> Image.Image:
    return Image.open(IMMAGINI / f"{percorso}.png").convert("RGBA")


def miniatura(livello: str) -> None:
    """Un ritaglio vero dello scenario, alla sua grana: il gioco intero, ridotto a una figurina, non si leggerebbe."""
    tela = _disegno(f"scenari/{livello}/cielo")
    if livello == "facile":
        colle = _disegno("scenari/facile/fattoria")
        tela.alpha_composite(_disegno("scenari/facile/colline").crop((0, 0, 960, 270)), (0, 190))
        tela.alpha_composite(colle.crop((0, 0, 960, 270)), (0, 176))
        tela.alpha_composite(_disegno("vita/mulino").crop((0, 0, 112, 112)), (626, 174))
        x, y = 612, 180
    elif livello == "medio":
        tela.alpha_composite(_disegno("scenari/medio/case").crop((0, 0, 960, 338)), (0, 92))
        x, y = 534, 184
    else:
        tela.alpha_composite(_disegno("vita/costa"), (60, 200))
        tela.alpha_composite(_disegno("vita/isola"), (620, 252))
        x, y = 600, 250
    salva(tela.crop((x, y, x + 136, y + 76)), f"scenari/{livello}/miniatura.png")


def favicon() -> None:
    """La locomotiva a vapore rossa: la scheda del browser la riconosce, e index.html la mostra mentre carica."""
    loco = np.array(_disegno("locomotive/vapore").crop((0, 0, *treni.TELA)))
    # Come rampaDa in src/grafica/palette.ts: tinta del rosso, luminosità della rampa.
    h, _, s = colorsys.rgb_to_hls(0xE8 / 255, 0x3B / 255, 0x3B / 255)
    for magenta in treni.RAMPA:
        l = colorsys.rgb_to_hls(*(v / 255 for v in magenta))[1]
        rosso = [round(c * 255) for c in colorsys.hls_to_rgb(h, l, s)]
        loco[(loco[..., 3] > 0) & (loco[..., :3] == magenta).all(-1), :3] = rosso
    lato = treni.TELA[0]
    out = Image.new("RGBA", (lato, lato))
    out.alpha_composite(Image.fromarray(loco), (0, (lato - treni.TELA[1]) // 2))
    scrivi(out, QUI.parent / "public" / "favicon.png")
    print(f"favicon.png: {lato}×{lato}")


def treno(tipo: str) -> None:
    salva(treni.foglio(tipo, grezza), f"locomotive/{tipo}.png")
    pezzi, dati = treni.smontato(tipo, grezza)
    salva(pezzi, f"locomotive/{tipo}-pezzi.png")
    # Un file solo per i tre treni: chi se ne rigenera uno lascia gli altri.
    file = QUI.parent / "src" / "grafica" / "smontaggio.json"
    tutti = json.loads(file.read_text()) if file.exists() else {}
    tutti[tipo] = dati
    file.write_text(json.dumps({t: tutti[t] for t in treni.TRENI if t in tutti}) + "\n")


PULITORI = {
    **{f"scenario-{l}": (lambda l=l: scenario(l)) for l in LIVELLI},
    **{t: (lambda t=t: treno(t)) for t in treni.TRENI},
    **{t: (lambda t=t: ostacolo(t)) for t in OSTACOLI},
    "barili": barili, "container": container,
    **{e: (lambda e=e: effetto(e)) for e in EFFETTI},
    **{f"pezzo-{p}": (lambda p=p: pezzo(p)) for p in PEZZI},
    **{f"stazione-{l}": (lambda l=l: stazione(l)) for l in LIVELLI},
    **{f"tasto-{t}": (lambda t=t: salva(interfaccia.tasto(t), f"tasti/{t}.png")) for t in interfaccia.TASTI},
    "icona-ruota": lambda: salva(interfaccia.ruota(), "icone/ruota.png"),
    **{c: (lambda c=c: salva(interfaccia.cornice(c), f"interfaccia/{c}.png")) for c in interfaccia.CORNICI},
    "titolo": titolo, "menu-sfondo": menu_sfondo,
    **{f"festa-filante-{c}": (lambda c=c: caduta(f"festa-filante-{c}", 60, True)) for c in FILANTI},
    **{f"rottame-{n}": (lambda n=n, p=p: caduta(f"rottame-{n}", p, n == "gancio")) for n, p in ROTTAMI.items()},
    # Dopo gli scenari, dai cui disegni si ritagliano.
    **{f"miniatura-{l}": (lambda l=l: miniatura(l)) for l in LIVELLI},
    "favicon": favicon,
}


def anteprima() -> None:
    """Tutti i PNG prodotti, ingranditi due volte su sfondo chiaro."""
    z, margine, larghezza = 2, 8, 2200
    posti, x, y, h = [], 0, 0, 0
    for f in sorted(IMMAGINI.rglob("*.png")):
        im = Image.open(f).convert("RGBA")
        l, a = im.width * z, im.height * z
        if x and x + l > larghezza:
            x, y, h = 0, y + h + margine, 0
        posti.append((im, x, y))
        x, h = x + l + margine, max(h, a)
    out = Image.new("RGBA", (max(larghezza, *(p[1] + p[0].width * z for p in posti)), y + h), (205, 232, 250, 255))
    for im, x, y in posti:
        out.alpha_composite(im.resize((im.width * z, im.height * z), Image.NEAREST), (x, y))
    out.save(GREZZE / "anteprima.png")


if __name__ == "__main__":
    richiesti = sys.argv[1:] or list(PULITORI)
    if richiesti == ["anteprima"]:
        anteprima()
        sys.exit()
    for nome in richiesti:
        PULITORI[nome]()
