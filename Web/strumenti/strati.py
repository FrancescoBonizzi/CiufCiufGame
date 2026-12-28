"""Gli strati dello sfondo: strisce ripetibili in orizzontale, cucite dalle immagini del generatore.

Il generatore non sa fare un'immagine ripetibile. La giunta gliela si fa ridisegnare: metà destra di A accanto a metà
sinistra di B su un fondo di un colore piatto (genera-immagini.py, `giunta`), e di ciò che torna si tiene solo il quinto
centrale. Chiesto trasparente invece che piatto, il modello dipinge un alone attorno ai fili d'erba.
"""
from __future__ import annotations

import numpy as np
from PIL import Image

from griglia import prevalente, raggruppa

MAGENTA, VERDE = "magenta", "verde"
ALTEZZA = 1024
META = 768  # dove cade la giunta nell'immagine ridisegnata, larga 1536
QUINTO = 170  # colonne tenute per parte


def base(im: Image.Image, taglio: tuple[int, int] | None = None) -> Image.Image:
    """La striscia appoggiata al fondo della tela, senza velature: due strisce accostate poggiano sulla stessa riga."""
    if taglio:
        im = im.crop((taglio[0], 0, taglio[1], im.height))
    a = np.array(im)
    pieni = a[..., 3] >= 128
    a[pieni, 3] = 255
    a[~pieni] = 0
    fondo = int(np.where(pieni.mean(1) > 0.25)[0][-1])
    out = np.zeros_like(a)
    out[a.shape[0] - fondo - 1:] = a[:fondo + 1]
    return Image.fromarray(out)


def _senza_fondo(im: Image.Image, fondo: str) -> np.ndarray:
    """Toglie il colore piatto e il suo riflesso sui bordi, dove il modello lo ha sfumato nella figura."""
    a = np.array(im.convert("RGB")).astype(int)
    r, g, b = a[..., 0], a[..., 1], a[..., 2]
    if fondo == MAGENTA:
        via = (r > 150) & (b > 150) & (g < np.minimum(r, b) - 90)
        eccesso = np.minimum(r, b) - g
        canali = (0, 2)
    else:
        via = (g > 150) & (np.maximum(r, b) < g - 80)
        eccesso = g - np.maximum(r, b)
        canali = (1,)
    vicino = via.copy()
    for _ in range(7):
        q = np.pad(vicino, 1)
        vicino = q[1:-1, 1:-1] | q[:-2, 1:-1] | q[2:, 1:-1] | q[1:-1, :-2] | q[1:-1, 2:]
    da_pulire = vicino & ~via & (eccesso > 0)
    # Un bordo mezzo e mezzo col fondo è fondo: scurito e basta, disegnerebbe una riga attorno alle foglie.
    via |= da_pulire & (eccesso > 60)
    for c in canali:
        a[..., c] -= np.where(da_pulire, eccesso, 0)
    out = np.dstack([a, np.where(via, 0, 255)]).clip(0, 255).astype(np.uint8)
    out[via] = 0
    return out


def _scarto(vera: np.ndarray, rifatta: np.ndarray) -> np.ndarray:
    """Quanto la giunta è più chiara o più scura di ciò che ha accanto, riga per riga."""
    m = (vera[..., 3] > 0) & (rifatta[..., 3] > 0)
    d = np.where(m[..., None], vera[..., :3].astype(float) - rifatta[..., :3], 0)
    k = np.ones(61)
    somma = np.stack([np.convolve(d[..., c].sum(1), k, "same") for c in range(3)], 1)
    peso = np.convolve(m.sum(1).astype(float), k, "same")
    return somma / np.maximum(peso, 1)[:, None]


def cuci(pezzi: list[Image.Image], giunte: list[Image.Image], fondo: str) -> Image.Image:
    """`pezzi` in fila, chiusa ad anello; `giunte[i]` è il ridisegno del punto fra pezzi[i] e il successivo."""
    larghezza = sum(p.width for p in pezzi)
    out = np.zeros((ALTEZZA, larghezza, 4), np.uint8)
    x = 0
    for p in pezzi:
        out[:, x:x + p.width] = np.array(p)
        x += p.width
    originale, x = out.copy(), 0
    for p, giunta in zip(pezzi, giunte):
        x += p.width
        rifatta = _senza_fondo(giunta, fondo)
        colonne = np.arange(x - QUINTO, x + QUINTO) % larghezza
        nuova = rifatta[:, META - QUINTO:META + QUINTO].copy()
        margine = 40
        sinistra = _scarto(originale[:, colonne[:margine]], nuova[:, :margine])
        destra = _scarto(originale[:, colonne[-margine:]], nuova[:, -margine:])
        w = np.linspace(0, 1, 2 * QUINTO)[None, :, None]
        colore = nuova[..., :3] + sinistra[:, None] * (1 - w) + destra[:, None] * w
        nuova[..., :3] = colore.clip(0, 255)
        nuova[nuova[..., 3] == 0] = 0
        out[:, colonne] = nuova
    return Image.fromarray(out)


def riduci(striscia: Image.Image, larghezza: int, colori: int, distanza: float = 0) -> Image.Image:
    """Alla larghezza del gioco, tagliata sul contenuto."""
    pieni = np.array(striscia)[..., 3] >= 128
    alto = int(np.where(pieni.mean(1) > 0.004)[0][0])
    im = striscia.crop((0, alto, striscia.width, striscia.height))
    out = prevalente(im, larghezza, round(im.height * larghezza / im.width), colori)
    return raggruppa(out, distanza) if distanza else out


def in_fila(pezzi: list[Image.Image], vuoto: int) -> Image.Image:
    """Ciuffi staccati (il primo piano) uno accanto all'altro: dove c'è vuoto non serve cucire."""
    ciuffi = []
    for im in pezzi:
        colonne = (np.array(im)[..., 3] >= 128).any(0)
        inizio = None
        for x in range(im.width + 1):
            pieno = x < im.width and colonne[x]
            if pieno and inizio is None:
                inizio = x
            elif not pieno and inizio is not None:
                # Quelli tagliati dal bordo dell'immagine sono mezzi ciuffi.
                if inizio > 0 and x < im.width and x - inizio > 60:
                    ciuffi.append(im.crop((inizio, 0, x, im.height)))
                inizio = None
    larghezza = sum(c.width + vuoto for c in ciuffi)
    out, x = Image.new("RGBA", (larghezza, ALTEZZA)), vuoto // 2
    for c in ciuffi:
        out.alpha_composite(c, (x, 0))
        x += c.width + vuoto
    return out
