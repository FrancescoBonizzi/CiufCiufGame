"""Gli scenari: cielo, strati, e le figure che li animano. Un file per strato in public/assets/images/scenari/<livello>/.

Dove sta ogni strato e quanto scorre lo dice src/config/scenari.ts; qui si decide solo che aspetto ha.
"""
from __future__ import annotations

import numpy as np
from PIL import Image, ImageDraw

from griglia import Rgb, adegua, nativa, prevalente, raffina, raggruppa, ritaglia, velo
from strati import MAGENTA, VERDE, base, cuci, in_fila, riduci

SCHERMO = (960, 540)

# Foschia: più uno strato è lontano, più va verso il colore dell'aria della sua ora.
MATTINA, TRAMONTO, SERA = (196, 214, 236), (232, 160, 160), (40, 80, 130)

# strato: (grezze in fila, fondo delle giunte, larghezza nel gioco, colori, colore dell'aria, quanta).
# La striscia è più lunga dello schermo di almeno la sua figura più grande, o la stessa casa comparirebbe due volte.
# Fanno eccezione banchine e binario, che ripetuti lo sono anche nella realtà.
# Binario e fiori stanno davanti ma non sono da guardare: spenti verso l'ombra, o attirano più del treno.
BINARIO = (104, 106, 112)
STRATI = {
    "facile": {
        "colline": (["facile-colline-2"], MAGENTA, 1056, 64, (206, 216, 240), 0.2),
        "fattoria": (["fattoria-1", "fattoria-2b"], MAGENTA, 1536, 110, MATTINA, 0.2),
        "alberi": (["alberi-1", "alberi-2"], MAGENTA, 1152, 40, (176, 206, 214), 0.24),
        "prato": (["prato-3", "prato-4"], MAGENTA, 1152, 40, (150, 190, 170), 0.12),
        "binario": (["binario-1"], MAGENTA, 480, 96, BINARIO, 0.38),
    },
    "medio": {
        "colline": (["medio-colline-2"], VERDE, 1056, 40, (240, 160, 170), 0.18),
        # Si vede solo nei vuoti fra le case: che si ripeta sotto la larghezza dello schermo non si nota.
        "alberi": (["medio-alberi-1"], MAGENTA, 768, 48, (226, 150, 170), 0.3),
        "case": (["medio-case-2", "medio-case-due-1"], VERDE, 1536, 90, (236, 176, 176), 0.28),
        "banchina": (["medio-banchina-1"], VERDE, 430, 48, (226, 180, 190), 0.16),
        "binario": (["binario-1"], MAGENTA, 480, 96, (112, 88, 112), 0.42),
    },
    "difficile": {
        "porto": (["difficile-porto-1", "difficile-porto-2"], MAGENTA, 1536, 90, SERA, 0.2),
        "banchina": (["difficile-banchina-1"], MAGENTA, 480, 40, (40, 60, 110), 0.18),
        "binario": (["binario-1"], MAGENTA, 480, 96, (38, 46, 84), 0.45),
    },
}
# Ai bordi la grezza ha mezzi lampioni, che cuciti darebbero un lampione doppio.
TAGLI = {"medio-banchina-1": (30, 1395)}
PRIMO_PIANO = {"facile": (["primopiano-3", "primopiano-4"], BINARIO, 0.38), "medio": (["medio-primopiano-1"], (112, 88, 112), 0.42),
               "difficile": (["difficile-primopiano-1"], (38, 46, 84), 0.42)}


ROTAIA = 9  # righe sopra i chiodi delle traversine


def _binario(im: Image.Image) -> Image.Image:
    """Dalla cima della rotaia in giù, più in basso del bordo dello schermo: nello scossone si vedrebbe il vuoto."""
    altezza = 90
    # Senza l'ultima riga: è il contorno, e specchiata farebbe una striscia scura in mezzo alla ghiaia.
    im = im.crop((0, 0, im.width, im.height - 1))
    out = Image.new("RGBA", (im.width, altezza))
    out.alpha_composite(im)
    # La testa della rotaia è una riga dritta: il generatore la disegna storta di un pixel qua e là, e scorrendo trema.
    a = np.array(out)
    for y in range(ROTAIA):
        tinte, quante = np.unique(a[y], axis=0, return_counts=True)
        a[y] = tinte[quante.argmax()]
    a[0, :, 3] = 255
    out = Image.fromarray(a)
    manca = altezza - im.height
    if manca > 0:
        out.alpha_composite(im.crop((0, im.height - manca, im.width, im.height)).transpose(Image.FLIP_TOP_BOTTOM), (0, im.height))
    return out


def strati(livello: str, grezza) -> dict[str, Image.Image]:
    fatti = {}
    for nome, (file, fondo, larghezza, colori, aria, quota) in STRATI[livello].items():
        pezzi = [base(grezza(f), TAGLI.get(f)) for f in file]
        giunte = [grezza(f"k-{a}+{b}") for a, b in zip(file, file[1:] + file[:1])]
        im = velo(riduci(cuci(pezzi, giunte, fondo), larghezza, colori), aria, quota)
        fatti[nome] = _binario(im) if nome == "binario" else im
    file, aria, quota = PRIMO_PIANO[livello]
    ciuffi = in_fila([base(grezza(f)) for f in file], 90)
    fatti["primopiano"] = velo(riduci(ciuffi, round(ciuffi.width * 0.28), 32), aria, quota)
    return fatti


def cielo(livello: str, grezza) -> Image.Image:
    """Fermo e largo quanto lo schermo: non serve ripetibile."""
    nome, alto = {"facile": ("cielo-2", 60), "medio": ("medio-cielo-1", 40), "difficile": ("difficile-cielo-1", 186)}[livello]
    im = prevalente(grezza(nome), 960, 640, 64)
    out = Image.new("RGBA", SCHERMO)
    out.alpha_composite(im.crop((0, alto, 960, 640)))
    if livello == "difficile":
        # L'orizzonte sale perché davanti ci sta un porto visto dall'alto; sotto si ripete il mare più scuro.
        manca = SCHERMO[1] - (640 - alto)
        out.alpha_composite(im.crop((0, 640 - manca, 960, 640)), (0, SCHERMO[1] - manca))
        # Il taglio passa in mezzo a una nuvola: al suo posto il cielo che ha accanto, sulle stesse righe.
        out.paste(out.crop((400, 0, 700, 32)), (50, 0))
    return out


def _in_riga(im: Image.Image, colonne: int, lato: tuple[int, int], quali: range | None = None) -> list[Image.Image]:
    righe = im.height // lato[1]
    tutti = [im.crop((c * lato[0], r * lato[1], (c + 1) * lato[0], (r + 1) * lato[1])) for r in range(righe) for c in range(colonne)]
    return [tutti[i] for i in quali] if quali else tutti


def _foglio(quadri: list[Image.Image], stringi: bool = True) -> Image.Image:
    """In fila, tagliati tutti sullo stesso riquadro: la figura non salta fra un fotogramma e l'altro."""
    if stringi:
        riquadri = [q.getbbox() for q in quadri]
        r = (min(b[0] for b in riquadri), min(b[1] for b in riquadri), max(b[2] for b in riquadri), max(b[3] for b in riquadri))
        quadri = [q.crop(r) for q in quadri]
    l, a = quadri[0].size
    out = Image.new("RGBA", (l * len(quadri), a))
    for i, q in enumerate(quadri):
        out.alpha_composite(q, (i * l, 0))
    return out


def _a_mano(righe: list[str], tinte: dict[str, Rgb]) -> Image.Image:
    im = Image.new("RGBA", (len(righe[0]), len(righe)))
    for y, riga in enumerate(righe):
        for x, c in enumerate(riga):
            if c in tinte:
                im.putpixel((x, y), (*tinte[c], 255))
    return im


# --- Campagna ---------------------------------------------------------------------------------------------------

MULINO_TELA, MULINO_CENTRO, MULINO_RAGGIO = 112, (52, 37), 42


def mulino(fattoria: Image.Image, animazione: Image.Image, dove: tuple[int, int]) -> tuple[Image.Image, Image.Image]:
    """Le pale su un foglio a parte e la fattoria senza le sue: l'animazione ridisegna anche il colle, che tremerebbe."""
    quadri = _in_riga(animazione, 4, (MULINO_TELA, MULINO_TELA), range(3, 12))  # il giro che si richiude
    yy, xx = np.mgrid[0:MULINO_TELA, 0:MULINO_TELA]
    pale = ((xx - MULINO_CENTRO[0]) ** 2 + (yy - MULINO_CENTRO[1]) ** 2 <= MULINO_RAGGIO ** 2) & (yy < 84)
    out = []
    for q in quadri:
        a = np.array(q)
        a[~pale] = 0
        out.append(velo(Image.fromarray(a), MATTINA, 0.2))
    a = np.array(fattoria)
    x, y = dove
    da = max(0, -y)
    a[y + da:y + MULINO_TELA, x:x + MULINO_TELA][pale[da:]] = 0
    # La punta di una pala sporge dal cerchio e resterebbe appesa in cielo: lassù non c'è altro.
    a[:y + 30, x:x + MULINO_TELA] = 0
    return Image.fromarray(a), _foglio(out, stringi=False)


def farfalle() -> Image.Image:
    """La farfalla arancione animata, poi azzurra e bianca: ali fuori, ali dentro, corpo."""
    quadri = _in_riga(_animazione("farfalla-19565a"), 4, (32, 32))
    tinte = [((0xC2, 0x5A, 0x10), (0xFF, 0xC8, 0x3A), (0x3A, 0x22, 0x1A)), ((0x10, 0x5A, 0xC2), (0x3A, 0xC8, 0xFF), (0x1A, 0x22, 0x3A)),
             ((0xE9, 0xE9, 0xE9), (0xFF, 0xFF, 0xFF), (0x3A, 0x22, 0x1A))]
    fatti = []
    for nuove in tinte:
        for q in quadri:
            a = np.array(q)
            pieni = a[..., 3] > 0
            distanze = [np.abs(a[..., :3].astype(int) - v).sum(-1) for v in tinte[0]]
            quale = np.argmin(distanze, axis=0)
            for i, colore in enumerate(nuove):
                a[pieni & (quale == i), :3] = colore
            fatti.append(Image.fromarray(a))
    return _foglio(fatti)


def rondini() -> Image.Image:
    tinte = {"a": (0x3B, 0x48, 0x6E), "b": (0x2C, 0x35, 0x55)}
    return _foglio([_a_mano(q, tinte) for q in (
        ["a.........a", ".aa.....aa.", "...aa.aa...", "....bbb....", ".....b....."],
        ["...........", "aaa.....aaa", "...aabaa...", "....bbb....", ".....b....."],
        ["...........", "....bbb....", "..aabbbaa..", ".aa..b..aa.", "a.........a"])], stringi=False)


# --- Cittadina --------------------------------------------------------------------------------------------------

def finestre(case: Image.Image) -> tuple[Image.Image, list[tuple[int, int, int, int]]]:
    """I vetri scuri delle case, accesi, e il riquadro di ogni finestra: in partita si accendono una alla volta."""
    a = np.array(case).astype(int)
    r, g, b = a[..., 0], a[..., 1], a[..., 2]
    luce = 0.3 * r + 0.59 * g + 0.11 * b
    vetro = (a[..., 3] > 0) & (b > r) & (b > g + 8) & (luce < 118)
    # I vetri di una finestra li separa il telaio, largo due o tre pixel: allargati si toccano, due finestre no.
    unito = vetro.copy()
    for _ in range(3):
        q = np.pad(unito, 1)
        unito = q[1:-1, 1:-1] | q[:-2, 1:-1] | q[2:, 1:-1] | q[1:-1, :-2] | q[1:-1, 2:]
    visti, riquadri = np.zeros_like(unito), []
    for y, x in zip(*np.where(unito)):
        if visti[y, x]:
            continue
        pila, punti = [(y, x)], []
        visti[y, x] = True
        while pila:
            v, u = pila.pop()
            if vetro[v, u]:
                punti.append((v, u))
            for dv, du in ((1, 0), (-1, 0), (0, 1), (0, -1)):
                p, s = v + dv, u + du
                if 0 <= p < unito.shape[0] and 0 <= s < unito.shape[1] and unito[p, s] and not visti[p, s]:
                    visti[p, s] = True
                    pila.append((p, s))
        if len(punti) < 60:
            continue
        ys, xs = [p[0] for p in punti], [p[1] for p in punti]
        l, h = max(xs) - min(xs) + 1, max(ys) - min(ys) + 1
        if l < 10 or h < 10 or len(punti) < l * h * 0.35:  # un tetto o un'ombra, non una finestra
            continue
        riquadri.append((int(min(xs)), int(min(ys)), int(l), int(h)))
    out = np.zeros((*vetro.shape, 4), np.uint8)
    for x, y, l, h in riquadri:
        for v in range(y, y + h):
            for u in range(x, x + l):
                if vetro[v, u]:
                    t = (v - y) / h  # più chiara in basso, dove sta la lampada
                    out[v, u] = (255, round(196 + 36 * t), round(92 + 50 * t), 255)
    return Image.fromarray(out), riquadri


def falena() -> Image.Image:
    tinte = {"a": (0xFF, 0xF1, 0xC4), "b": (0xE8, 0xC4, 0x8A)}
    return _foglio([_a_mano(["a.a", "aba"], tinte), _a_mano(["...", "aba"], tinte)], stringi=False)


# --- Porto ------------------------------------------------------------------------------------------------------

def container_appeso() -> Image.Image:
    """Il container che la gru sposta, visto di fianco, col telaio che lo aggancia."""
    l, a = 46, 26
    im = Image.new("RGBA", (l, a))
    d = ImageDraw.Draw(im)
    d.rectangle((4, 0, l - 5, 2), fill=(0xD8, 0x9A, 0x3A, 255))
    d.rectangle((4, 2, l - 5, 2), fill=(0x9A, 0x62, 0x2A, 255))
    for x in (5, l - 7):
        d.rectangle((x, 3, x + 1, 5), fill=(0x4A, 0x50, 0x6A, 255))
    d.rectangle((0, 5, l - 1, a - 1), fill=(0x2F, 0x86, 0x8A, 255))
    for x in range(3, l - 3, 4):
        d.rectangle((x, 8, x + 1, a - 4), fill=(0x25, 0x6C, 0x74, 255))
        d.rectangle((x + 2, 8, x + 2, a - 4), fill=(0x48, 0xA2, 0xA2, 255))
    d.rectangle((0, 5, l - 1, 6), fill=(0x5A, 0xB4, 0xB0, 255))
    d.rectangle((0, a - 2, l - 1, a - 1), fill=(0x1D, 0x4F, 0x5C, 255))
    for x in (0, l - 2):
        d.rectangle((x, 5, x + 1, a - 1), fill=(0x1D, 0x4F, 0x5C, 255))
    return im


def fascio() -> Image.Image:
    """Il fascio del faro da quasi di faccia a tutto di lato, verso destra: l'altra metà del giro è lo specchio.

    La luce si spegne con continuità: a gradini, contro il cielo chiaro, si vedevano i bordi verticali.
    """
    lungo, alto, passi = 280, 44, 7
    yy, xx = np.mgrid[-alto:alto, 0:lungo]
    quadri = []
    for f in range(passi):
        fin_qui = ((f + 0.5) / passi) ** 0.8 * lungo
        apertura = 2 + xx * (0.13 + 0.12 * (1 - f / passi))
        dentro = (xx > 2) & (xx < fin_qui) & (np.abs(yy + 0.5) <= apertura)
        resta = (1 - np.hypot(xx, yy) / fin_qui).clip(0, 1) ** 1.6
        cuore = np.abs(yy + 0.5) <= apertura * 0.45
        im = np.zeros((alto * 2, lungo, 4), np.uint8)
        im[..., :3] = (255, 240, 190)
        im[..., 3] = np.where(dentro, resta * np.where(cuore, 170, 95), 0)
        im[im[..., 3] == 0] = 0
        quadri.append(Image.fromarray(im))
    return _foglio(quadri, stringi=False)


def nave(grezza) -> Image.Image:
    return velo(raggruppa(raffina(nativa(grezza("nave-1"))), 14), SERA, 0.18)


def barche(grezza) -> dict[str, Image.Image]:
    veliero = raggruppa(nativa(grezza("veliero-1")), 14)
    # L'albero vero arriverebbe sopra i tetti: si accorcia lui (le sue righe sono tutte uguali), lo scafo resta.
    return {"barca": velo(raggruppa(nativa(grezza("barca-1")), 14), SERA, 0.12),
            "veliero": velo(adegua(veliero, veliero.width, 88, False), SERA, 0.12)}


def gru(grezza) -> Image.Image:
    return velo(raggruppa(nativa(grezza("gru-2")), 14), SERA, 0.3)


def profilo_lontano(grezza, nome: str, larghezza: float, aria: Rgb, quota: float, taglio: int = 0) -> Image.Image:
    im = grezza(nome)
    im = im.crop((taglio, 0, im.width, im.height))
    im = ritaglia(im, 0.02)
    return velo(prevalente(im, round(im.width * larghezza), round(im.height * larghezza), 56), aria, quota)


# --- Tutto un livello ---------------------------------------------------------------------------------------------

def _animazione(nome: str) -> Image.Image:
    from pathlib import Path
    return Image.open(Path(__file__).parent / ".grezze" / "animazioni" / f"{nome}.png").convert("RGBA")


def figure_vive(livello: str, fatti: dict[str, Image.Image], grezza) -> dict[str, Image.Image]:
    """Le figure che si muovono; cambia `fatti` dove una di loro va tolta dallo strato."""
    if livello == "facile":
        fatti["fattoria"], pale = mulino(fatti["fattoria"], _animazione("mulino-4decd2"), (626, -2))
        mucca = [velo(q, (176, 206, 214), 0.14) for q in _in_riga(_animazione("mucca-1-04eb09"), 4, (96, 64))]
        return {"mulino": pale, "mucca": _foglio(mucca), "farfalle": farfalle(), "rondini": rondini(),
                "mongolfiera": velo(raggruppa(nativa(grezza("mongolfiera-1")), 10), (196, 214, 240), 0.25)}
    if livello == "medio":
        gatto = _in_riga(_animazione("gatto-0bb056"), 4, (48, 64))
        piccione = _in_riga(_animazione("piccione-89ce11"), 4, (48, 48))
        volo = _in_riga(_animazione("piccione-volo-b4ad0c"), 4, (64, 64))
        return {"finestre": finestre(fatti["case"])[0], "falena": falena(), "gatto": _foglio(gatto),
                "piccione": _foglio(piccione), "piccione-volo": _foglio(volo)}
    return {"costa": profilo_lontano(grezza, "costa-intera", 0.34, (60, 120, 160), 0.35),
            "isola": profilo_lontano(grezza, "difficile-costa-1", 0.34, (60, 120, 160), 0.2, taglio=1090),
            "fascio": fascio(), "nave": nave(grezza), **barche(grezza), "gru": gru(grezza), "container": container_appeso(),
            "gabbiano": _foglio(_in_riga(_animazione("gabbiano-1e9e89"), 4, (48, 48))),
            "gabbiano-volo": _foglio(_in_riga(_animazione("gabbiano-volo-ea4a26"), 4, (64, 64)))}
