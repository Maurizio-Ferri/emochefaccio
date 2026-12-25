import catalogoJson from "./generated/catalogo.json";
import { ancoraFatta, comuneDelProfilo, scadenzePersonali, type ScadenzaCalcolata } from "./engine";
import { cancellaTutto, carica, datiVuoti, salva, type Dati } from "./storage";
import type { Catalogo, ComuneElenco, ElencoComuni, Voce } from "./types";

export const catalogo = catalogoJson as unknown as Catalogo;

/** Oggi, AAAA-MM-GG nell'ora locale. */
export function oggi(): string {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

export const stato: {
  dati: Dati;
  /** elenco ISTAT dei comuni: arriva dopo il primo disegno */
  elencoComuni: ElencoComuni | null;
  /** testo cercato in "Sto per…": resta finché non si ricarica la pagina */
  ricerca: string;
  /** schede aperte: restano aperte quando la pagina si ridisegna o si torna indietro */
  aperte: Set<string>;
} = { dati: carica(oggi()), elencoComuni: null, ricerca: "", aperte: new Set() };

/** Cambia i dati dell'utente e li salva nel browser. */
export function modifica(cambia: (d: Dati) => void): void {
  cambia(stato.dati);
  salva(stato.dati);
}

export function azzera(): void {
  cancellaTutto();
  stato.dati = datiVuoti();
  stato.aperte.clear();
}

/** true se l'utente ha già risposto a qualcosa: la pagina iniziale diventa la sua lista. */
export const haRisposto = (): boolean =>
  Object.keys(stato.dati.profilo.risposte).length > 0 || Boolean(stato.dati.profilo.regione);

export const fatta = (v: Voce): boolean => ancoraFatta(v, stato.dati.fatti[v.id], oggi());

export function segnaFatta(id: string, si: boolean): void {
  modifica((d) => {
    if (si) d.fatti[id] = oggi();
    else delete d.fatti[id];
  });
}

export const comuneScelto = (): ComuneElenco | undefined =>
  stato.elencoComuni ? comuneDelProfilo(stato.elencoComuni, stato.dati.profilo) : undefined;

export function mieScadenze(): ScadenzaCalcolata[] {
  const { profilo, date, promemoria, fatti } = stato.dati;
  return scadenzePersonali(catalogo, profilo, date, promemoria, fatti, oggi());
}
