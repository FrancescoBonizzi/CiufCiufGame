# Pixel art: come si produce

Le immagini si generano con due modelli e si riportano alla griglia del gioco a codice. Gli strumenti stanno in
[`Web/strumenti/`](../Web/strumenti), ognuno con l'uso in testa; questo file tiene le regole che seguono.

| Cosa | Con cosa |
| --- | --- |
| Carrozzerie, ostacoli, stazione, strati degli scenari, titolo | OpenAI (`gpt-image-2.6-sunburst`), `genera-immagini.py` |
| Animali e pale del mulino che si muovono | Retro Diffusion, `anima-dettagli.py` |
| Ruote, bielle, fascio del faro, finestre accese, rondini, bottoni, icone, cornici | a codice: `treni.py`, `scenari.py`, `interfaccia.py` |
| Griglia, palette, contorno, misure, giunte | a codice: `griglia.py`, `strati.py`, `pulisci-immagini.py` |

Tutti i prompt sono in `prompt-immagini.json`.

## Due misure

- **px di gioco**, 480×270: velocità, salti, hitbox e ogni numero di `src/config/`.
- **Pixel disegnati**, 960×540: ciò che si vede. Un px di gioco sono `GRANA` = 2 pixel disegnati (`src/config.ts`).

I PNG sono in pixel disegnati. Le figure si muovono e si fermano su un pixel disegnato intero (`alPixel`), e si vedono
sempre dritte e alla loro misura: una nuvola che si allarga o un'ala che batte è un disegno diverso, mai lo stesso scalato.

## Il giro

Dalla cartella `Web/`, con `pip install pillow numpy` e le chiavi in `~/.config/ciufciuf/openai.key` e
`~/.config/retrodiffusion/api.key`:

1. `python3 strumenti/genera-immagini.py <nome>`: la grezza va in `strumenti/.grezze/fine/`, esclusa da git.
2. Per gli strati degli scenari, `python3 strumenti/genera-immagini.py giunta <a> <b> magenta|verde`.
3. `python3 strumenti/pulisci-immagini.py [nome …]` scrive i PNG in `public/assets/images/`; `anteprima` ne fa un foglio.

## Dalla grezza alla griglia

Il modello non disegna pixel veri: fa immagini da 1536×1024 con una griglia sua, storta, di 5-23 pixel d'immagine.

- **Si chiede la misura del gioco** («exactly N pixels wide») e non si riduce: uno sprite rimpicciolito perde i dettagli e
  sembra sgranato. `nativa` ritrova la griglia dal profilo dei cambi di colore e prende un colore per cella.
- **La misura esatta** si ottiene togliendo o ripetendo le righe più simili alla vicina (`adegua`), non riscalando. Se lo
  scarto è grande si rifà la figura partendo da quella giusta stirata alla misura.
- **Un disegno piatto uscito grosso il doppio** (titolo, stelle filanti) si raffina con `raffina`.
- **I fondi che riempiono la tela** non hanno una griglia da ritrovare: colore prevalente per blocco (`prevalente`).
- Il contorno scuro `#2b2133` di un pixel si rifà su locomotive, ostacoli e stazione. Gli sfondi non ne hanno.

## Strati ripetibili

Le due immagini da unire si accostano su un **fondo di colore piatto** (magenta o verde, quello che la figura non
contiene), si chiede al modello di togliere la giuntura, e si tiene solo il quinto centrale: il resto lo ridisegna un poco
diverso. Sul trasparente il modello dipinge un alone sotto la giuntura. Ai bordi la luminosità si corregge riga per riga.

Una striscia è più lunga dello schermo di almeno la sua figura più grande, o la stessa casa si vede due volte.

## Locomotive

Il modello disegna **solo la carrozzeria**: non tiene ferma una biella fra un fotogramma e l'altro. `treni.py` monta ruote,
bielle e cilindro in un foglio di **16 fotogrammi da 136×92**, un giro di ruota, tutte rivolte a destra.

La carrozzeria usa solo la rampa magenta, che nient'altro può usare: il gioco la sostituisce col colore scelto. I sette
toni, dalla luce all'ombra, stanno in `RAMPA_MAGENTA` (`src/grafica/palette.ts`) e in `treni.py`.

## Stile

Leggibile da una bambina di 4 anni: vista laterale ortogonale, forme tonde da cartone, 4-5 toni per materiale, luce
dall'alto a sinistra, niente retini o testo. Ogni scenario ha la sua ora: campagna al mattino, cittadina al tramonto, porto
di sera, mai così buio da nascondere treno e ostacoli.

Le ambientazioni si ispirano alle ferrovie dei cartoni per bambini senza copiarle: nei prompt niente nomi di serie,
personaggi o luoghi, niente facce sulle locomotive.

## Leggibilità: ostacoli contro sfondo

- Il contorno scuro spetta solo a ciò che si tocca, o quasi: treno, ostacoli, stazione.
- Ogni strato prende un velo del colore dell'aria (`STRATI` in `scenari.py`), di più quanto è lontano. In
  partita ci si aggiunge la foschia di `src/config/scenari.ts`, che si somma verso il fondo; binario e fiori davanti sono
  spenti verso l'ombra. Treno e ostacoli restano le cose più accese e contrastate dello schermo.
- Nello strato vicino al binario niente che somigli a un ostacolo dello stesso livello: niente staccionate o balle di fieno
  in campagna, niente casse o segnali sul marciapiede, nessun container né barile sulla banchina. Lontano è ammesso,
  velato.
- Ciò che si muove nello sfondo (`src/gioco/vita/`) sta dietro il treno e non passa all'altezza degli ostacoli; le farfalle
  passano davanti, ma sono larghe pochi pixel.

## Interfaccia

- Un'unità di `--pixel` (`styles.css`) sono due pixel dei PNG: `--scala` per la densità dello schermo dev'essere
  pari. La calcola `src/ui/scala.ts`.
- Bottoni, icone e cornici sono disegnati a codice alla misura esatta: ridotti da una grezza diventano macchie.
- Le miniature degli scenari sono ritagli veri degli strati, alla loro grana.
- I campioni di colore si disegnano nel browser coi toni della stessa rampa della locomotiva.
- Font: Pixelify Sans (OFL), registrato da `main.ts`.
