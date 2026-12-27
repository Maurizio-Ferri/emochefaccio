import type {
  Catalogo, ComuneElenco, Condizione, DataEvento, DateEventi, DatePromemoria, Domanda, ElencoComuni, Evento, Fase, Fatti, FileLocale,
  Fonte, GruppoDomande, Profilo, Scadenza, Voce, VoceRisolta,
} from "./types";

/** Domande da mostrare, date le risposte già date. */
export function domandeVisibili(domande: Domanda[], risposte: Profilo["risposte"]): Domanda[] {
  const attivi = flagAttivi(domande, risposte);
  return domande.filter((d) => (d.mostra_se ?? []).every((f) => attivi.has(f)));
}

/** Flag veri, ignorando le risposte a domande che ora sono nascoste e quelle incompatibili con una precedente. */
export function flagAttivi(domande: Domanda[], risposte: Profilo["risposte"]): Set<string> {
  const attivi = new Set<string>();
  const esclusi = new Set<string>();
  // le domande sono ordinate: una domanda dipende solo da quelle precedenti
  for (const d of domande) {
    const visibile = (d.mostra_se ?? []).every((f) => attivi.has(f));
    if (!visibile || risposte[d.id] !== true || esclusi.has(d.id)) continue;
    attivi.add(d.id);
    for (const e of d.esclude ?? []) esclusi.add(e);
  }
  return attivi;
}

/** Nuove risposte dopo aver toccato una domanda: un sì toglie il sì alle domande incompatibili. */
export function rispondi(domande: Domanda[], risposte: Profilo["risposte"], id: string, valore: boolean): Profilo["risposte"] {
  const nuove = { ...risposte, [id]: valore };
  if (!valore) return nuove;
  const incompatibili = domande.filter((d) => d.id === id || d.esclude?.includes(id))
    .flatMap((d) => (d.id === id ? d.esclude ?? [] : [d.id]));
  for (const altra of incompatibili) if (nuove[altra]) nuove[altra] = false;
  return nuove;
}

/** Chi conferma un gruppo ha guardato tutte le sue domande: quelle non selezionate diventano un no. */
export function confermaGruppo(domande: Domanda[], risposte: Profilo["risposte"], gruppo: string): Profilo["risposte"] {
  const nuove = { ...risposte };
  for (const d of domandeVisibili(domande, risposte)) if (d.gruppo === gruppo) nuove[d.id] ??= false;
  return nuove;
}

/** Gruppi con almeno una domanda visibile senza risposta. */
export function gruppiDaCompletare(catalogo: Catalogo, risposte: Profilo["risposte"]): GruppoDomande[] {
  const mancanti = new Set(domandeVisibili(catalogo.domande, risposte).filter((d) => risposte[d.id] === undefined).map((d) => d.gruppo));
  return catalogo.gruppi.filter((g) => mancanti.has(g.id));
}

function soddisfatta(c: Condizione, attivi: Set<string>, vero = (f: string) => attivi.has(f)): boolean {
  if (typeof c === "string") return vero(c);
  return "non" in c ? !attivi.has(c.non) : c.uno_di.some(vero);
}

function localiPerProfilo(catalogo: Catalogo, profilo: Profilo): FileLocale[] {
  const regione = catalogo.locale.regioni.find((r) => r.id === profilo.regione);
  const comune = catalogo.locale.comuni.find((c) => c.id === profilo.comune && c.regione === profilo.regione);
  // dal meno al più specifico: il comune vince sulla regione
  return [regione, comune].filter((x): x is FileLocale => Boolean(x));
}

/** Applica alla voce generica gli override della regione e del comune dell'utente. */
export function risolviVoce(voce: Voce, catalogo: Catalogo, profilo: Profilo): VoceRisolta {
  const risolta: VoceRisolta = { ...voce, fonti: [...voce.fonti], note_locali: [], dettaglio_locale_mancante: false };
  const livelliCoperti = new Set<string>();

  for (const locale of localiPerProfilo(catalogo, profilo)) {
    const ov = locale.override.find((o) => o.voce === voce.id);
    if (!ov) continue;
    livelliCoperti.add(locale.livello === "regione" ? "regionale" : "comunale");
    if (ov.ente) risolta.ente = ov.ente;
    if (ov.nota_locale) risolta.note_locali.push({ luogo: locale.nome, testo: ov.nota_locale.trim() });
    // le fonti locali vengono prima: sono le più utili per agire
    if (ov.fonti) risolta.fonti = [...ov.fonti, ...risolta.fonti];
  }

  if (voce.livello_territoriale !== "nazionale") {
    risolta.dettaglio_locale_mancante = !livelliCoperti.has(voce.livello_territoriale);
  }
  return risolta;
}

export interface Situazione {
  devi: VoceRisolta[];
  puoi: VoceRisolta[];
  /** diritti che valgono per tutti (`quando: []`): strumenti di base come SPID o ISEE */
  strumenti: VoceRisolta[];
}

/** Voci attive per il profilo: quelle con `quando` i cui flag sono tutti veri. */
export function situazione(catalogo: Catalogo, profilo: Profilo): Situazione {
  const attivi = flagAttivi(catalogo.domande, profilo.risposte);
  const voci = catalogo.voci
    .filter((v) => v.quando !== undefined && v.quando.every((c) => soddisfatta(c, attivi)))
    .map((v) => risolviVoce(v, catalogo, profilo));
  const perTutti = (v: VoceRisolta) => v.quando!.length === 0;
  return {
    devi: voci.filter((v) => v.tipo === "dovere"),
    puoi: voci.filter((v) => v.tipo === "diritto" && !perTutti(v)),
    strumenti: voci.filter((v) => v.tipo === "diritto" && perTutti(v)),
  };
}

/** Eventi che possono interessare a chi ha questo profilo, prima quelli legati a più risposte. */
export function eventiSuggeriti(catalogo: Catalogo, profilo: Profilo): Evento[] {
  const attivi = flagAttivi(catalogo.domande, profilo.risposte);
  const punti = (e: Evento) => (e.interessa_a ?? []).filter((f) => attivi.has(f)).length;
  return catalogo.eventi.filter((e) => punti(e) > 0).sort((a, b) => punti(b) - punti(a));
}

/** Eventi in cui compare una voce. */
export function eventiDellaVoce(catalogo: Catalogo, id: string): Evento[] {
  return catalogo.eventi.filter((e) => FASI.some((f) => e.fasi[f]?.includes(id)));
}

export const FASI: Fase[] = ["prima", "durante", "dopo"];

/** Voci di un evento, divise per fase e risolte sul luogo dell'utente. */
export function vociEvento(catalogo: Catalogo, evento: Evento, profilo: Profilo): Partial<Record<Fase, VoceRisolta[]>> {
  const perId = new Map(catalogo.voci.map((v) => [v.id, v]));
  const risultato: Partial<Record<Fase, VoceRisolta[]>> = {};
  for (const fase of FASI) {
    const ids = evento.fasi[fase];
    if (!ids) continue;
    risultato[fase] = ids.map((id) => risolviVoce(perId.get(id)!, catalogo, profilo));
  }
  return risultato;
}

// --- ricerca ---

const normalizza = (s: string) => s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
const inParole = (s: string) => normalizza(s).split(/[^a-z0-9]+/).filter(Boolean);

/** Parole che non dicono cosa si cerca: «ho perso il lavoro» cerca «perso» e «lavoro». */
const PAROLE_VUOTE = new Set(
  ("a ad al alla alle ai agli allo che chi ci come con cosa da dal dalla dei del della delle devo di e ed fare faccio gli ha ho i il in io " +
    "l la le lo ma mi mia mie mio miei nel nella non o per posso quando se si sono sta sto su sul sulla tra un una uno vorrei voglio").split(" "),
);

function paroleCercate(testo: string): string[] {
  const tutte = inParole(testo);
  const utili = tutte.filter((p) => !PAROLE_VUOTE.has(p));
  return utili.length ? utili : tutte;
}

/** «macchin» trova «macchina»; «multe» trova «multa», ma «bollo» non trova «bolletta». */
function corrisponde(parola: string, cercata: string): boolean {
  if (parola.startsWith(cercata)) return true;
  return cercata.length >= 5 && /[aeiou]$/.test(cercata) && parola.length <= cercata.length + 1 && parola.startsWith(cercata.slice(0, -1));
}

/** Tutte le parole cercate devono comparire; vale di più se compaiono nei campi con peso alto. 0 = non trovato. */
function punteggio(cercate: string[], campi: [testo: string, peso: number][]): number {
  const indice = campi.map(([testo, peso]) => ({ parole: inParole(testo), peso }));
  let totale = 0;
  for (const c of cercate) {
    const migliore = Math.max(0, ...indice.filter((i) => i.parole.some((p) => corrisponde(p, c))).map((i) => i.peso));
    if (!migliore) return 0;
    totale += migliore;
  }
  return totale;
}

function ordinaPerPunti<T>(elementi: T[], punti: (e: T) => number): T[] {
  return elementi.map((e) => ({ e, p: punti(e) })).filter((x) => x.p > 0).sort((a, b) => b.p - a.p).map((x) => x.e);
}

/**
 * Eventi che contengono tutte le parole cercate, senza badare ad accenti e maiuscole, i più pertinenti per primi.
 * Si cerca nel titolo, nei sinonimi, nella descrizione, nella categoria e nei titoli delle voci dell'evento.
 */
export function cercaEventi(catalogo: Catalogo, testo: string, etichetteCategoria: Record<string, string> = {}): Evento[] {
  const cercate = paroleCercate(testo);
  if (!cercate.length) return catalogo.eventi;
  return ordinaPerPunti(catalogo.eventi, (e) => punteggio(cercate, [
    [e.titolo, 4],
    [(e.parole ?? []).join(" "), 4],
    [e.descrizione, 2],
    [etichetteCategoria[e.categoria] ?? e.categoria, 2],
    [vociDellEvento(catalogo, e).flatMap((v) => [v.titolo, ...(v.parole ?? [])]).join(" "), 1],
  ]));
}

/** Voci che contengono tutte le parole cercate, le più pertinenti per prime. Senza testo, nessuna. */
export function cercaVoci(catalogo: Catalogo, testo: string): Voce[] {
  const cercate = paroleCercate(testo);
  if (!cercate.length) return [];
  return ordinaPerPunti(catalogo.voci, (v) => punteggio(cercate, [
    [v.titolo, 4],
    [(v.parole ?? []).join(" "), 4],
    [v.descrizione, 1],
    [v.ente, 1],
  ]));
}

export interface ComuneTrovato {
  id: string;
  nome: string;
  regione: { id: string; nome: string };
}

/** Comuni di tutta Italia il cui nome contiene le parole cercate: prima il nome esatto, poi quelli che cominciano così. */
export function cercaComuni(catalogo: Catalogo, elenco: ElencoComuni, testo: string, massimo = 8): ComuneTrovato[] {
  const cercate = inParole(testo);
  if (!cercate.length || cercate.join("").length < 2) return [];
  const intero = cercate.join(" ");
  const trovati: (ComuneTrovato & { ordine: number })[] = [];
  for (const regione of catalogo.regioni) {
    for (const [id, nome] of elenco[regione.id] ?? []) {
      const parole = inParole(nome);
      if (!cercate.every((c) => parole.some((p) => p.startsWith(c)))) continue;
      const unito = parole.join(" ");
      trovati.push({ id, nome, regione, ordine: unito === intero ? 0 : unito.startsWith(intero) ? 1 : 2 });
    }
  }
  return trovati
    .sort((a, b) => a.ordine - b.ordine || a.nome.localeCompare(b.nome, "it"))
    .slice(0, massimo)
    .map(({ id, nome, regione }) => ({ id, nome, regione }));
}

/** Il comune del profilo nell'elenco ufficiale, se c'è. */
export function comuneDelProfilo(elenco: ElencoComuni, profilo: Profilo): ComuneElenco | undefined {
  if (!profilo.regione || !profilo.comune) return undefined;
  return elenco[profilo.regione]?.find(([id]) => id === profilo.comune);
}

// --- scadenze e calendario ---

const MESI = ["gennaio", "febbraio", "marzo", "aprile", "maggio", "giugno", "luglio", "agosto", "settembre", "ottobre", "novembre", "dicembre"];

/**
 * Scadenze da mostrare per una voce. In bozza nessuna: giorni e date non sono ancora controllati sulla fonte.
 * Quelle contate da una data (`dal`) valgono solo dentro un evento che chiede quella data.
 */
export function scadenzeVisibili(voce: Voce, evento?: Evento): Scadenza[] {
  if (voce.maturita === "bozza") return [];
  const date = new Set((evento?.date ?? []).map((d) => d.id));
  return (voce.scadenze ?? []).filter((s) => s.ogni_anno !== undefined || date.has(s.dal!));
}

/** «ogni anno entro il 16 giugno», «entro 10 giorni dalla nascita» */
export function descriviScadenza(s: Scadenza, evento?: Evento): string {
  if (s.ogni_anno) {
    const [mese, giorno] = s.ogni_anno.split("-").map(Number);
    const articolo = giorno === 8 || giorno === 11 ? "l'" : "il ";
    return `ogni anno entro ${articolo}${giorno === 1 ? "1°" : giorno} ${MESI[mese - 1]}`;
  }
  const quanti = s.giorni !== undefined
    ? `${s.giorni} ${s.giorni === 1 ? "giorno" : "giorni"}`
    : `${s.mesi} ${s.mesi === 1 ? "mese" : "mesi"}`;
  const riferimento = evento?.date?.find((d) => d.id === s.dal)?.riferimento;
  return riferimento ? `entro ${quanti} ${riferimento}` : `entro ${quanti}`;
}

function daIso(data: string): Date {
  const [anno, mese, giorno] = data.split("-").map(Number);
  return new Date(Date.UTC(anno, mese - 1, giorno));
}

/** Aggiunge giorni o mesi a una data AAAA-MM-GG. Con i mesi si resta nel mese giusto: 31 gennaio + 1 mese = fine febbraio. */
export function aggiungi(data: string, { giorni = 0, mesi = 0 }: { giorni?: number; mesi?: number }): string {
  const d = daIso(data);
  if (mesi) {
    const giorno = d.getUTCDate();
    d.setUTCDate(1);
    d.setUTCMonth(d.getUTCMonth() + mesi);
    const ultimo = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, 0)).getUTCDate();
    d.setUTCDate(Math.min(giorno, ultimo));
  }
  d.setUTCDate(d.getUTCDate() + giorni);
  return d.toISOString().slice(0, 10);
}

/** Prossima ricorrenza di una data annuale (MM-GG), oggi compreso. */
function prossimaRicorrenza(meseGiorno: string, oggi: string): string {
  const anno = Number(oggi.slice(0, 4));
  const questAnno = `${anno}-${meseGiorno}`;
  return questAnno >= oggi ? questAnno : `${anno + 1}-${meseGiorno}`;
}

function vociDellEvento(catalogo: Catalogo, evento: Evento): Voce[] {
  const perId = new Map(catalogo.voci.map((v) => [v.id, v]));
  return FASI.flatMap((f) => evento.fasi[f] ?? []).map((id) => perId.get(id)!);
}

/** Le date da chiedere all'utente: solo quelle da cui si conta almeno una scadenza visibile. */
export function dateRichieste(catalogo: Catalogo, evento: Evento): DataEvento[] {
  const usate = new Set(vociDellEvento(catalogo, evento).flatMap((v) => scadenzeVisibili(v, evento).map((s) => s.dal)));
  return (evento.date ?? []).filter((d) => usate.has(d.id));
}

export interface ScadenzaCalcolata {
  /** stabile tra un export e l'altro: reimportando, il calendario aggiorna invece di duplicare */
  uid: string;
  voceId: string;
  data: string;
  /** il giorno da cui si conta (nascita, rogito…), se la scadenza dipende da un evento */
  inizio?: string;
  titolo: string;
  voce: string;
  annuale: boolean;
  /** la norma o la pagina che fissa la scadenza; manca nei promemoria, dove la data la dà l'utente */
  fonte?: Fonte;
}

/**
 * Scadenze visibili dell'evento con la loro data, in ordine.
 * Quelle contate da una data che l'utente non ha ancora indicato restano fuori.
 */
export function scadenzeEvento(catalogo: Catalogo, evento: Evento, dateUtente: Record<string, string>, oggi: string): ScadenzaCalcolata[] {
  const risultato: ScadenzaCalcolata[] = [];
  for (const voce of vociDellEvento(catalogo, evento)) {
    for (const s of scadenzeVisibili(voce, evento)) {
      const inizio = s.dal && dateUtente[s.dal];
      const data = s.ogni_anno ? prossimaRicorrenza(s.ogni_anno, oggi) : inizio ? aggiungi(inizio, s) : null;
      if (!data) continue;
      risultato.push({
        uid: `${evento.id}-${voce.id}-${voce.scadenze!.indexOf(s)}`,
        voceId: voce.id,
        data,
        ...(inizio ? { inizio } : {}),
        titolo: s.titolo,
        voce: voce.titolo,
        annuale: s.ogni_anno !== undefined,
        fonte: s.fonte,
      });
    }
  }
  return risultato.sort((a, b) => a.data.localeCompare(b.data));
}

/**
 * Una voce segnata come fatta resta fatta, tranne quando si ripete ogni anno:
 * passate tutte le sue scadenze annuali dopo quel giorno, torna da fare. Se una scadenza dice da quando
 * si può rifare (`si_apre`), conta quel giorno: chi ha fatto la voce prima non ha coperto la scadenza seguente.
 */
export function ancoraFatta(voce: Voce, fattaIl: string | undefined, oggi: string): boolean {
  if (!fattaIl) return false;
  const annuali = scadenzeVisibili(voce).filter((s) => s.ogni_anno);
  return !annuali.length || annuali.some((s) => s.si_apre
    ? oggi < prossimaRicorrenza(s.si_apre, aggiungi(fattaIl, { giorni: 1 }))
    : oggi <= prossimaRicorrenza(s.ogni_anno!, fattaIl));
}

/** Voci con un promemoria personale, tranne quelle che le risposte escludono (chi non ha la patente non la rinnova). */
export function vociConPromemoria(catalogo: Catalogo, profilo: Profilo): Voce[] {
  const attivi = flagAttivi(catalogo.domande, profilo.risposte);
  const possibile = (f: string) => attivi.has(f) || profilo.risposte[f] === undefined;
  return catalogo.voci.filter((v) => v.promemoria &&
    (v.quando ?? []).every((c) => soddisfatta(c, attivi, possibile)));
}

/**
 * Tutte le scadenze dell'utente, in ordine di data: quelle annuali delle voci che lo riguardano,
 * quelle degli eventi di cui ha indicato una data e i suoi promemoria. Le voci già fatte restano fuori.
 */
export function scadenzePersonali(
  catalogo: Catalogo, profilo: Profilo, dateEventi: DateEventi, promemoria: DatePromemoria, fatti: Fatti, oggi: string,
): ScadenzaCalcolata[] {
  const s = situazione(catalogo, profilo);
  // gli strumenti valgono per tutti, ma non tutti li usano: le loro scadenze sarebbero rumore
  const annuali = [...s.devi, ...s.puoi].flatMap((voce) =>
    scadenzeVisibili(voce).map((sc): ScadenzaCalcolata => ({
      uid: `lista-${voce.id}-${voce.scadenze!.indexOf(sc)}`, voceId: voce.id, data: prossimaRicorrenza(sc.ogni_anno!, oggi),
      titolo: sc.titolo, voce: voce.titolo, annuale: true, fonte: sc.fonte,
    })));
  const degliEventi = catalogo.eventi
    .filter((e) => Object.keys(dateEventi[e.id] ?? {}).length > 0)
    .flatMap((e) => scadenzeEvento(catalogo, e, dateEventi[e.id], oggi));

  const perId = new Map(catalogo.voci.map((v) => [v.id, v]));
  const viste = new Set<string>();
  const daFare = [...annuali, ...degliEventi].filter((x) => {
    // la stessa scadenza può arrivare dal profilo e da un evento
    const chiave = `${x.voceId}|${x.titolo}|${x.data}`;
    if (viste.has(chiave)) return false;
    viste.add(chiave);
    // una scadenza contata da un evento vale una volta sola: è a posto se la voce è stata fatta da quel giorno in poi;
    // se è stata fatta prima, riguardava un'altra volta (il primo figlio, la casa di prima)
    const fattaIl = fatti[x.voceId];
    if (fattaIl && x.inizio) return fattaIl < x.inizio;
    return !ancoraFatta(perId.get(x.voceId)!, fattaIl, oggi);
  });
  const miei = vociConPromemoria(catalogo, profilo).filter((v) => promemoria[v.id]).map((v): ScadenzaCalcolata => ({
    uid: `promemoria-${v.id}`, voceId: v.id, data: promemoria[v.id], titolo: v.promemoria!.titolo, voce: v.titolo, annuale: false,
  }));
  return [...daFare, ...miei].sort((a, b) => a.data.localeCompare(b.data));
}

/** Prima le voci da fare con una scadenza, dalla più vicina; poi le altre nell'ordine del catalogo; in fondo le fatte. */
export function ordinaPerUrgenza<T extends Voce>(voci: T[], scadenze: ScadenzaCalcolata[], fatti: Fatti, oggi: string): T[] {
  const prossima = new Map<string, string>();
  for (const s of scadenze) if (!prossima.has(s.voceId)) prossima.set(s.voceId, s.data);
  const chiave = (v: T) => (ancoraFatta(v, fatti[v.id], oggi) ? "2" : prossima.has(v.id) ? `0${prossima.get(v.id)}` : "1");
  return [...voci].sort((a, b) => chiave(a).localeCompare(chiave(b)));
}

/** Giorni da una data all'altra (AAAA-MM-GG): negativi se la seconda è già passata. */
export function giorniTra(da: string, a: string): number {
  return Math.round((daIso(a).getTime() - daIso(da).getTime()) / 86_400_000);
}

const testoIcs = (t: string) => t.replace(/\\/g, "\\\\").replace(/;/g, "\\;").replace(/,/g, "\\,").replace(/\r?\n/g, "\\n");

/** Spezza le righe oltre i 75 byte, come chiede RFC 5545: la continuazione comincia con uno spazio. */
function piega(riga: string): string {
  const byte = (t: string) => new TextEncoder().encode(t).length;
  const parti: string[] = [];
  let corrente = "";
  for (const c of riga) {
    if (byte(corrente + c) > 75) {
      parti.push(corrente);
      corrente = " ";
    }
    corrente += c;
  }
  parti.push(corrente);
  return parti.join("\r\n");
}

/** File .ics con un evento di un giorno per scadenza e un avviso una settimana prima, alle 9; quelle annuali si ripetono ogni anno. */
export function calendarioIcs(scadenze: ScadenzaCalcolata[], adesso: Date): string {
  const timbro = adesso.toISOString().replace(/[-:]/g, "").slice(0, 15) + "Z";
  const giorno = (data: string) => data.replace(/-/g, "");
  const righe = ["BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//E mo' che faccio?//IT", "CALSCALE:GREGORIAN"];
  for (const s of scadenze) {
    righe.push(
      "BEGIN:VEVENT",
      `UID:${s.uid}@emochefaccio`,
      `DTSTAMP:${timbro}`,
      `DTSTART;VALUE=DATE:${giorno(s.data)}`,
      `DTEND;VALUE=DATE:${giorno(aggiungi(s.data, { giorni: 1 }))}`,
      ...(s.annuale ? ["RRULE:FREQ=YEARLY"] : []),
      `SUMMARY:${testoIcs(s.titolo)}`,
      `DESCRIPTION:${testoIcs(s.fonte ? `${s.voce}. Verifica sulla fonte: ${s.fonte.titolo}.` : `${s.voce}. Data indicata da te.`)}`,
      ...(s.fonte ? [`URL:${s.fonte.url}`] : []),
      "BEGIN:VALARM",
      "ACTION:DISPLAY",
      `DESCRIPTION:${testoIcs(s.titolo)}`,
      "TRIGGER:-P6DT15H",
      "END:VALARM",
      "END:VEVENT",
    );
  }
  righe.push("END:VCALENDAR");
  return righe.map(piega).join("\r\n") + "\r\n";
}
