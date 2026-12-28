"""I fogli delle locomotive: carrozzeria del generatore, ruote e bielle montate a codice sopra di lei.

Il generatore non sa ripetere lo stesso treno in più pose: di lui si usa una sola immagine, e a muoversi sono le ruote,
girate dalla loro grezza grande e poi portate ai pixel del gioco.
"""
from __future__ import annotations

import colorsys
import math

import numpy as np
from PIL import Image, ImageDraw

from griglia import CONTORNO, Rgb, contorno, luminanza, nativa, prevalente, raffina, raggruppa, ritaglia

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
# Come si smonta la carrozzeria allo schianto: riquadri sulla tela (x0, y0, x1, y1, estremi esclusi), lungo le giunture
# del disegno. Un pixel va al primo pezzo che lo contiene.
SMONTAGGIO: dict[str, dict[str, list[tuple[int, int, int, int]]]] = {
    "vapore": {
        "pianale": [(0, 69, 105, 92)],
        "tetto": [(0, 0, 54, 29)],
        "campana": [(65, 19, 76, 20), (62, 20, 79, 30), (61, 30, 79, 32), (62, 32, 79, 35), (65, 35, 76, 36)],
        "arco": [(54, 0, 85, 37)],
        "fumaiolo": [(85, 0, 116, 33)],
        "faro": [(113, 40, 126, 58)],
        "cacciapietre": [(105, 59, 136, 92)],
        "cabina": [(0, 29, 44, 92), (44, 29, 48, 37)],
        "caldaia": [(44, 29, 82, 92)],
        "muso": [(82, 29, 136, 92)],
    },
    "diesel": {
        "respingente-sinistro": [(0, 70, 8, 80)],
        "respingente-destro": [(128, 70, 136, 80)],
        "tromba": [(74, 0, 87, 45)],
        "cappa": [(50, 0, 73, 45)],
        "tetto": [(40, 0, 94, 51)],
        "grata": [(53, 51, 81, 92)],
        "muso-sinistro": [(0, 0, 28, 92)],
        "porta-sinistra": [(28, 0, 41, 92)],
        "porta-destra": [(93, 0, 106, 92)],
        "muso-destro": [(106, 0, 136, 92)],
        "fianco-sinistro": [(41, 0, 53, 92)],
        "fianco-destro": [(81, 0, 93, 92)],
    },
    "elettrica": {
        "pantografo": [(20, 0, 49, 50), (25, 50, 45, 53)],
        "tetto": [(21, 0, 91, 60)],
        "muso": [(91, 0, 136, 92)],
        "coda": [(0, 0, 21, 92)],
        "carrozza-1": [(21, 0, 46, 92)],
        "carrozza-2": [(46, 0, 70, 92)],
        "carrozza-3": [(70, 0, 91, 92)],
    },
}
# Un giro di un pezzo in 16 pose: se ne disegnano 4, le altre sono queste girate di un quarto, che resta in griglia.
POSE, DISEGNATE = 16, 4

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


def _cilindro(tela: Tela, cilindro: int, asse: int) -> None:
    for y in range(asse - 7, asse + 7):
        for x in range(cilindro, cilindro + 17):
            riga, bordo_y, bordo_x = y - asse + 7, y in (asse - 7, asse + 6), x in (cilindro, cilindro + 16)
            if bordo_x and bordo_y:
                continue
            tela.pixel(x, y, CONTORNO if bordo_x or bordo_y else FERRO_LUCE if riga in (2, 3)
                       else FERRO_OMBRA if riga > 9 or x in (cilindro + 3, cilindro + 13) else FERRO)


def _bielle(tela: Tela, assi: list[int], asse: int, cilindro: int, angolo: float) -> None:
    """Testa a croce, cilindro e bielle: il perno gira, la biella di lunghezza fissa trascina la testa a croce."""
    dx, dy = math.cos(angolo) * PERNO, math.sin(angolo) * PERNO
    croce = assi[1] + dx + math.sqrt(BIELLA ** 2 - dy ** 2)
    tela.asta(croce, asse, cilindro, asse)
    _cilindro(tela, cilindro, asse)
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


def _carrozzeria(tipo: str, grezza) -> Image.Image:
    # La nativa finisce su un pixel intero: niente riduzione, o finestrini e rivetti si impastano.
    return contorno(raggruppa(nativa(grezza(TRENI[tipo]["corpo"])), 20, nella_rampa))


def foglio(tipo: str, grezza) -> Image.Image:
    """`grezza(nome)` apre un'immagine del generatore."""
    t = TRENI[tipo]
    corpo = _carrozzeria(tipo, grezza)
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


def _girato(im: Image.Image, posa: int) -> Image.Image:
    """Il pezzo girato in senso orario di `posa` sedicesimi: ingrandito coi gradini ridisegnati, girato e riletto un
    pixel ogni otto. Girato alla sua misura, righe e contorno si spezzerebbero."""
    if posa == 0:
        return im
    grande = raffina(raffina(raffina(im))).rotate(-posa * 360 / POSE, Image.NEAREST)
    return contorno(Image.fromarray(np.array(grande)[4::8, 4::8]))


def smontato(tipo: str, grezza) -> tuple[Image.Image, dict]:
    """I pezzi in cui il treno si rompe, uno per riga e una posa per colonna, e per ognuno: il centro sulla tela, e per
    ogni posa quanto scende sotto il centro, che è dove tocca il binario."""
    t = TRENI[tipo]
    corpo = _carrozzeria(tipo, grezza)
    ox, vapore = (TELA[0] - corpo.width) // 2, "cilindro" in t
    intero = Tela()
    intero.im.alpha_composite(corpo, (ox, TELA[1] - t["rialzo"] - corpo.height))
    resta = np.array(intero.im)
    diametro = t["diametro"]
    raggio = diametro // 2
    asse = TELA[1] - raggio - 1

    pezzi: list[tuple[str, tuple[int, int], list[Image.Image]]] = []

    def aggiungi(nome: str, im: Image.Image) -> None:
        x0, y0, x1, y1 = im.getbbox()
        lato = math.ceil(math.hypot(x1 - x0, y1 - y0) / 2) * 2 + 2
        quadro = Image.new("RGBA", (lato, lato))
        dx, dy = (lato - x1 + x0) // 2, (lato - y1 + y0) // 2
        quadro.alpha_composite(im.crop((x0, y0, x1, y1)), (dx, dy))
        pezzi.append((nome, (x0 - dx + lato // 2, y0 - dy + lato // 2), [_girato(quadro, p) for p in range(DISEGNATE)]))

    for nome, riquadri in SMONTAGGIO[tipo].items():
        pezzo = np.zeros_like(resta)
        for x0, y0, x1, y1 in riquadri:
            pezzo[y0:y1, x0:x1] = resta[y0:y1, x0:x1]
            resta[y0:y1, x0:x1] = 0
        aggiungi(nome, contorno(Image.fromarray(pezzo)))
    assert not resta[..., 3].any(), f"{tipo}: pixel fuori da ogni pezzo"

    if vapore:
        for nome, disegna in (("biella", lambda b: b.asta(38, asse, 100, asse)),
                              ("cilindro", lambda b: _cilindro(b, ox + t["cilindro"], asse))):
            tela = Tela()
            disegna(tela)
            aggiungi(nome, contorno(tela.im))
    disegno = _quadra(grezza("ruota-1"))
    for i, x in enumerate(t["assi"]):
        angoli = [p * 2 * math.pi / POSE for p in range(DISEGNATE)]
        giri = [ruota(disegno, diametro, a) if vapore else ruota_piena(diametro, a) for a in angoli]
        lato = diametro + 1
        pose = [Image.new("RGBA", (lato, lato)) for _ in giri]
        for quadro, giro in zip(pose, giri):
            quadro.alpha_composite(giro, (0, 0))
        pezzi.append((f"ruota-{i + 1}", (ox + x - raggio + lato // 2, asse - raggio + lato // 2), pose))

    lato = max(pose[0].width for _, _, pose in pezzi)
    out = Image.new("RGBA", (lato * DISEGNATE, lato * len(pezzi)))
    dati = []
    for riga, (nome, (cx, cy), pose) in enumerate(pezzi):
        fondo = []
        for p in range(POSE):
            giri = pose[p % DISEGNATE].rotate(-90 * (p // DISEGNATE))
            fondo.append(giri.getbbox()[3] - giri.height // 2)
        for p, im in enumerate(pose):
            out.alpha_composite(im, (p * lato + (lato - im.width) // 2, riga * lato + (lato - im.height) // 2))
        dati.append({"nome": nome, "x": cx, "y": cy, "fondo": fondo})
    return out, {"lato": lato, "pezzi": dati}
