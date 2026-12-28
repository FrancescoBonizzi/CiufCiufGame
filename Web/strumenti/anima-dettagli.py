"""Anima una figura dello sfondo con Retro Diffusion, dai prompt di prompt-immagini.json.

    python strumenti/anima-dettagli.py elenco
    python strumenti/anima-dettagli.py <nome> …

Parte da strumenti/.grezze/animazioni/<nome>-primo.png, il primo fotogramma alla misura del gioco, su una tela con un po'
di margine: la figura resta di quella misura. Scrive il foglio <nome>-<id>.png lì accanto: circa una su due esce con un
alone o con parti che tremano, si rigenera e si mette in strumenti/scenari.py il nome di quella buona.

La chiave si legge da ~/.config/retrodiffusion/api.key e non si stampa mai. Al massimo due generazioni insieme: oltre,
restano in coda e scadono.
"""
from __future__ import annotations

import base64
import json
import sys
import time
import urllib.error
import urllib.request
import uuid
from pathlib import Path

from PIL import Image

CHIAVE = Path.home() / ".config" / "retrodiffusion" / "api.key"
API = "https://api.retrodiffusion.ai/v2"
QUI = Path(__file__).resolve().parent
CARTELLA = QUI / ".grezze" / "animazioni"
PROMPT = json.loads((QUI / "prompt-immagini.json").read_text(encoding="utf-8"))["animazioni"]
AGENTE = {"User-Agent": "pixel-game-tools/1.0"}


def chiama(metodo: str, percorso: str, corpo: dict | None = None) -> dict:
    intestazioni = {"X-RD-Token": CHIAVE.read_text().strip(), "Content-Type": "application/json", **AGENTE}
    if corpo:
        intestazioni["Idempotency-Key"] = str(uuid.uuid4())
    richiesta = urllib.request.Request(API + percorso, json.dumps(corpo).encode() if corpo else None, intestazioni, method=metodo)
    try:
        with urllib.request.urlopen(richiesta, timeout=300) as r:
            return json.load(r)
    except urllib.error.HTTPError as e:
        sys.exit(f"Errore HTTP {e.code}: {e.read()[:300]!r}")


def anima(nome: str) -> None:
    voce = PROMPT[nome]
    primo = CARTELLA / f"{nome}-primo.png"
    if not primo.exists():
        sys.exit(f"Manca il primo fotogramma: {primo}")
    larghezza, altezza = Image.open(primo).size
    lavoro = chiama("POST", "/inferences", {
        "prompt": voce["prompt"], "prompt_style": f"rd_advanced_animation__{voce['stile']}", "width": larghezza,
        "height": altezza, "num_images": 1, "frames_duration": voce["fotogrammi"],
        "input_image": base64.b64encode(primo.read_bytes()).decode(), "return_spritesheet": True, "async": True,
    })
    while lavoro.get("status") in ("accepted", "pending", "running"):
        time.sleep(3)
        lavoro = chiama("GET", f"/inferences/tasks/{lavoro['task_id']}")
    risultato = lavoro.get("result", lavoro)
    if risultato.get("base64_images"):
        foglio = base64.b64decode(risultato["base64_images"][0])
    elif risultato.get("output_urls"):
        indirizzo = risultato["output_urls"][0]
        if not indirizzo.startswith("https://"):  # urllib aprirebbe anche file://
            sys.exit(f"{nome}: indirizzo inatteso {indirizzo}")
        with urllib.request.urlopen(urllib.request.Request(indirizzo, headers=AGENTE), timeout=300) as r:
            foglio = r.read()
    else:
        sys.exit(f"{nome}: nessuna immagine, stato {lavoro.get('status')}")
    file = CARTELLA / f"{nome}-{lavoro.get('task_id', '')[:6]}.png"
    file.write_bytes(foglio)
    print(file)


if __name__ == "__main__":
    if not sys.argv[1:]:
        sys.exit(__doc__)
    if sys.argv[1:] == ["elenco"]:
        print("\n".join(PROMPT))
    else:
        for richiesto in sys.argv[1:]:
            anima(richiesto)
