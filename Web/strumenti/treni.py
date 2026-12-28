"""I fogli delle locomotive: carrozzeria del generatore, ruote e bielle montate a codice sopra di lei.

Il generatore non sa ripetere lo stesso treno in più pose: di lui si usa una sola immagine, e a muoversi sono le ruote,
girate dalla loro grezza grande e poi portate ai pixel del gioco.
"""
from __future__ import annotations

import colorsys
import math

from PIL import Image, ImageDraw

from griglia import CONTORNO, Rgb, contorno, luminanza, nativa, prevalente, raggruppa, ritaglia

# WARNING: tela e numero di fotogrammi sono copiati in FOTOGRAMMA_LOCOMOTIVA di src/grafica/immagini.ts, i diametri
# delle ruote in DIAMETRO_RUOTE di locomotive.ts: di là si ricava la velocità di rotolamento, e se non tornano le ruote slittano.
TELA = (136, 92)
FOTOGRAMMI = 16

# Le stesse tinte di RAMPA_MAGENTA in src/grafica/palette.ts, dalla luce all'ombra.
RAMPA: list[Rgb] = [tuple(round(v * 255) for v in colorsys.hls_to_rgb(300 / 360, l, 1))
                    for l in (0.86, 0.74, 0.62, 0.5, 0.4, 0.31, 0.22)]

ACCIAIO_LUCE, ACCIAIO, ACCIAIO_OMBRA = (0xEE, 0xEA, 0xF2), (0xC9, 0xC3, 0xD1), (0x8A, 0x84, 0x94)
FERRO_LUCE, FERRO, FERRO_OMBRA = (0xB9, 0xB3, 0xC4), (0x7A, 0x72, 0x86), (0x47, 0x40, 0x52)

# x degli assi e del cilindro dal bordo sinistro della carrozzeria; "rialzo" sono le righe fra il suo fondo e la rotaia.
TRENI = {
    "vapore": {"corpo": "nuovo-vapore-2", "diametro": 31, "assi": (30, 66), "rialzo": 16,
               "cilindro": 95},
    "diesel": {"corpo": "nuovo-diesel-2", "diametro": 17, "assi": (27, 45, 86, 104),
               "rialzo": 10},
    "elettrica": {"corpo": "nuovo-elettrica-1", "diametro": 15, "assi": (20, 36, 78, 94),
                  "rialzo": 7},
}
PERNO, BIELLA = 8, 20  # raggio del perno di manovella e lunghezza della biella motrice


def nella_rampa(c: Rgb) -> Rgb:
    r, g, b = c
    if r > 70 and b > 70 and g < min(r, b) - 40 and abs(r - b) < 90:
        return min(RAMPA, key=lambda m: abs(luminanza(m) - luminanza(c)))
    if r > g + 50 and b > g + 50:  # troppo scuro per la rampa: resterebbe viola anche sul treno giallo
        return CONTORNO
    return c


def _quadra(im: Image.Image) -> Image.Image:
    im = ritaglia(im)
    lato = max(im.size)
    out = Image.new("RGBA", (lato, lato))
    out.alpha_composite(im, ((lato - im.width) // 2, (lato - im.height) // 2))
    return out


def ruota(grezza: Image.Image, diametro: int, angolo: float) -> Image.Image:
    lato = grezza.width
    out = Image.new("RGBA", (lato, lato))
    d = ImageDraw.Draw(out)
    margine = lato // 50
    d.ellipse((margine, margine, lato - margine, lato - margine), fill=(0x2F, 0x26, 0x3A, 255))
    out.alpha_composite(grezza.rotate(-math.degrees(angolo), Image.BICUBIC))
    return contorno(prevalente(out.resize((diametro * 8, diametro * 8), Image.BOX), diametro, diametro, 24))


def ruota_piena(diametro: int, angolo: float) -> Image.Image:
    """La ruota dei carrelli, un disco d'acciaio.

    Un segno solo per giro: razze o fori si ripetono più volte, e alla velocità del difficile, dove ogni fotogramma a
    schermo copre un quarto di giro, la ruota sembrerebbe ferma.
    """
    k = 8
    c, r = diametro * k / 2, diametro * k / 2
    out = Image.new("RGBA", (diametro * k, diametro * k))
    d = ImageDraw.Draw(out)

    def disco(x: float, y: float, raggio: float, colore: Rgb) -> None:
        d.ellipse((x - raggio, y - raggio, x + raggio, y + raggio), fill=(*colore, 255))

    disco(c, c, r, CONTORNO)
    disco(c, c, r - k, FERRO_LUCE)
    disco(c, c, r - 2.4 * k, (0x5B, 0x54, 0x66))
    disco(c + math.cos(angolo) * r * 0.42, c + math.sin(angolo) * r * 0.42, r * 0.27, ACCIAIO_LUCE)
    disco(c, c, 1.1 * k, FERRO_OMBRA)
    return contorno(prevalente(out, diametro, diametro, 8))


class Tela:
    def __init__(self) -> None:
        self.im = Image.new("RGBA", TELA)
        self._p = self.im.load()

    def pixel(self, x: float, y: float, c: Rgb) -> None:
        x, y = round(x), round(y)
        if 0 <= x < TELA[0] and 0 <= y < TELA[1]:
            self._p[x, y] = (*c, 255)

    def linea(self, x0: float, y0: float, x1: float, y1: float, c: Rgb) -> None:
        passi = int(max(abs(x1 - x0), abs(y1 - y0))) + 1
        for i in range(passi + 1):
            self.pixel(x0 + (x1 - x0) * i / passi, y0 + (y1 - y0) * i / passi, c)

    def disco(self, cx: float, cy: float, r: int, c: Rgb) -> None:
        for y in range(-r, r + 1):
            for x in range(-r, r + 1):
                if x * x + y * y <= r * r + r * 0.8:
                    self.pixel(cx + x, cy + y, c)

    def asta(self, x0: float, y0: float, x1: float, y1: float) -> None:
        for scarto, c in ((-2, CONTORNO), (2, CONTORNO), (-1, ACCIAIO_LUCE), (0, ACCIAIO), (1, ACCIAIO_OMBRA)):
            self.linea(x0, y0 + scarto, x1, y1 + scarto, c)


def _bielle(tela: Tela, assi: list[int], asse: int, cilindro: int, angolo: float) -> None:
    """Testa a croce, cilindro e bielle: il perno gira, la biella di lunghezza fissa trascina la testa a croce."""
    dx, dy = math.cos(angolo) * PERNO, math.sin(angolo) * PERNO
    croce = assi[1] + dx + math.sqrt(BIELLA ** 2 - dy ** 2)
    tela.asta(croce, asse, cilindro, asse)
    for y in range(asse - 7, asse + 7):
        for x in range(cilindro, cilindro + 17):
            riga, bordo_y, bordo_x = y - asse + 7, y in (asse - 7, asse + 6), x in (cilindro, cilindro + 16)
            if bordo_x and bordo_y:
                continue
            tela.pixel(x, y, CONTORNO if bordo_x or bordo_y else FERRO_LUCE if riga in (2, 3)
                       else FERRO_OMBRA if riga > 9 or x in (cilindro + 3, cilindro + 13) else FERRO)
    tela.asta(assi[1] + dx, asse + dy, croce, asse)
    tela.asta(assi[0] + dx, asse + dy, assi[1] + dx, asse + dy)
    for x in assi:
        tela.disco(x + dx, asse + dy, 2, CONTORNO)
        tela.disco(x + dx, asse + dy, 1, ACCIAIO_LUCE)


def _telaio(tela: Tela, x0: int, x1: int, asse: int) -> None:
    """Il telaio del carrello, dietro le ruote."""
    for y in range(asse - 4, asse + 3):
        for x in range(x0, x1 + 1):
            tela.pixel(x, y, CONTORNO if y in (asse - 4, asse + 2) or x in (x0, x1) else ACCIAIO_OMBRA if y == asse - 3
                       else (0x5B, 0x54, 0x66))


def foglio(tipo: str, grezza) -> Image.Image:
    """`grezza(nome)` apre un'immagine del generatore."""
    t = TRENI[tipo]
    # La nativa finisce su un pixel intero: niente riduzione, o finestrini e rivetti si impastano.
    corpo = contorno(raggruppa(nativa(grezza(t["corpo"])), 20, nella_rampa))
    ox = (TELA[0] - corpo.width) // 2
    diametro, vapore = t["diametro"], "cilindro" in t
    raggio = diametro // 2
    asse = TELA[1] - raggio - 1
    assi = [ox + x for x in t["assi"]]
    disegno = _quadra(grezza("ruota-1"))
    out = Image.new("RGBA", (TELA[0] * FOTOGRAMMI, TELA[1]))
    for f in range(FOTOGRAMMI):
        # Senso orario: il treno va verso destra e le ruote rotolano in avanti.
        angolo = f * 2 * math.pi / FOTOGRAMMI
        tela = Tela()
        dove = (ox, TELA[1] - t["rialzo"] - corpo.height)
        giro = ruota(disegno, diametro, angolo) if vapore else ruota_piena(diametro, angolo)
        if vapore:
            tela.im.alpha_composite(corpo, dove)
        else:
            for a, b in zip(assi[::2], assi[1::2]):
                _telaio(tela, a - raggio - 4, b + raggio + 4, asse)
        for x in assi:
            tela.im.alpha_composite(giro, (x - raggio, asse - raggio))
        if vapore:
            _bielle(tela, assi, asse, ox + t["cilindro"], angolo)
        else:
            tela.im.alpha_composite(corpo, dove)  # le gonne coprono la cima delle ruote
        out.alpha_composite(tela.im, (f * TELA[0], 0))
    return out
