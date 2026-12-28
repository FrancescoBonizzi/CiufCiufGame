import type { IdLivello } from "./livelli.ts";

/**
 * Gli strati di ogni scenario, dal più lontano. Misure in pixel disegnati (metà di un px di gioco), sull'asse della
 * rotaia: `cima` negativa sta sopra. Chi ha una figura la trova in scenari/<livello>/<nome>.png, ripetibile in
 * orizzontale; chi non ce l'ha porta solo oggetti (src/gioco/vita), e deve dire ogni quanto si ripetono.
 */
export interface ConfigStrato {
  nome: string;
  /** Frazione della velocità del terreno: più lontano, più lento. 1 è il binario. */
  parallasse: number;
  cima: number;
  /** Solo per gli strati senza figura. */
  periodo?: number;
  /** Quanta foschia sta davanti a questo strato, da 0 a 1: vela lui e tutto ciò che ha dietro. */
  foschia?: number;
  /** Davanti al treno. WARNING: con una figura deve stare sotto la rotaia, o coprirebbe ciò che si salta. */
  davanti?: true;
}

/** Il colore della foschia, che è quello dell'aria a quell'ora. */
export const ARIA: Record<IdLivello, string> = { facile: "#e4ebf0", medio: "#ecd6d4", difficile: "#8fa3bd" };

// Le foschie si sommano verso il fondo, quindi il lontano sbiadisce di più: treno e ostacoli, che non ne hanno, devono
// restare le cose più accese e contrastate dello schermo.
export const SCENARI: Record<IdLivello, ConfigStrato[]> = {
  facile: [
    { nome: "colline", parallasse: 0.05, cima: -280, foschia: 0.2 },
    { nome: "fattoria", parallasse: 0.14, cima: -254, foschia: 0.2 },
    { nome: "alberi", parallasse: 0.4, cima: -151, foschia: 0.2 },
    { nome: "farfalle", parallasse: 0.6, cima: 0, periodo: 1170 },
    { nome: "prato", parallasse: 0.75, cima: -43, foschia: 0.3 },
    { nome: "binario", parallasse: 1, cima: 0 },
    { nome: "primopiano", parallasse: 1.35, cima: 32, davanti: true },
  ],
  medio: [
    { nome: "colline", parallasse: 0.05, cima: -308, foschia: 0.25 },
    { nome: "alberi", parallasse: 0.18, cima: -222, foschia: 0.1 },
    { nome: "case", parallasse: 0.3, cima: -338, foschia: 0.25 },
    { nome: "banchina", parallasse: 0.75, cima: -152, foschia: 0.38 },
    { nome: "binario", parallasse: 1, cima: 0 },
    { nome: "primopiano", parallasse: 1.35, cima: 28, davanti: true },
  ],
  difficile: [
    { nome: "costa", parallasse: 0.06, cima: 0, periodo: 1560, foschia: 0.15 },
    { nome: "porto", parallasse: 0.25, cima: -302, foschia: 0.15 },
    // Più lenta del molo che ha dietro: rispetto all'acqua va avanti, nel verso del treno.
    { nome: "nave", parallasse: 0.18, cima: 0, periodo: 2600 },
    { nome: "acqua", parallasse: 0.42, cima: 0, periodo: 1700, foschia: 0.15 },
    { nome: "banchina", parallasse: 0.75, cima: -69, foschia: 0.3 },
    { nome: "binario", parallasse: 1, cima: 0 },
    { nome: "primopiano", parallasse: 1.35, cima: 33, davanti: true },
  ],
};
