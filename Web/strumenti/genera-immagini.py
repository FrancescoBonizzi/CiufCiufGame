"""Genera le immagini grezze della pixel art con l'API di OpenAI, dai prompt di prompt-immagini.json.

    python strumenti/genera-immagini.py elenco
    python strumenti/genera-immagini.py <nome> …
    python strumenti/genera-immagini.py giunta <strato> <strato> magenta|verde

«giunta» ridisegna il punto in cui finisce il primo strato e comincia il secondo: con lo stesso nome due volte rende uno
strato ripetibile. Il fondo è il colore che la figura non contiene.

Le immagini finiscono in strumenti/.grezze/fine/ (esclusa da git) e una già presente non si sovrascrive: la nuova prende
un numero in coda, e si sceglie rinominandola. Poi strumenti/pulisci-immagini.py le porta alla griglia del gioco. La
chiave si legge da ~/.config/ciufciuf/openai.key e non si stampa mai; i token vanno in .grezze/consumi.jsonl.
"""
from __future__ import annotations

import base64
import io
import json
import sys
import time
import urllib.error
import urllib.request
from pathlib import Path

MODELLO = "gpt-image-2.6-sunburst"
CHIAVE = Path.home() / ".config" / "ciufciuf" / "openai.key"
QUI = Path(__file__).resolve().parent
FINE = QUI / ".grezze" / "fine"
PROMPT = json.loads((QUI / "prompt-immagini.json").read_text(encoding="utf-8"))["immagini"]

GIUNTA = (
    "This pixel art background strip stands on a FLAT PURE {fondo} backdrop used as a chroma key. Exactly in the middle "
    "there is a visible vertical seam where the two halves do not match. Redraw the SAME image with the seam removed: join "
    "the shapes in the central fifth into one natural continuous scenery, with the same colours and brightness as its two "
    "sides. Everything else stays exactly identical, especially the left and right edges. The backdrop stays perfectly flat "
    "pure {fondo} everywhere above the scenery: no haze, no glow, no gradient, no sky."
)
FONDI = {"magenta": ("magenta (#FF00FF)", (255, 0, 255)), "verde": ("green (#00FF00)", (0, 255, 0))}


def invia(percorso: str, dati: bytes, tipo: str) -> dict:
    richiesta = urllib.request.Request(
        f"https://api.openai.com/v1/{percorso}", data=dati,
        headers={"Authorization": f"Bearer {CHIAVE.read_text().strip()}", "Content-Type": tipo},
    )
    try:
        with urllib.request.urlopen(richiesta, timeout=300) as r:
            return json.load(r)
    except urllib.error.HTTPError as e:
        errore = json.loads(e.read() or b"{}").get("error", {})
        # Credito finito: va riconosciuto, non ritentato.
        if errore.get("code") in ("insufficient_quota", "billing_hard_limit_reached", "credit_balance_exhausted"):
            sys.exit(f"CREDITO ESAURITO ({errore.get('code')}): {errore.get('message')}")
        sys.exit(f"Errore HTTP {e.code}: {errore.get('code')} {errore.get('message')}")


def multipart(campi: dict[str, str], immagine: bytes) -> tuple[bytes, str]:
    confine = f"----ciufciuf{time.time_ns()}"
    parti = [f'--{confine}\r\nContent-Disposition: form-data; name="{nome}"\r\n\r\n{valore}\r\n'.encode()
             for nome, valore in campi.items()]
    parti.append(f'--{confine}\r\nContent-Disposition: form-data; name="image"; filename="image.png"\r\n'
                 "Content-Type: image/png\r\n\r\n".encode() + immagine + b"\r\n")
    parti.append(f"--{confine}--\r\n".encode())
    return b"".join(parti), f"multipart/form-data; boundary={confine}"


def genera(nome: str, prompt: str, misura: str, trasparente: bool, riferimento: bytes | None) -> None:
    campi = {"model": MODELLO, "prompt": prompt, "size": misura, "quality": "high"}
    if trasparente:
        campi["background"] = "transparent"
    if riferimento is None:
        risposta = invia("images/generations", json.dumps(campi).encode(), "application/json")
    else:
        risposta = invia("images/edits", *multipart(campi, riferimento))
    FINE.mkdir(parents=True, exist_ok=True)
    file, n = FINE / f"{nome}.png", 2
    while file.exists():
        file, n = FINE / f"{nome}.{n}.png", n + 1
    file.write_bytes(base64.b64decode(risposta["data"][0]["b64_json"]))
    with (FINE.parent / "consumi.jsonl").open("a") as f:
        f.write(json.dumps({"id": nome, "file": file.name, "modello": MODELLO, "usage": risposta.get("usage")}) + "\n")
    print(file)


def da_elenco(nome: str) -> None:
    voce = PROMPT[nome]
    riferimento = None
    if "da" in voce:
        file = FINE / f"{voce['da']}.png"
        if not file.exists():
            sys.exit(f"{nome} parte da {file}, che non c'è. {voce.get('nota', '')}")
        riferimento = file.read_bytes()
    genera(nome, voce["prompt"], voce["misura"], voce["trasparente"], riferimento)


def giunta(primo: str, secondo: str, fondo: str) -> None:
    from PIL import Image

    from scenari import TAGLI
    from strati import ALTEZZA, META, base

    a, b = (base(Image.open(FINE / f"{n}.png").convert("RGBA"), TAGLI.get(n)) for n in (primo, secondo))
    # Su un colore piatto e non sul trasparente: chiesto trasparente, il modello dipinge un alone sotto la giunta.
    nome, colore = FONDI[fondo]
    tela = Image.new("RGBA", (META * 2, ALTEZZA), (*colore, 255))
    tela.alpha_composite(a.crop((a.width - META, 0, a.width, ALTEZZA)), (0, 0))
    tela.alpha_composite(b.crop((0, 0, META, ALTEZZA)), (META, 0))
    dati = io.BytesIO()
    tela.save(dati, "PNG")
    genera(f"k-{primo}+{secondo}", GIUNTA.format(fondo=nome), f"{META * 2}x{ALTEZZA}", False, dati.getvalue())


if __name__ == "__main__":
    argomenti = sys.argv[1:]
    if not argomenti:
        sys.exit(__doc__)
    if argomenti == ["elenco"]:
        print("\n".join(PROMPT))
    elif argomenti[0] == "giunta":
        giunta(*argomenti[1:])
    else:
        for richiesto in argomenti:
            da_elenco(richiesto)
