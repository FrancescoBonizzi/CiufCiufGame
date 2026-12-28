"""Dalle immagini del generatore (.grezze/fine/, non committate) ai PNG del gioco (public/assets/images/).

    python strumenti/pulisci-immagini.py            tutto
    python strumenti/pulisci-immagini.py <nome> …   solo quelli: vapore, legna, scenario-facile, …
    python strumenti/pulisci-immagini.py anteprima  tutti i PNG prodotti in .grezze/anteprima.png

Serve `pip install pillow numpy`. Un pixel del PNG è mezzo px di gioco (GRANA in src/config.ts).
"""
from __future__ import annotations

import json
import sys
from pathlib import Path

from PIL import Image

import scenari
import treni
from griglia import adegua, contorno, nativa, prevalente, raggruppa, ritaglia, tinta

QUI = Path(__file__).parent
GREZZE = QUI / ".grezze"
IMMAGINI = QUI.parent / "public" / "assets" / "images"
LIVELLI = ("facile", "medio", "difficile")


def grezza(nome: str) -> Image.Image:
    return Image.open(GREZZE / "fine" / f"{nome}.png").convert("RGBA")


def salva(im: Image.Image, percorso: str) -> None:
    file = IMMAGINI / percorso
    file.parent.mkdir(parents=True, exist_ok=True)
    im.save(file, optimize=True)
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


PULITORI = {
    **{f"scenario-{l}": (lambda l=l: scenario(l)) for l in LIVELLI},
    **{t: (lambda t=t: salva(treni.foglio(t, grezza), f"locomotive/{t}.png")) for t in treni.TRENI},
    **{t: (lambda t=t: ostacolo(t)) for t in OSTACOLI},
    "barili": barili, "container": container,
    **{e: (lambda e=e: effetto(e)) for e in EFFETTI},
    **{f"pezzo-{p}": (lambda p=p: pezzo(p)) for p in PEZZI},
    **{f"stazione-{l}": (lambda l=l: stazione(l)) for l in LIVELLI},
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
