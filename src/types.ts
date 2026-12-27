export type TipoVoce = "dovere" | "diritto";
/** `controllata`: fonti ricontrollate da un controllo automatico (AI); `verificata` e `completa` le assegna una persona. */
export type Maturita = "bozza" | "controllata" | "verificata" | "completa";
export type Fase = "prima" | "durante" | "dopo";

export interface Fonte {
  titolo: string;
  url: string;
}

/** Una scadenza fissa ogni anno (`ogni_anno`, MM-GG) oppure contata da una data chiesta dall'evento (`dal`). */
export interface Scadenza {
  titolo: string;
  ogni_anno?: string;
  /** MM-GG: da quando si può fare, ogni anno, per la scadenza che segue. Solo con `ogni_anno`. */
  si_apre?: string;
  dal?: string;
  giorni?: number;
  mesi?: number;
  fonte: Fonte;
}

/** Un flag del profilo, oppure un gruppo di flag di cui ne basta uno. */
export type Condizione = string | { uno_di: string[] } | { non: string };

/** Data che l'utente legge sul proprio documento (es. la scadenza della patente): il sito gliela ricorda. */
export interface Promemoria {
  /** etichetta del campo, es. «Scadenza della patente» */
  domanda: string;
  /** titolo nella lista delle scadenze e nel calendario, es. «Rinnova la patente» */
  titolo: string;
}

export interface Voce {
  id: string;
  titolo: string;
  tipo: TipoVoce;
  descrizione: string;
  passi?: string[];
  ente: string;
  livello_territoriale: "nazionale" | "regionale" | "comunale";
  /** condizioni tutte vere perché la voce compaia ne "La mia lista" */
  quando?: Condizione[];
  /** sinonimi e parole comuni con cui la gente cerca la voce */
  parole?: string[];
  fonti: Fonte[];
  scadenze?: Scadenza[];
  promemoria?: Promemoria;
  controllato_il?: string | null;
  verificato_il?: string | null;
  maturita: Maturita;
}

export interface DataEvento {
  id: string;
  /** etichetta del campo, es. «Data di nascita» */
  domanda: string;
  /** es. «dalla nascita», come in «entro 10 giorni dalla nascita» */
  riferimento: string;
}

export interface Evento {
  id: string;
  titolo: string;
  categoria: string;
  descrizione: string;
  fasi: Partial<Record<Fase, string[]>>;
  date?: DataEvento[];
  parole?: string[];
  /** flag del profilo per cui l'evento viene suggerito: ne basta uno */
  interessa_a?: string[];
}

export interface GruppoDomande {
  id: string;
  titolo: string;
}

export interface Domanda {
  id: string;
  /** id del gruppo: ogni gruppo è una pagina del questionario */
  gruppo: string;
  /** affermazione in prima persona, da selezionare se vale per sé */
  testo: string;
  aiuto?: string;
  mostra_se?: string[];
  /** domande incompatibili: rispondere sì a questa toglie il sì a quelle */
  esclude?: string[];
}

export interface OverrideVoce {
  voce: string;
  ente?: string;
  nota_locale?: string;
  fonti?: Fonte[];
  verificato_il?: string | null;
}

export interface FileLocale {
  livello: "regione" | "comune";
  id: string;
  nome: string;
  regione?: string;
  override: OverrideVoce[];
}

/** Un comune dell'elenco ISTAT: id, nome e sito istituzionale (da IndicePA) se noto. */
export type ComuneElenco = [id: string, nome: string, sito?: string];
/** Comuni per regione */
export type ElencoComuni = Record<string, ComuneElenco[]>;

export interface Catalogo {
  generato_il: string;
  /** voci poco conosciute mostrate a chi apre il sito per la prima volta */
  in_evidenza: string[];
  gruppi: GruppoDomande[];
  domande: Domanda[];
  regioni: { id: string; nome: string }[];
  voci: Voce[];
  eventi: Evento[];
  locale: { regioni: FileLocale[]; comuni: FileLocale[] };
}

/** Date indicate dall'utente, per evento: { "nascita-figlio": { nascita: "2026-11-03" } } */
export type DateEventi = Record<string, Record<string, string>>;

/** Voci segnate come fatte, con il giorno: { "isee": "2027-01-10" } */
export type Fatti = Record<string, string>;

/** Date dei promemoria personali, per voce: { "rinnovo-patente": "2028-04-02" } */
export type DatePromemoria = Record<string, string>;

export interface Profilo {
  risposte: Record<string, boolean>;
  regione?: string;
  comune?: string;
}

export interface NotaLocale {
  luogo: string;
  testo: string;
}

export interface VoceRisolta extends Voce {
  note_locali: NotaLocale[];
  /** true se la voce dipende dal territorio ma per il luogo dell'utente non abbiamo ancora dettagli */
  dettaglio_locale_mancante: boolean;
}
