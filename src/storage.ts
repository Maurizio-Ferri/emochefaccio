import type { DateEventi, DatePromemoria, Fatti, Profilo } from "./types";

/** Tutto quello che il sito sa dell'utente. Resta nel suo browser. */
export interface Dati {
  profilo: Profilo;
  fatti: Fatti;
  /** date degli eventi */
  date: DateEventi;
  promemoria: DatePromemoria;
}

export const datiVuoti = (): Dati => ({ profilo: { risposte: {} }, fatti: {}, date: {}, promemoria: {} });

const CHIAVI: Record<keyof Dati, string> = {
  profilo: "emochefaccio:profilo",
  fatti: "emochefaccio:fatti",
  date: "emochefaccio:date",
  promemoria: "emochefaccio:promemoria",
};

const oggetto = (x: unknown): Record<string, unknown> =>
  typeof x === "object" && x !== null && !Array.isArray(x) ? (x as Record<string, unknown>) : {};

/** AAAA-MM-GG di un giorno che esiste davvero. */
export function dataValida(x: unknown): x is string {
  if (typeof x !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(x)) return false;
  const d = new Date(`${x}T00:00:00Z`);
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === x;
}

const soloDate = (x: unknown): Record<string, string> =>
  Object.fromEntries(Object.entries(oggetto(x)).filter((e): e is [string, string] => dataValida(e[1])));

/**
 * Tiene solo ciò che ha la forma giusta: i dati possono venire da una versione vecchia del sito o da un file scelto dall'utente.
 * Le voci fatte erano un elenco senza data: valgono come fatte oggi.
 */
export function ripulisci(grezzi: unknown, oggi: string): Dati {
  const g = oggetto(grezzi);
  const p = oggetto(g.profilo);
  const profilo: Profilo = {
    risposte: Object.fromEntries(
      Object.entries(oggetto(p.risposte)).filter((e): e is [string, boolean] => typeof e[1] === "boolean")),
  };
  if (typeof p.regione === "string") profilo.regione = p.regione;
  if (typeof p.comune === "string") profilo.comune = p.comune;
  return {
    profilo,
    fatti: Array.isArray(g.fatti)
      ? Object.fromEntries(g.fatti.filter((id) => typeof id === "string").map((id) => [id, oggi]))
      : soloDate(g.fatti),
    date: Object.fromEntries(
      Object.entries(oggetto(g.date)).map(([evento, date]) => [evento, soloDate(date)] as const).filter(([, date]) => Object.keys(date).length)),
    promemoria: soloDate(g.promemoria),
  };
}

const TIPO_COPIA = "emochefaccio";

/** Testo del file con la copia dei dati, da tenere o da portare su un altro dispositivo. */
export const creaCopia = (dati: Dati): string => JSON.stringify({ tipo: TIPO_COPIA, versione: 1, dati }, null, 2);

/** Legge una copia; null se il file non è una copia fatta da questo sito. */
export function leggiCopia(testo: string, oggi: string): Dati | null {
  try {
    const copia = oggetto(JSON.parse(testo));
    return copia.tipo === TIPO_COPIA ? ripulisci(copia.dati, oggi) : null;
  } catch {
    return null;
  }
}

function leggi(chiave: string): unknown {
  try {
    return JSON.parse(localStorage.getItem(chiave) ?? "null");
  } catch {
    return null;
  }
}

export const carica = (oggi: string): Dati =>
  ripulisci(Object.fromEntries(Object.entries(CHIAVI).map(([nome, chiave]) => [nome, leggi(chiave)])), oggi);

export function salva(dati: Dati): void {
  try {
    for (const [nome, chiave] of Object.entries(CHIAVI)) localStorage.setItem(chiave, JSON.stringify(dati[nome as keyof Dati]));
  } catch {
    // archiviazione non disponibile (navigazione privata, quota piena): il sito funziona lo stesso
  }
}

export function cancellaTutto(): void {
  try {
    for (const chiave of Object.values(CHIAVI)) localStorage.removeItem(chiave);
  } catch {
    /* niente da fare */
  }
}
