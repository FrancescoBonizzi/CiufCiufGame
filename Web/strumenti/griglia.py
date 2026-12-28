"""Riporta un'immagine del generatore ai suoi pixel veri, senza ridimensionarla.

Il generatore disegna pixel art con pixel grandi da 5 a 16 pixel d'immagine, su una griglia un poco storta. Ridurla a
una misura qualsiasi mescola i pixel vicini: occhi, raggi e scritte si impastano. Qui si ritrova la griglia e si prende
un colore per cella; una misura esatta si raggiunge poi togliendo o ripetendo le righe più simili alla vicina.
"""
from __future__ import annotations

import colorsys

import numpy as np
from PIL import Image

CONTORNO = (0x2B, 0x21, 0x33)
Rgb = tuple[int, int, int]


def luminanza(c) -> float:
    return 0.299 * c[0] + 0.587 * c[1] + 0.114 * c[2]


def ritaglia(im: Image.Image, soglia: float = 0.01) -> Image.Image:
    """Al riquadro della figura, ignorando i granelli isolati: conta una riga con almeno `soglia` di pixel pieni."""
    pieni = np.array(im)[..., 3] >= 128
    ys = np.where(pieni.mean(1) > soglia)[0]
    xs = np.where(pieni[ys[0]:ys[-1] + 1].mean(0) > soglia)[0]
    return im.crop((int(xs[0]), int(ys[0]), int(xs[-1]) + 1, int(ys[-1]) + 1))


def profilo(im: Image.Image, verticale: bool) -> list[int]:
    """Quanto cambia il colore fra una colonna (o riga) e la precedente: alto sui bordi dei pixel disegnati."""
    a = np.array(im).astype(int)
    d = np.abs(np.diff(a, axis=0 if verticale else 1)).sum(2)
    return [0] + [int(v) for v in d.sum(1 if verticale else 0)]


def bordi(g: list[int], minimo: int, massimo: int) -> list[int]:
    """Bordi dei pixel: passi fra `minimo` e `massimo` che cadono dove il colore cambia di più (programmazione
    dinamica sul profilo)."""
    n = len(g)
    migliore, prima = [float("-inf")] * (n + 1), [-1] * (n + 1)
    migliore[0] = 0
    for x in range(1, n + 1):
        gx = g[x] if x < n else 0
        for d in range(minimo, massimo + 1):
            if x - d >= 0 and migliore[x - d] + gx > migliore[x]:
                migliore[x], prima[x] = migliore[x - d] + gx, x - d
    fine = max(range(max(0, n - massimo), n + 1), key=lambda x: migliore[x])
    out, x = {n, fine}, fine
    while x > 0:
        x = prima[x]
        out.add(x)
    return sorted(out)


def campiona(im: Image.Image, bx: list[int], by: list[int]) -> Image.Image:
    """Un pixel per cella: il colore prevalente, salvo un dettaglio scuro che ne occupa almeno un terzo.

    La griglia è storta a tratti, e un dettaglio largo un pixel può cadere a metà fra due celle: in ognuna sarebbe in
    minoranza e sparirebbe.
    """
    a = np.array(im).astype(int)
    out = np.zeros((len(by) - 1, len(bx) - 1, 4), np.uint8)
    for j in range(len(by) - 1):
        for i in range(len(bx) - 1):
            cella = a[by[j]:by[j + 1], bx[i]:bx[i + 1]].reshape(-1, 4)
            pieni = cella[cella[:, 3] >= 128][:, :3]
            if len(pieni) * 2 < len(cella):
                continue
            chiavi, dove, quanti = np.unique(pieni // 12, axis=0, return_inverse=True, return_counts=True)
            dove = dove.ravel()
            medie = [pieni[dove == k].sum(0) // quanti[k] for k in range(len(chiavi))]
            scelto = medie[int(np.argmax(quanti))]
            scuri = [m for m, n in zip(medie, quanti) if n * 3 >= len(pieni) and luminanza(m) < luminanza(scelto) - 60]
            out[j, i] = (*(min(scuri, key=luminanza) if scuri else scelto), 255)
    return Image.fromarray(out)


def nativa(im: Image.Image, passo_massimo: int = 23) -> Image.Image:
    """La figura ai pixel con cui il generatore l'ha disegnata. Il passo si legge dall'autocorrelazione del profilo;
    le figure di pochi pixel (un sasso, una scheggia) ne hanno di molto più grandi."""
    im = ritaglia(im)
    g = np.array(profilo(im, False), float)
    g -= g.mean()
    passo = 3 + int(np.argmax([(g[k:] * g[:-k]).mean() for k in range(3, passo_massimo + 1)]))
    gioco = max(2, passo // 6)
    minimo, massimo = max(3, passo - gioco), passo + gioco
    return campiona(im, bordi(profilo(im, False), minimo, massimo), bordi(profilo(im, True), minimo, massimo))


def raggruppa(im: Image.Image, distanza: float, cambia=lambda c: c) -> Image.Image:
    """Palette per distanza: ogni tinta lontana dalle altre resta, per quanto piccola (il vetro azzurro di un
    finestrino), mentre le sfumature di una stessa tinta si fondono. `cambia` ritocca ogni tinta della palette."""
    a = np.array(im)
    pieni = a[..., 3] > 0
    ridotti = (a[..., :3][pieni] >> 2) << 2  # il rumore del generatore non moltiplica i colori da confrontare
    colori, dove, quanti = np.unique(ridotti, axis=0, return_inverse=True, return_counts=True)
    centri = np.zeros((0, 4))  # somma pesata r, g, b e peso
    assegnati = np.zeros(len(colori), int)
    for i in np.argsort(-quanti, kind="stable"):
        c, n = colori[i].astype(float), quanti[i]
        d = ((centri[:, :3] / centri[:, 3:] - c) ** 2).sum(1) if len(centri) else np.array([np.inf])
        k = int(d.argmin())
        # Una tinta nuova nasce solo se pesa abbastanza: i pixel di passaggio fra due tinte non contano.
        if d[k] >= distanza ** 2 and (n * 4000 >= len(ridotti) or not len(centri)):
            centri, k = np.vstack([centri, [0, 0, 0, 0]]), len(centri)
        centri[k] += (*(c * n), n)
        assegnati[i] = k
    tavolozza = np.array([cambia(tuple(int(round(v)) for v in c[:3] / c[3])) for c in centri], np.uint8)
    a[pieni, :3] = tavolozza[assegnati[dove.ravel()]]
    a[~pieni] = 0
    return Image.fromarray(a)


def contorno(im: Image.Image) -> Image.Image:
    """Ogni pixel pieno che confina col vuoto diventa contorno: 1 pixel, uguale dappertutto."""
    a = np.array(im)
    p = np.pad(a[..., 3] > 0, 1)
    interno = p[:-2, 1:-1] & p[2:, 1:-1] & p[1:-1, :-2] & p[1:-1, 2:]
    a[(a[..., 3] > 0) & ~interno, :3] = CONTORNO
    return Image.fromarray(a)


def _righe(a: np.ndarray, quante: int) -> np.ndarray:
    togli, usate = a.shape[0] > quante, []
    while a.shape[0] != quante:
        d = np.abs(np.diff(a.astype(int), axis=0)).sum((1, 2)).astype(float)
        for u in usate:  # non due volte nello stesso punto, o una parte sola si accorcia
            d[max(0, u - 2):u + 3] += 400
        i = int(np.argmin(d))
        usate = [u - (u > i) + (0 if togli else 2 * (u > i)) for u in usate] + [i]
        a = np.delete(a, i, 0) if togli else np.insert(a, i, a[i], 0)
    return a


def adegua(im: Image.Image, larghezza: int, altezza: int, allarga: bool = True) -> Image.Image:
    """Alla misura esatta, appoggiata al fondo: toglie o ripete le righe e le colonne più simili alla vicina."""
    im = im.crop(im.getbbox())
    a = np.array(im)
    a = _righe(a, altezza) if a.shape[0] > altezza or allarga else a
    if a.shape[1] > larghezza or allarga:
        a = _righe(a.transpose(1, 0, 2), larghezza).transpose(1, 0, 2)
    out = Image.new("RGBA", (larghezza, altezza))
    out.alpha_composite(Image.fromarray(a), ((larghezza - a.shape[1]) // 2, altezza - a.shape[0]))
    return out


def raffina(im: Image.Image, simili: int = 40) -> Image.Image:
    """Il doppio dei pixel, coi gradini ridisegnati a metà (Scale2x), per i disegni usciti grossi il doppio del gioco.
    Regge solo su tinte piatte: su un disegno già fitto arrotonda i dettagli."""
    a = np.array(im.convert("RGBA"))
    pieni = a[..., 3] >= 128
    a[~pieni] = 0
    a[pieni, 3] = 255
    p = np.pad(a, ((1, 1), (1, 1), (0, 0)), mode="edge").astype(int)
    su, dx, sx, giu = p[:-2, 1:-1], p[1:-1, 2:], p[1:-1, :-2], p[2:, 1:-1]
    uguali = lambda u, v: np.abs(u - v).sum(-1) < simili
    out = np.repeat(np.repeat(a, 2, 0), 2, 1)
    for (y, x), m, colore in (
        ((0, 0), uguali(sx, su) & ~uguali(sx, giu) & ~uguali(su, dx), su),
        ((0, 1), uguali(su, dx) & ~uguali(su, sx) & ~uguali(dx, giu), dx),
        ((1, 0), uguali(giu, sx) & ~uguali(giu, dx) & ~uguali(sx, su), sx),
        ((1, 1), uguali(dx, giu) & ~uguali(dx, su) & ~uguali(giu, sx), giu),
    ):
        out[y::2, x::2][m] = colore[m]
    return Image.fromarray(out)


def prevalente(im: Image.Image, larghezza: int, altezza: int, colori: int = 48) -> Image.Image:
    """Riduzione per ciò che non ha una griglia da ritrovare (fondi a tutta tela, ruote girate): ogni pixel prende il
    colore prevalente del suo blocco, da una palette ridotta prima. Una media fra pixel sfocherebbe i bordi."""
    a = np.array(im)
    q = im.convert("RGB").quantize(colori, method=Image.MEDIANCUT, dither=Image.Dither.NONE)
    tavolozza, indici = np.array(q.getpalette()[:colori * 3]).reshape(-1, 3), np.array(q)
    pieni = a[..., 3] >= 128
    ye, xe = np.linspace(0, im.height, altezza + 1).astype(int), np.linspace(0, im.width, larghezza + 1).astype(int)
    out = np.zeros((altezza, larghezza, 4), np.uint8)
    for y in range(altezza):
        for x in range(larghezza):
            fetta = np.s_[ye[y]:max(ye[y + 1], ye[y] + 1), xe[x]:max(xe[x + 1], xe[x] + 1)]
            m = pieni[fetta]
            if m.mean() >= 0.5:
                out[y, x] = (*tavolozza[np.bincount(indici[fetta][m], minlength=len(tavolozza)).argmax()], 255)
    return Image.fromarray(out)


def velo(im: Image.Image, colore: Rgb, quota: float) -> Image.Image:
    """Foschia: ogni tinta va verso `colore`. Ciò che si guarda si attenua, ciò che si urta resta saturo."""
    a = np.array(im).astype(float)
    a[..., :3] = a[..., :3] * (1 - quota) + np.array(colore) * quota
    a[a[..., 3] == 0] = 0
    return Image.fromarray(a.round().astype(np.uint8))


def tinta(im: Image.Image, scegli, hue: float, saturazione: float, luce: float = 0) -> Image.Image:
    """Ridipinge i pixel per cui `scegli(h, l, s)` è vero, tenendone la luminosità."""
    a = np.array(im)
    for y, x in zip(*np.where(a[..., 3] > 0)):
        h, l, s = colorsys.rgb_to_hls(*(a[y, x, :3] / 255))
        if scegli(h, l, s):
            nuova = colorsys.hls_to_rgb(hue, min(0.92, max(0, l + luce * (l > 0.12))), saturazione)
            a[y, x, :3] = [round(v * 255) for v in nuova]
    return Image.fromarray(a)
