"""Bottoni, icone e cornici: disegnati a codice alla misura esatta, così ogni pixel ha la grana del resto.

Le icone piccole del generatore, ridotte, diventano macchie; e un bottone tondo ridotto ha il bordo storto. Un pixel qui
è mezza unità di --pixel (src/ui/styles.css).
"""
from __future__ import annotations

import math

import numpy as np
from PIL import Image, ImageDraw

from griglia import CONTORNO, Rgb

BIANCO, GRIGIO = (0xFF, 0xFF, 0xFF), (0xCD, 0xC9, 0xD8)

# faccia, luce in alto, spessore in basso, spessore in ombra
BOTTONI: dict[str, tuple[Rgb, Rgb, Rgb, Rgb]] = {
    "giallo": ((0xF2, 0xC2, 0x30), (0xFF, 0xE5, 0x86), (0xC9, 0x86, 0x1E), (0x96, 0x5A, 0x18)),
    "crema": ((0xF4, 0xF1, 0xEA), (0xFF, 0xFF, 0xFF), (0xC4, 0xBB, 0xB8), (0x96, 0x8B, 0x94)),
    "prugna": ((0x5F, 0x4C, 0x7E), (0x8A, 0x74, 0xAE), (0x40, 0x31, 0x58), (0x33, 0x27, 0x46)),
}
# tasto: (bottone, lato, icona, lato dell'icona)
TASTI = {
    "gioca": ("giallo", 64, "gioca", 32), "ancora": ("giallo", 64, "ancora", 34), "casa": ("crema", 48, "casa", 28),
    "pausa": ("prugna", 32, "pausa", 14), "audio": ("prugna", 48, "audio", 28), "muto": ("prugna", 48, "muto", 28),
}


def _disco(lato: int, cx: float, cy: float, r: float) -> np.ndarray:
    yy, xx = np.mgrid[0:lato, 0:lato] + 0.5
    return (xx - cx) ** 2 + (yy - cy) ** 2 <= r * r


def bottone(colore: str, lato: int) -> Image.Image:
    faccia, luce, bordo, ombra = BOTTONI[colore]
    spessore = max(3, lato // 10)
    contorno = 2
    r = (lato - spessore) / 2
    a = np.zeros((lato, lato, 4), np.uint8)
    cx = lato / 2

    def tingi(m: np.ndarray, c: Rgb) -> None:
        a[m] = (*c, 255)

    sagoma = np.zeros((lato, lato), bool)
    for y in range(spessore + 1):
        sagoma |= _disco(lato, cx, r + y, r)
    tingi(sagoma, CONTORNO)
    dentro = np.zeros_like(sagoma)
    for y in range(spessore + 1):
        dentro |= _disco(lato, cx, r + y, r - contorno)
    tingi(dentro, bordo)
    yy = np.mgrid[0:lato, 0:lato][0]
    tingi(dentro & (yy > r + r * 0.55 + spessore), ombra)
    piano = _disco(lato, cx, r, r - contorno)
    tingi(piano, luce)
    # La faccia un poco più giù della luce: ne resta una falce in alto a sinistra.
    grana = max(1, lato // 32)
    tingi(piano & _disco(lato, cx + grana, r + grana * 1.5, r - contorno - 0.2), faccia)
    return Image.fromarray(a)


def _con_contorno(pieno: np.ndarray, ombra: np.ndarray | None = None) -> Image.Image:
    a = np.zeros((*pieno.shape, 4), np.uint8)
    q = np.pad(pieno, 1)
    attorno = np.zeros_like(pieno)
    for dy in (-1, 0, 1):
        for dx in (-1, 0, 1):
            attorno |= q[1 + dy:q.shape[0] - 1 + dy, 1 + dx:q.shape[1] - 1 + dx]
    a[attorno] = (*CONTORNO, 255)
    a[pieno] = (*BIANCO, 255)
    if ombra is not None:
        a[pieno & ombra] = (*GRIGIO, 255)
    return Image.fromarray(a)


def icona(nome: str, lato: int) -> Image.Image:
    im = Image.new("L", (lato, lato))
    d = ImageDraw.Draw(im)
    m = lato - 1
    c = lato // 2
    if nome == "gioca":
        x0, x1 = round(lato * 0.2), round(lato * 0.88)
        mezza = round(lato * 0.4)
        for x in range(x0, x1 + 1):
            h = round(mezza * (1 - (x - x0) / (x1 - x0)))
            if x - x0 < 2:  # angoli smussati, come il tasto
                h = mezza - 2 + (x - x0)
            d.line((x, c - h, x, c + h), fill=255)
    elif nome == "pausa":
        w = round(lato * 0.28)
        for x in (1, lato - 1 - w):
            d.rectangle((x, 1, x + w - 1, m - 1), fill=255)
    elif nome == "casa":
        for i in range(lato // 2):
            d.line((c - i, 2 + i, c - 1 + i, 2 + i), fill=255)
        d.rectangle((4, lato // 2 + 1, lato - 5, m - 2), fill=255)
        d.rectangle((lato - 9, 3, lato - 7, 9), fill=255)
        w = round(lato * 0.1)
        d.rectangle((c - w, lato - 11, c + w - 1, m - 2), fill=0)
    elif nome == "ancora":
        r, s = lato * 0.36, lato * 0.15
        a = np.array(im)
        yy, xx = np.mgrid[0:lato, 0:lato] + 0.5
        angoli = np.degrees(np.arctan2(yy - c, xx - c)) % 360
        dist = np.hypot(xx - c, yy - c)
        a[(np.abs(dist - r) <= s / 2 + 0.3) & ~((angoli > 285) & (angoli < 345))] = 255
        im = Image.fromarray(a)
        d = ImageDraw.Draw(im)
        t = math.radians(290)  # la punta della freccia, in senso orario
        px, py, g = c + r * math.cos(t), c + r * math.sin(t), round(lato * 0.21)
        for i in range(g + 1):
            d.line((round(px) + i, round(py) - g + i, round(px) + i, round(py) + g - i), fill=255)
    elif nome in ("audio", "muto"):
        d.rectangle((2, c - 4, 6, c + 3), fill=255)
        for i in range(7):
            d.line((7 + i, c - 4 - i, 7 + i, c + 3 + i), fill=255)
        if nome == "muto":
            for k in range(-4, 5):
                for g in (0, 1):
                    d.point((20 + k + g, c + k), fill=255)
                    d.point((20 + k + g, c - k), fill=255)
        else:
            a = np.array(im)
            yy, xx = np.mgrid[0:lato, 0:lato] + 0.5
            dist, ang = np.hypot(xx - 13, yy - c), np.degrees(np.arctan2(yy - c, xx - 13))
            for r in (5.5, 10.5):
                a[(np.abs(dist - r) <= 1.1) & (np.abs(ang) < 52)] = 255
            im = Image.fromarray(a)
    pieno = np.array(im) > 0
    # Un filo d'ombra sul bordo basso di ogni forma.
    sotto = ~np.pad(pieno, ((0, 2), (0, 0)))[2:]
    return _con_contorno(pieno, sotto)


def tasto(nome: str) -> Image.Image:
    colore, lato, quale, misura = TASTI[nome]
    out = bottone(colore, lato)
    segno = icona(quale, misura)
    spessore = max(3, lato // 10)
    # Il triangolo ha il peso a sinistra: centrato sul riquadro sembrerebbe spostato.
    x = (lato - misura) // 2 + (lato // 32 if nome == "gioca" else 0)
    out.alpha_composite(segno, (x, (lato - spessore - misura) // 2))
    return out


def ruota() -> Image.Image:
    """Un telefono in piedi con la freccia che lo gira."""
    lato = 48
    pieno = Image.new("L", (lato, lato))
    d = ImageDraw.Draw(pieno)
    d.rounded_rectangle((16, 9, 31, 38), 3, fill=255)
    for inizio, fine in ((200, 250), (20, 70)):
        d.arc((3, 3, 44, 44), inizio, fine, fill=255, width=3)
    d.polygon([(18, 1), (18, 9), (24, 5)], fill=255)
    d.polygon([(29, 46), (29, 38), (23, 42)], fill=255)
    out = _con_contorno(np.array(pieno) > 0)
    d = ImageDraw.Draw(out)
    d.rectangle((18, 13, 29, 33), fill=(0x8F, 0xD0, 0xF5, 255))
    d.rectangle((18, 13, 29, 16), fill=(0xC8, 0xEC, 0xFF, 255))
    d.rectangle((22, 36, 25, 36), fill=(*GRIGIO, 255))
    return out


# faccia, riga di luce in alto, riga d'ombra in basso
CORNICI = {"cornice": ((0x3D, 0x31, 0x50), (0x74, 0x62, 0x92), (0x4E, 0x40, 0x66)),
           "cornice-scelta": ((0x4D, 0x3D, 0x66), (0xFF, 0xDC, 0x6A), (0xE0, 0xA4, 0x24))}


def cornice(nome: str) -> Image.Image:
    """24×24 per il border-image di styles.css: 8 pixel di bordo per lato, e il centro che si ripete."""
    fondo, luce, ombra = CORNICI[nome]
    lato, r = 24, 5
    yy, xx = np.mgrid[0:lato, 0:lato]

    def tondo(margine: int, raggio: int) -> np.ndarray:
        dx = np.maximum(np.maximum(margine + raggio - 1 - xx, xx - (lato - margine - raggio)), 0)
        dy = np.maximum(np.maximum(margine + raggio - 1 - yy, yy - (lato - margine - raggio)), 0)
        return (dx * dx + dy * dy <= raggio * raggio - raggio * 0.4) & (np.minimum(xx, lato - 1 - xx) >= margine) & (
            np.minimum(yy, lato - 1 - yy) >= margine)

    a = np.zeros((lato, lato, 4), np.uint8)
    a[tondo(0, r)] = (*CONTORNO, 255)
    filo = 3 if nome == "cornice-scelta" else 2
    a[tondo(2, r - 1)] = (*luce, 255)
    a[tondo(2, r - 1) & (yy >= lato - 8)] = (*ombra, 255)
    a[tondo(2 + filo, r - 2)] = (*fondo, 255)
    return Image.fromarray(a)
