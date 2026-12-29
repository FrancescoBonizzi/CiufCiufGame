# Ciuf Ciuf

**Una locomotiva corre lungo i binari: salta gli ostacoli e arriva in stazione.**

### [▶ Gioca ora sul web](https://imaginesoftware.it/ciufciuf-play/)

Gratis, nel browser, su smartphone, tablet e PC. Nessuna installazione, nessuna pubblicità, nessun tracciamento.

![Una locomotiva a vapore rossa salta una balla di fieno nella campagna, davanti al mulino](docs/screenshot/partita-campagna.png)

Gioco web 2D per tutti, pensato perché il livello facile sia giocabile anche da una bambina di quattro anni:
un solo comando, partite brevi con un traguardo, nessun punteggio. La storia completa è sulla
[pagina del progetto](https://imaginesoftware.it/open-source-projects/ciufciuf).

## Come si gioca

- **Spazio** sul computer, **un tocco ovunque** su tablet e telefono: la locomotiva salta.
- Nel menu si scelgono la locomotiva (a vapore, diesel, elettrica), il colore e lo scenario, senza bisogno
  di saper leggere: tutto è a figure, le parole sono solo didascalie.
- La partita finisce in stazione con «Hai vinto!». Esc o il bottone in alto a destra la mettono in pausa;
  ci va da sola quando si lascia la finestra.
- Menu, pausa e fine partita si usano anche da tastiera: frecce, Invio, Esc.

| Scenario | Livello | Durata | Cosa succede |
| --- | --- | --- | --- |
| Campagna | Facile | 40 s | Un ostacolo alla volta; se lo urti viene sbalzato via e il treno riparte |
| Cittadina con stazione | Medio | 60 s | Sequenze più fitte, un urto ferma la corsa |
| Porto con gru e navi | Difficile | 80 s | Più veloce, container a più piani e travi da passare *senza* saltare |

![Il menu: locomotive, colori e scenari a figure](docs/screenshot/menu.png)

![La locomotiva diesel gialla salta una sbarra nella cittadina](docs/screenshot/partita-cittadina.png)

![La locomotiva elettrica azzurra al porto, davanti ai container](docs/screenshot/partita-porto.png)

## Dietro le quinte

- **Menu in HTML, corsa in PixiJS**: menu e fine partita sono pagine HTML, Pixi disegna solo la corsa.
- **Pixel art a 960×540**, che riempie la finestra. Sprite e sfondi sono generati con AI e riportati alla griglia a
  codice ([`docs/prompt-pixel-art.md`](docs/prompt-pixel-art.md)); ruote, bielle, scintille e interfaccia sono disegnate a
  codice. Il colore della locomotiva si cambia sostituendo la palette della carrozzeria.
- **Sfondi vivi**: il mulino gira, le mucche guardano passare il treno, le finestre si accendono una alla volta, i piccioni
  si alzano in volo, il faro spazza il porto. Ogni scenario ha la sua ora: mattina, tramonto, sera.
- **Suoni veri**: registrazioni di treni (sbuffi, motori, fischi) e una musica per scenario, con la marcia
  che accelera e rallenta insieme al treno.
- **Ogni ostacolo è superabile per costruzione**: `validaConfigurazione` verifica a ogni avvio in sviluppo, e
  in un test sulla configurazione rilasciata, che a ogni velocità ci sia una finestra utile per saltare e che
  sotto le travi si passi da terra.
- **Nessun dato raccolto**: le preferenze restano nel browser.

Decisioni, conti e storia dello sviluppo: [ROADMAP.md](ROADMAP.md).

## Tecnologie

Il gioco è in [`Web/`](Web): [TypeScript](https://www.typescriptlang.org), [PixiJS 8](https://pixijs.com) per la grafica, [Howler.js](https://howlerjs.com) per l'audio, [Navigo](https://github.com/krasimir/navigo) per le pagine, [Vite](https://vite.dev) per la build, [Vitest](https://vitest.dev) per i test.

## Avviarlo in locale

Serve [Node.js](https://nodejs.org) 20.19 o successivo (lo richiede Vite 7).

```bash
cd Web
npm install
npm run dev
```

Il gioco risponde su `http://localhost:5173/ciufciuf-play/`: il percorso coincide con quello di pubblicazione sul sito. `npm run build` produce la versione statica in `Web/dist`; `npm test` controlla con `validaConfigurazione` la configurazione rilasciata.

Il bilanciamento dei tre livelli sta in [`Web/src/config/livelli.ts`](Web/src/config/livelli.ts); i testi in [`Web/src/testi.ts`](Web/src/testi.ts).

## Crediti

- Codice: Francesco Bonizzi
- Pixel art: generata con AI (OpenAI; animali e mulino animati con Retro Diffusion) e ripulita a codice
- Musiche: Kevin MacLeod (CC BY 4.0)
- Effetti sonori: registrazioni CC0 da Freesound

## Licenza

Codice e pixel art sono rilasciati sotto [licenza MIT](LICENSE), tranne gli animali e il mulino animati con Retro Diffusion, che non si possono usare per addestrare modelli di AI. Musiche, effetti sonori e il font Pixelify Sans restano sotto le loro licenze. L'elenco è in [`THIRD-PARTY-NOTICES.md`](THIRD-PARTY-NOTICES.md).

Questo è un progetto personale e non accetto contributi. Il codice è qui perché chiunque possa prenderlo e proseguire per conto suo: fai pure un fork.
