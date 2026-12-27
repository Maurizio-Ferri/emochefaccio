import { describe, expect, it } from "vitest";
import catalogoJson from "./generated/catalogo.json";
import comuniJson from "./generated/comuni.json";
import type { Catalogo, ElencoComuni, Evento, Voce } from "./types";
import {
  aggiungi, ancoraFatta, calendarioIcs, cercaComuni, cercaEventi, cercaVoci, comuneDelProfilo, confermaGruppo, dateRichieste,
  descriviScadenza, domandeVisibili, eventiDellaVoce, eventiSuggeriti, flagAttivi, giorniTra, gruppiDaCompletare, ordinaPerUrgenza, rispondi,
  scadenzeEvento, scadenzePersonali, scadenzeVisibili, situazione, vociConPromemoria, vociEvento,
} from "./engine";

const catalogo = catalogoJson as Catalogo;
const elencoComuni = comuniJson as unknown as ElencoComuni;
const ids = (vs: { id: string }[]) => vs.map((v) => v.id);

describe("domande", () => {
  it("nasconde le domande che dipendono da risposte negative", () => {
    const visibili = domandeVisibili(catalogo.domande, { occupa_immobile: false });
    expect(ids(visibili)).not.toContain("in_affitto");
  });

  it("ignora le risposte a domande ora nascoste", () => {
    const attivi = flagAttivi(catalogo.domande, { occupa_immobile: false, in_affitto: true });
    expect(attivi.has("in_affitto")).toBe(false);
  });
});

describe("questionario", () => {
  it("affitto e proprietà della stessa casa si escludono, in entrambi i versi", () => {
    const affitto = rispondi(catalogo.domande, { occupa_immobile: true, proprietario_abitazione: true }, "in_affitto", true);
    expect(affitto).toMatchObject({ in_affitto: true, proprietario_abitazione: false });
    const proprieta = rispondi(catalogo.domande, affitto, "proprietario_abitazione", true);
    expect(proprieta).toMatchObject({ in_affitto: false, proprietario_abitazione: true });
    expect(rispondi(catalogo.domande, affitto, "in_affitto", false)).toMatchObject({ in_affitto: false, proprietario_abitazione: false });
  });

  it("chi vive in una casa in prestito non è né in affitto né proprietario", () => {
    const base = { occupa_immobile: true };
    for (const altra of ["in_affitto", "proprietario_abitazione"]) {
      expect(rispondi(catalogo.domande, { ...base, [altra]: true }, "in_comodato", true)).toMatchObject({ in_comodato: true, [altra]: false });
      expect(rispondi(catalogo.domande, { ...base, in_comodato: true }, altra, true)).toMatchObject({ in_comodato: false, [altra]: true });
    }
  });

  it("matrimonio e convivenza senza matrimonio si escludono, in entrambi i versi", () => {
    expect(rispondi(catalogo.domande, { convive: true }, "sposato", true)).toMatchObject({ sposato: true, convive: false });
    expect(rispondi(catalogo.domande, { sposato: true }, "convive", true)).toMatchObject({ sposato: false, convive: true });
  });

  it("con risposte vecchie incompatibili vale la prima", () => {
    const attivi = flagAttivi(catalogo.domande, { occupa_immobile: true, in_affitto: true, proprietario_abitazione: true, ha_mutuo: true });
    expect(attivi.has("in_affitto")).toBe(true);
    expect(attivi.has("proprietario_abitazione")).toBe(false);
    expect(attivi.has("ha_mutuo")).toBe(false);
  });

  it("confermare un gruppo trasforma in no le domande visibili lasciate vuote", () => {
    const risposte = confermaGruppo(catalogo.domande, { occupa_immobile: true }, "casa");
    expect(risposte).toMatchObject({ occupa_immobile: true, in_affitto: false, possiede_altri_immobili: false });
    // nascosta: chi non è proprietario non ha visto la domanda sul mutuo
    expect(risposte).not.toHaveProperty("ha_mutuo");
    expect(risposte).not.toHaveProperty("lavoratore_dipendente");
  });

  it("dice quali gruppi restano da completare", () => {
    expect(gruppiDaCompletare(catalogo, {}).map((g) => g.id)).toEqual(catalogo.gruppi.map((g) => g.id));
    const senzaCasa = confermaGruppo(catalogo.domande, {}, "casa");
    expect(gruppiDaCompletare(catalogo, senzaCasa).map((g) => g.id)).not.toContain("casa");
  });

  it("ogni gruppo ha almeno una domanda", () => {
    for (const g of catalogo.gruppi) expect(catalogo.domande.some((d) => d.gruppo === g.id)).toBe(true);
  });
});

describe("la mia situazione", () => {
  it("una condizione { non } spegne la voce e il suo promemoria solo quando la risposta è sì", () => {
    const patente = catalogo.voci.find((v) => v.id === "rinnovo-patente")!;
    const finto: Catalogo = { ...catalogo, voci: [{ ...patente, quando: [{ non: "ha_patente" }] }] };
    const visibile = (risposte: Record<string, boolean>) => {
      const s = situazione(finto, { risposte });
      return [[...s.devi, ...s.puoi].length, vociConPromemoria(finto, { risposte }).length];
    };
    expect(visibile({})).toEqual([1, 1]);
    expect(visibile({ ha_patente: false })).toEqual([1, 1]);
    expect(visibile({ ha_patente: true })).toEqual([0, 0]);
  });

  it("fa emergere i diritti di chi ha figli, assiste qualcuno o ha perso il lavoro", () => {
    const puoi = (risposte: Record<string, boolean>) => ids(situazione(catalogo, { risposte }).puoi);
    expect(puoi({ ha_figli: true })).toContain("assegno-unico");
    expect(puoi({ figlio_in_arrivo: true })).toEqual(expect.arrayContaining(["assegno-unico", "bonus-nuovi-nati"]));
    expect(puoi({ ha_perso_lavoro: true })).toContain("naspi");
    // l'esenzione dal ticket non è solo per chi è malato
    for (const flag of ["malattia_invalidita", "ha_perso_lavoro", "figlio_in_arrivo"]) expect(puoi({ [flag]: true })).toContain("esenzione-ticket");
    expect(puoi({ vive_fuori_sede: true })).toContain("voto-fuori-sede");
    // i permessi sono per chi lavora come dipendente
    expect(puoi({ assiste_familiare: true })).not.toContain("permessi-legge-104");
    expect(puoi({ assiste_familiare: true, lavoratore_dipendente: true })).toContain("permessi-legge-104");
  });

  it("il contratto d'affitto va registrato anche da chi affitta la sua casa a qualcuno", () => {
    const s = situazione(catalogo, { risposte: { possiede_altri_immobili: true, affitta_immobile: true } });
    expect(ids(s.devi)).toContain("registrazione-contratto-affitto");
    expect(ids(s.puoi)).toContain("cedolare-secca");
  });

  it("chi è sposato e lavora come dipendente scopre le detrazioni per i familiari a carico", () => {
    const puoi = (risposte: Record<string, boolean>) => ids(situazione(catalogo, { risposte }).puoi);
    expect(puoi({ sposato: true, lavoratore_dipendente: true })).toContain("detrazioni-familiari-carico");
    expect(puoi({ ha_figli: true, lavoratore_dipendente: true })).toContain("detrazioni-familiari-carico");
    expect(puoi({ sposato: true })).not.toContain("detrazioni-familiari-carico");
    expect(puoi({ sposato: true })).not.toContain("convivenza-di-fatto");
  });

  it("chi non ha la TV trova come evitare il canone, al posto del canone da pagare", () => {
    const casa = { occupa_immobile: true };
    const con = situazione(catalogo, { risposte: casa });
    expect(ids(con.devi)).toContain("canone-rai");
    expect(ids(con.puoi)).not.toContain("canone-senza-tv");
    const senza = situazione(catalogo, { risposte: { ...casa, senza_tv: true } });
    expect(ids(senza.devi)).not.toContain("canone-rai");
    expect(ids(senza.puoi)).toContain("canone-senza-tv");
  });

  it("chi vive in comodato vede le voci della casa e del comodato, non quelle di affitto e proprietà", () => {
    const s = situazione(catalogo, { risposte: { occupa_immobile: true, in_comodato: true } });
    expect(ids(s.devi)).toEqual(expect.arrayContaining(["registrazione-comodato", "tributo-rifiuti", "residenza-anagrafica"]));
    expect(ids(s.puoi)).toContain("riduzione-imu-comodato");
    const tutte = ids([...s.devi, ...s.puoi]);
    for (const id of ["registrazione-contratto-affitto", "detrazioni-inquilini", "imu-abitazione-principale"]) expect(tutte).not.toContain(id);
  });

  it("il comodato riguarda anche chi presta la casa", () => {
    const s = situazione(catalogo, { risposte: { possiede_altri_immobili: true, presta_immobile: true } });
    expect(ids(s.devi)).toContain("registrazione-comodato");
    expect(ids(s.puoi)).toContain("riduzione-imu-comodato");
  });

  it("suggerisce gli eventi legati alle risposte, prima quelli che c'entrano di più", () => {
    expect(eventiSuggeriti(catalogo, { risposte: {} })).toEqual([]);
    const suggeriti = eventiSuggeriti(catalogo, { risposte: { lavoratore_dipendente: true, ha_laurea: true } }).map((e) => e.id);
    expect(suggeriti[0]).toBe("costruire-pensione");
    expect(suggeriti).toContain("cambio-lavoro");
  });

  it("senza risposte mostra solo le voci valide per tutti", () => {
    const s = situazione(catalogo, { risposte: {} });
    const perTutti = catalogo.voci.filter((v) => v.quando?.length === 0);
    expect(ids(s.devi)).toEqual([]);
    expect(ids(s.puoi)).toEqual([]);
    expect(ids(s.strumenti)).toEqual(ids(perTutti));
    expect(ids(s.strumenti)).toEqual(expect.arrayContaining(["identita-digitale", "isee", "app-io"]));
  });

  it("gli strumenti per tutti restano separati dai diritti legati alle risposte", () => {
    const s = situazione(catalogo, { risposte: { occupa_immobile: true, in_affitto: true } });
    expect(ids(s.puoi)).toContain("detrazioni-inquilini");
    expect(ids(s.puoi)).not.toContain("identita-digitale");
    expect(ids(s.strumenti)).toContain("identita-digitale");
  });

  it("la patente si rinnova anche senza un veicolo intestato", () => {
    const s = situazione(catalogo, { risposte: { ha_patente: true } });
    expect(ids(s.devi)).toContain("rinnovo-patente");
    expect(ids(s.devi)).not.toContain("bollo-auto");
  });

  it("chi possiede altri immobili paga l'IMU e li dichiara, anche se vive con i genitori", () => {
    const s = situazione(catalogo, { risposte: { occupa_immobile: false, possiede_altri_immobili: true } });
    expect(ids(s.devi)).toEqual(expect.arrayContaining(["imu-altri-immobili", "redditi-immobili-dichiarazione"]));
    expect(ids(s.devi)).not.toContain("tributo-rifiuti");
  });

  it("la registrazione del contratto riguarda solo chi è in affitto", () => {
    const proprietario = situazione(catalogo, { risposte: { occupa_immobile: true, proprietario_abitazione: true } });
    expect(ids(proprietario.devi)).not.toContain("registrazione-contratto-affitto");
    const affitto = situazione(catalogo, { risposte: { occupa_immobile: true, in_affitto: true } });
    expect(ids(affitto.devi)).toContain("registrazione-contratto-affitto");
  });

  it("con un veicolo mostra bollo, RCA e revisione tra i doveri", () => {
    const s = situazione(catalogo, { risposte: { possiede_veicolo: true } });
    expect(ids(s.devi)).toEqual(expect.arrayContaining(["bollo-auto", "rca-obbligatoria", "revisione-veicolo"]));
  });

  it("le detrazioni per l'affitto richiedono casa e affitto", () => {
    const soloCasa = situazione(catalogo, { risposte: { occupa_immobile: true } });
    expect(ids(soloCasa.puoi)).not.toContain("detrazioni-inquilini");
    const affitto = situazione(catalogo, { risposte: { occupa_immobile: true, in_affitto: true } });
    expect(ids(affitto.puoi)).toContain("detrazioni-inquilini");
  });
});

describe("override locali", () => {
  const risposte = { possiede_veicolo: true, occupa_immobile: true };

  it("applica regione e comune quando sono mappati", () => {
    const s = situazione(catalogo, { risposte, regione: "emilia-romagna", comune: "reggio-nell-emilia" });
    const bollo = s.devi.find((v) => v.id === "bollo-auto")!;
    const rifiuti = s.devi.find((v) => v.id === "tributo-rifiuti")!;
    expect(bollo.ente).toBe("Regione Emilia-Romagna");
    expect(bollo.dettaglio_locale_mancante).toBe(false);
    expect(rifiuti.ente).toMatch(/Iren/);
    expect(rifiuti.note_locali[0].luogo).toBe("Reggio nell'Emilia");
    expect(rifiuti.fonti[0].url).toContain("comune.reggioemilia.it");
  });

  it("a Roma applica sia la regione Lazio sia il comune", () => {
    const s = situazione(catalogo, { risposte, regione: "lazio", comune: "roma" });
    const bollo = s.devi.find((v) => v.id === "bollo-auto")!;
    const rifiuti = s.devi.find((v) => v.id === "tributo-rifiuti")!;
    expect(bollo.ente).toBe("Regione Lazio");
    expect(rifiuti.ente).toMatch(/AMA/);
    expect(rifiuti.note_locali[0].luogo).toBe("Roma");
    expect(rifiuti.dettaglio_locale_mancante).toBe(false);
  });

  it("segnala il dettaglio mancante per un luogo non mappato", () => {
    const s = situazione(catalogo, { risposte, regione: "toscana" });
    const bollo = s.devi.find((v) => v.id === "bollo-auto")!;
    expect(bollo.ente).toBe(catalogo.voci.find((v) => v.id === "bollo-auto")!.ente);
    expect(bollo.dettaglio_locale_mancante).toBe(true);
  });

  it("ignora un comune che non appartiene alla regione scelta", () => {
    const s = situazione(catalogo, { risposte, regione: "toscana", comune: "reggio-nell-emilia" });
    const rifiuti = s.devi.find((v) => v.id === "tributo-rifiuti")!;
    expect(rifiuti.note_locali).toEqual([]);
  });
});

describe("elenco dei comuni", () => {
  it("contiene tutte le regioni del profilo e i comuni con dettagli locali", () => {
    expect(Object.keys(elencoComuni).sort()).toEqual(catalogo.regioni.map((r) => r.id).sort());
    expect(Object.values(elencoComuni).flat().length).toBeGreaterThan(7000);
    for (const c of catalogo.locale.comuni) {
      expect(elencoComuni[c.regione!].some(([id]) => id === c.id)).toBe(true);
    }
  });

  it("trova il comune del profilo, ma solo nella sua regione", () => {
    const [, nome, sito] = comuneDelProfilo(elencoComuni, { risposte: {}, regione: "emilia-romagna", comune: "reggio-nell-emilia" })!;
    expect(nome).toBe("Reggio nell'Emilia");
    expect(sito).toMatch(/^https:\/\//);
    expect(comuneDelProfilo(elencoComuni, { risposte: {}, regione: "lazio", comune: "reggio-nell-emilia" })).toBeUndefined();
    expect(comuneDelProfilo(elencoComuni, { risposte: {}, regione: "lazio" })).toBeUndefined();
  });
});

describe("ricerca", () => {
  const eventi = (t: string) => cercaEventi(catalogo, t).map((e) => e.id);
  const voci = (t: string) => cercaVoci(catalogo, t).map((v) => v.id);

  it("capisce le parole che usa la gente", () => {
    for (const [testo, evento] of [
      ["macchina", "comprare-auto"], ["licenziato", "perdere-lavoro"], ["trasloco", "cambiare-residenza"], ["incinta", "nascita-figlio"],
      ["bebè", "nascita-figlio"], ["patente", "rinnovare-documenti"], ["matrimonio", "sposarsi"],
    ]) expect(eventi(testo), testo).toContain(evento);
    expect(voci("patente")[0]).toBe("rinnovo-patente");
    expect(voci("bitcoin")).toEqual(["cripto-attivita"]);
  });

  it("ignora le parole che non dicono niente", () => {
    expect(eventi("ho perso il lavoro")[0]).toBe("perdere-lavoro");
    expect(eventi("devo comprare una casa")[0]).toBe("comprare-casa");
  });

  it("cerca dall'inizio delle parole, ma perdona singolare e plurale", () => {
    expect(voci("tari")).toContain("tributo-rifiuti");
    expect(voci("tari")).not.toContain("codice-fiscale-tessera-sanitaria");
    expect(voci("bollo")).not.toContain("canone-rai");
    expect(voci("multe")).toContain("multe-pagamento-ricorso");
    expect(eventi("macchine")).toContain("comprare-auto");
  });

  it("senza testo non elenca voci", () => {
    expect(voci("")).toEqual([]);
    expect(voci("parolachenonesiste")).toEqual([]);
  });

  it("trova un comune in tutta Italia, prima il nome esatto", () => {
    const nomi = (t: string) => cercaComuni(catalogo, elencoComuni, t).map((c) => c.nome);
    expect(nomi("roma")[0]).toBe("Roma");
    expect(nomi("reggio emilia")).toEqual(["Reggio nell'Emilia"]);
    expect(nomi("forli")[0]).toMatch(/^Forl/);
    expect(cercaComuni(catalogo, elencoComuni, "milano")[0]).toMatchObject({ id: "milano", regione: { id: "lombardia" } });
    expect(nomi("r")).toEqual([]);
    expect(nomi("san").length).toBe(8);
  });
});

describe("eventi", () => {
  it("si risale dagli eventi alla voce", () => {
    expect(eventiDellaVoce(catalogo, "naspi").map((e) => e.id)).toEqual(["perdere-lavoro"]);
  });

  it("la ricerca ignora accenti e maiuscole e guarda anche le voci dell'evento", () => {
    expect(cercaEventi(catalogo, "")).toHaveLength(catalogo.eventi.length);
    expect(cercaEventi(catalogo, "  ")).toHaveLength(catalogo.eventi.length);
    const mutuo = cercaEventi(catalogo, "MUTUO").map((e) => e.id);
    expect(mutuo).toEqual(expect.arrayContaining(["comprare-casa", "accendere-mutuo"]));
    expect(cercaEventi(catalogo, "mobilità", { mobilita: "Mobilità" }).map((e) => e.id)).toContain("comprare-auto");
    expect(cercaEventi(catalogo, "casa mutuo").every((e) => mutuo.includes(e.id))).toBe(true);
    expect(cercaEventi(catalogo, "parolachenonesiste")).toEqual([]);
  });

  it("comprare casa ha tutte e tre le fasi", () => {
    const evento = catalogo.eventi.find((e) => e.id === "comprare-casa")!;
    const fasi = vociEvento(catalogo, evento, { risposte: {} });
    expect(Object.keys(fasi)).toEqual(["prima", "durante", "dopo"]);
    expect(ids(fasi.dopo!)).toContain("tributo-rifiuti");
  });

  it("ogni evento risolve tutte le sue voci, senza doppioni tra le fasi", () => {
    for (const evento of catalogo.eventi) {
      const tutte = Object.values(vociEvento(catalogo, evento, { risposte: {} })).flat();
      expect(tutte.every((v) => v?.id)).toBe(true);
      expect(new Set(ids(tutte)).size).toBe(tutte.length);
    }
  });

  it("comprare casa applica gli override in un comune mappato e avvisa in uno non mappato", () => {
    const evento = catalogo.eventi.find((e) => e.id === "comprare-casa")!;
    const rifiuti = (profilo: { regione?: string; comune?: string }) =>
      vociEvento(catalogo, evento, { risposte: {}, ...profilo }).dopo!.find((v) => v.id === "tributo-rifiuti")!;

    const mappato = rifiuti({ regione: "emilia-romagna", comune: "reggio-nell-emilia" });
    expect(mappato.ente).toMatch(/Iren/);
    expect(mappato.dettaglio_locale_mancante).toBe(false);

    const nonMappato = rifiuti({ regione: "emilia-romagna" });
    expect(nonMappato.note_locali).toEqual([]);
    expect(nonMappato.dettaglio_locale_mancante).toBe(true);
  });
});

describe("scadenze", () => {
  const fonte = { titolo: "Fonte di prova", url: "https://www.normattiva.it" };
  const voce = (id: string, maturita: Voce["maturita"]): Voce => ({
    id, titolo: `Voce ${id}`, tipo: "dovere", descrizione: "Descrizione di prova.", ente: "Ente",
    livello_territoriale: "nazionale", fonti: [fonte], verificato_il: maturita === "bozza" ? null : "2026-10-29", maturita,
    scadenze: [
      { titolo: "Dichiara la nascita", dal: "nascita", giorni: 10, fonte },
      { titolo: "Paga la rata, con calma", ogni_anno: "06-16", fonte },
    ],
  });
  const evento: Evento = {
    id: "prova", titolo: "Prova", categoria: "famiglia", descrizione: "Evento di prova.",
    fasi: { durante: ["verificata"], dopo: ["in-bozza"] },
    date: [{ id: "nascita", domanda: "Data di nascita", riferimento: "dalla nascita" }],
  };
  const prova: Catalogo = { ...catalogo, voci: [voce("verificata", "verificata"), voce("in-bozza", "bozza")], eventi: [evento] };

  it("in bozza restano nascoste, anche nel catalogo vero", () => {
    expect(scadenzeVisibili(voce("x", "bozza"), evento)).toEqual([]);
    const inBozza = new Set(catalogo.voci.filter((v) => v.maturita === "bozza").map((v) => v.titolo));
    for (const e of catalogo.eventi) {
      const scadenze = scadenzeEvento(catalogo, e, { nascita: "2026-11-03", rogito: "2026-11-03" }, "2026-10-29");
      expect(scadenze.filter((s) => inBozza.has(s.voce))).toEqual([]);
    }
  });

  it("compaiono anche dopo il solo controllo automatico sulle fonti", () => {
    expect(scadenzeVisibili({ ...voce("x", "bozza"), maturita: "controllata", controllato_il: "2026-10-29" }, evento)).toHaveLength(2);
  });

  it("quelle contate da una data valgono solo negli eventi che la chiedono", () => {
    const v = voce("x", "verificata");
    expect(scadenzeVisibili(v, evento).map((s) => s.titolo)).toEqual(["Dichiara la nascita", "Paga la rata, con calma"]);
    expect(scadenzeVisibili(v).map((s) => s.titolo)).toEqual(["Paga la rata, con calma"]);
  });

  it("si descrivono senza bisogno di date", () => {
    const [nascita, rata] = voce("x", "verificata").scadenze!;
    expect(descriviScadenza(nascita, evento)).toBe("entro 10 giorni dalla nascita");
    expect(descriviScadenza(rata)).toBe("ogni anno entro il 16 giugno");
    expect(descriviScadenza({ titolo: "x", ogni_anno: "08-01", fonte })).toBe("ogni anno entro il 1° agosto");
    expect(descriviScadenza({ titolo: "x", dal: "rogito", mesi: 1, fonte })).toBe("entro 1 mese");
  });

  it("conta giorni e mesi senza uscire dal mese", () => {
    expect(aggiungi("2026-12-25", { giorni: 10 })).toBe("2027-01-04");
    expect(aggiungi("2026-01-31", { mesi: 1 })).toBe("2026-02-28");
    expect(aggiungi("2028-01-31", { mesi: 1 })).toBe("2028-02-29");
    expect(aggiungi("2026-05-15", { mesi: 18 })).toBe("2027-11-15");
  });

  it("calcola le date dell'evento in ordine e chiede solo le date che servono", () => {
    expect(dateRichieste(prova, evento).map((d) => d.id)).toEqual(["nascita"]);
    const senzaData = scadenzeEvento(prova, evento, {}, "2026-10-29");
    expect(senzaData.map((s) => [s.data, s.titolo])).toEqual([["2027-06-16", "Paga la rata, con calma"]]);
    const conData = scadenzeEvento(prova, evento, { nascita: "2026-11-03" }, "2026-06-16");
    expect(conData.map((s) => [s.data, s.uid])).toEqual([["2026-06-16", "prova-verificata-1"], ["2026-11-13", "prova-verificata-0"]]);
  });

  it("esporta un calendario .ics valido", () => {
    const ics = calendarioIcs(scadenzeEvento(prova, evento, { nascita: "2026-11-03" }, "2026-10-29"), new Date("2026-10-29T08:30:00Z"));
    const righe = ics.split("\r\n");
    expect(ics.endsWith("END:VCALENDAR\r\n")).toBe(true);
    expect(righe.filter((r) => r === "BEGIN:VEVENT")).toHaveLength(2);
    expect(righe).toContain("DTSTAMP:20261029T083000Z");
    expect(righe).toContain("DTSTART;VALUE=DATE:20261113");
    expect(righe).toContain("DTEND;VALUE=DATE:20261114");
    expect(righe.filter((r) => r === "RRULE:FREQ=YEARLY")).toHaveLength(1);
    expect(righe).toContain("SUMMARY:Paga la rata\\, con calma");
    expect(righe.every((r) => new TextEncoder().encode(r).length <= 75)).toBe(true);
  });

  it("le tre guide di livello 2 calcolano le scadenze attese quando le voci saranno verificate", () => {
    const verificato: Catalogo = { ...catalogo, voci: catalogo.voci.map((v) => ({ ...v, maturita: "verificata", verificato_il: "2026-10-29" })) };
    const date = (id: string, mie: Record<string, string>) => {
      const e = verificato.eventi.find((x) => x.id === id)!;
      return Object.fromEntries(scadenzeEvento(verificato, e, mie, "2026-10-29").filter((s) => !s.annuale).map((s) => [s.uid, s.data]));
    };

    const casa = verificato.eventi.find((e) => e.id === "comprare-casa")!;
    expect(dateRichieste(verificato, casa).map((d) => d.id)).toEqual(["rogito", "trasferimento"]);
    expect(date("comprare-casa", { rogito: "2026-11-20", trasferimento: "2026-12-01" })).toMatchObject({
      "comprare-casa-residenza-anagrafica-0": "2026-12-21",
      "comprare-casa-agevolazioni-prima-casa-0": "2028-05-20",
      "comprare-casa-detrazione-interessi-mutuo-0": "2027-11-20",
    });
    expect(date("nascita-figlio", { nascita: "2026-11-03" })).toMatchObject({
      "nascita-figlio-dichiarazione-nascita-0": "2026-11-13",
      "nascita-figlio-bonus-nuovi-nati-0": "2027-03-03",
    });
    expect(date("cambio-lavoro", { dimissioni: "2026-11-02" })).toEqual({ "cambio-lavoro-dimissioni-telematiche-0": "2026-11-09" });
  });

  it("una voce fatta resta fatta, ma se scade ogni anno torna da fare", () => {
    const annuale: Voce = { ...voce("x", "verificata"), scadenze: [{ titolo: "Rinnova", ogni_anno: "12-31", fonte }] };
    expect(ancoraFatta(annuale, undefined, "2026-12-26")).toBe(false);
    expect(ancoraFatta(annuale, "2026-01-10", "2026-12-31")).toBe(true);
    expect(ancoraFatta(annuale, "2026-01-10", "2027-01-01")).toBe(false);
    const unaVolta: Voce = { ...voce("y", "verificata"), scadenze: undefined };
    expect(ancoraFatta(unaVolta, "2020-01-01", "2027-01-01")).toBe(true);
  });

  it("una voce che si può rifare solo da un certo giorno torna da fare quel giorno", () => {
    const tv = catalogo.voci.find((v) => v.id === "canone-senza-tv")!;
    // da febbraio a giugno la dichiarazione vale solo per l'anno in corso: da luglio serve quella per l'anno dopo
    expect(ancoraFatta(tv, "2027-03-10", "2027-06-30")).toBe(true);
    expect(ancoraFatta(tv, "2027-03-10", "2027-07-01")).toBe(false);
    // da luglio a gennaio vale per tutto l'anno della scadenza: fino al luglio dopo non c'è niente da rifare
    for (const fattaIl of ["2026-07-01", "2026-12-27", "2027-01-31"]) {
      expect(ancoraFatta(tv, fattaIl, "2027-06-30")).toBe(true);
      expect(ancoraFatta(tv, fattaIl, "2027-07-01")).toBe(false);
    }

    const profilo = { risposte: { occupa_immobile: true, senza_tv: true } };
    const scadenze = (oggi: string) => scadenzePersonali(catalogo, profilo, {}, {}, { "canone-senza-tv": "2027-03-10" }, oggi)
      .filter((s) => s.voceId === "canone-senza-tv").map((s) => s.data);
    expect(scadenze("2027-06-30")).toEqual([]);
    expect(scadenze("2027-07-01")).toEqual(["2028-01-31"]);
  });

  it("l'assegno unico torna da fare a gennaio per l'ISEE nuovo, senza riproporre il termine della nascita già rispettato", () => {
    const scadenze = (fattaIl: string, oggi: string) =>
      scadenzePersonali(catalogo, { risposte: { ha_figli: true } }, { "nascita-figlio": { nascita: "2026-10-20" } }, {}, { "assegno-unico": fattaIl }, oggi)
        .filter((s) => s.voceId === "assegno-unico").map((s) => s.data);
    expect(scadenze("2026-11-05", "2026-12-31")).toEqual([]);
    expect(scadenze("2026-11-05", "2027-01-01")).toEqual(["2027-06-30"]);
    // ISEE fatto a marzo: vale fino a fine anno, dopo giugno non c'è niente da rifare
    expect(scadenze("2027-03-05", "2027-12-31")).toEqual([]);
    expect(scadenze("2027-03-05", "2028-01-01")).toEqual(["2028-06-30"]);
    // fatta prima della nascita: resta il termine per il nuovo nato, mentre l'ISEE è a posto fino a gennaio
    expect(scadenze("2026-09-01", "2026-12-26")).toEqual(["2027-02-17"]);
  });

  it("raccoglie in un solo elenco profilo, eventi e promemoria, senza doppioni né voci fatte", () => {
    const profilo = { risposte: { ha_figli: true, ha_patente: true } };
    const dateEventi = { "nascita-figlio": { nascita: "2026-12-20" } };
    const promemoria = { "rinnovo-patente": "2027-02-01" };
    const tutte = scadenzePersonali(catalogo, profilo, dateEventi, promemoria, {}, "2026-12-26");
    expect(tutte.map((s) => s.data)).toEqual([...tutte.map((s) => s.data)].sort());
    // l'assegno unico arriva sia dalla risposta sui figli sia dall'evento
    expect(tutte.filter((s) => s.voceId === "assegno-unico" && s.annuale)).toHaveLength(1);
    // l'ISEE compare grazie all'evento: da solo, uguale per tutti, sarebbe rumore
    expect(tutte.some((s) => s.voceId === "isee")).toBe(true);
    expect(scadenzePersonali(catalogo, { risposte: {} }, {}, {}, {}, "2026-12-26")).toEqual([]);
    expect(tutte.find((s) => s.voceId === "dichiarazione-nascita")?.data).toBe("2026-12-30");
    expect(tutte.find((s) => s.voceId === "rinnovo-patente")).toMatchObject({ data: "2027-02-01", titolo: "Rinnova la patente" });

    const fatti = scadenzePersonali(catalogo, profilo, dateEventi, promemoria, { "dichiarazione-nascita": "2026-12-22" }, "2026-12-26");
    expect(fatti.some((s) => s.voceId === "dichiarazione-nascita")).toBe(false);

    // fatta per il primo figlio: per il secondo il termine riparte
    const secondo = scadenzePersonali(catalogo, profilo, dateEventi, promemoria, { "dichiarazione-nascita": "2024-05-02" }, "2026-12-26");
    expect(secondo.some((s) => s.voceId === "dichiarazione-nascita")).toBe(true);
  });

  it("offre i promemoria tranne a chi ha detto che non lo riguardano", () => {
    const offerti = (risposte: Record<string, boolean>) => ids(vociConPromemoria(catalogo, { risposte }));
    expect(offerti({})).toEqual(expect.arrayContaining(["rinnovo-patente", "carta-identita", "bollo-auto"]));
    expect(offerti({ ha_patente: false })).not.toContain("rinnovo-patente");
    expect(offerti({ ha_patente: false })).toContain("carta-identita");
  });

  it("mette prima quello che scade prima e in fondo il già fatto", () => {
    const [a, b, c] = ["a", "b", "c"].map((id) => ({ ...voce(id, "verificata"), scadenze: undefined }));
    const s = [{ uid: "c", voceId: "c", data: "2027-01-01", titolo: "C", voce: "C", annuale: false }];
    expect(ids(ordinaPerUrgenza([a, b, c], s, { a: "2026-12-01" }, "2026-12-26"))).toEqual(["c", "b", "a"]);
  });

  it("conta i giorni che mancano", () => {
    expect(giorniTra("2026-12-26", "2026-12-31")).toBe(5);
    expect(giorniTra("2026-03-28", "2026-03-30")).toBe(2);
    expect(giorniTra("2026-12-26", "2026-12-25")).toBe(-1);
  });

  it("nel calendario ogni scadenza ha un avviso, e i promemoria non citano fonti", () => {
    const ics = calendarioIcs(
      [{ uid: "promemoria-x", voceId: "x", data: "2027-02-01", titolo: "Rinnova la patente", voce: "Rinnovo della patente", annuale: false }],
      new Date("2026-12-26T08:00:00Z"));
    const righe = ics.split("\r\n");
    expect(righe.filter((r) => r === "BEGIN:VALARM")).toHaveLength(1);
    expect(righe).toContain("TRIGGER:-P6DT15H");
    expect(ics).toContain("Data indicata da te");
    expect(ics).not.toContain("URL:");
  });

  it("spezza le righe lunghe senza rompere le lettere accentate", () => {
    const titolo = "Comunica al nuovo datore di lavoro le detrazioni per i familiari a carico, così non perdi niente è già";
    const [s] = scadenzeEvento(prova, evento, {}, "2026-10-29");
    const ics = calendarioIcs([{ ...s, titolo }], new Date("2026-10-29T08:30:00Z"));
    const righe = ics.split("\r\n");
    expect(righe.every((r) => new TextEncoder().encode(r).length <= 75)).toBe(true);
    // ricomponendo le continuazioni si ritrova il testo intero
    expect(ics.replace(/\r\n /g, "")).toContain(`SUMMARY:${titolo.replace(",", "\\,")}`);
  });
});
