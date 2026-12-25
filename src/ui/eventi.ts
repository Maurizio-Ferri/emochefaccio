import {
  FASI, calendarioIcs, cercaEventi, cercaVoci, dateRichieste, eventiDellaVoce, eventiSuggeriti, scadenzeEvento, vociEvento,
} from "../engine";
import { catalogo, fatta, modifica, oggi, segnaFatta, stato } from "../stato";
import type { Evento } from "../types";
import {
  C, ETICHETTE_CATEGORIA, ETICHETTE_FASE, campoData, h, icona, pulsanteCondividi, ridisegna, scaricaFile, type Pagina,
} from "./base";
import { elencoLink, righeScadenze } from "./elenchi";
import { voceRisolta } from "./lista";
import { corpoVoce, schedaVoce } from "./scheda-voce";

const linkEvento = (e: Evento) => ({ href: `#evento-${e.id}`, titolo: e.titolo, testo: e.descrizione });
const sezione = (titolo: string, contenuto: HTMLElement) =>
  h("section", {}, h("h3", { class: "mb-2 text-sm font-bold uppercase tracking-wide text-tenue" }, titolo), contenuto);

function risultati(): HTMLElement {
  if (!stato.ricerca.trim()) {
    const suggeriti = eventiSuggeriti(catalogo, stato.dati.profilo).slice(0, 4);
    const categorie = [...new Set(catalogo.eventi.map((e) => e.categoria))];
    return h("div", { class: "space-y-8" },
      suggeriti.length > 0 && sezione("Per te", elencoLink(suggeriti.map(linkEvento))),
      ...Object.keys(ETICHETTE_CATEGORIA).filter((c) => categorie.includes(c)).map((c) =>
        sezione(ETICHETTE_CATEGORIA[c], elencoLink(catalogo.eventi.filter((e) => e.categoria === c).map(linkEvento)))),
    );
  }
  const eventi = cercaEventi(catalogo, stato.ricerca, ETICHETTE_CATEGORIA);
  const voci = cercaVoci(catalogo, stato.ricerca);
  if (!eventi.length && !voci.length) {
    return h("p", { class: `${C.scheda} p-4 text-tenue` }, "Non abbiamo trovato niente. Prova con una parola sola, per esempio «affitto» o «pensione».");
  }
  return h("div", { class: "space-y-8" },
    eventi.length > 0 && sezione("Eventi", elencoLink(eventi.map(linkEvento))),
    voci.length > 0 && sezione("Doveri e diritti", elencoLink(voci.map((v) => ({ href: `#voce-${v.id}`, titolo: v.titolo, testo: v.descrizione.trim() })))),
  );
}

export function paginaEventi(): Pagina {
  const cerca = h("input", {
    type: "search", id: "cerca-eventi", value: stato.ricerca, autocomplete: "off", enterkeyhint: "search",
    placeholder: "Cerca: trasloco, figlio, multa…", class: `${C.campo} pl-10`,
  });
  const contenitore = h("div", {}, risultati());
  cerca.addEventListener("input", () => {
    stato.ricerca = cerca.value;
    contenitore.replaceChildren(risultati());
  });
  return {
    titolo: "Sto per…",
    contenuto: [h("div", { class: "mx-auto max-w-3xl" },
      h("h2", { class: C.titoloPagina }, "Cosa sta per succederti?"),
      h("p", { class: C.intro }, "Scegli un evento: ti diciamo cosa fare prima, durante e dopo. Oppure cerca un argomento."),
      h("div", { class: "relative my-6" },
        h("label", { for: "cerca-eventi", class: "sr-only" }, "Cerca un evento, un dovere o un diritto"),
        icona("cerca", "pointer-events-none absolute left-3 top-1/2 size-5 -translate-y-1/2 text-tenue"),
        cerca,
      ),
      contenitore,
    )],
  };
}

function sezioneScadenze(evento: Evento): HTMLElement | null {
  const richieste = dateRichieste(catalogo, evento);
  const calcola = () => scadenzeEvento(catalogo, evento, stato.dati.date[evento.id] ?? {}, oggi());
  if (!richieste.length && !calcola().length) return null;

  const campi = richieste.map((d) => {
    const input = campoData(`data-${d.id}`, stato.dati.date[evento.id]?.[d.id], (data) => {
      modifica(({ date }) => {
        const nuove = { ...date[evento.id] };
        if (data) nuove[d.id] = data;
        else delete nuove[d.id];
        if (Object.keys(nuove).length) date[evento.id] = nuove;
        else delete date[evento.id];
      });
      aggiorna();
    });
    return h("div", {}, h("label", { for: input.id, class: C.etichetta }, d.domanda), input);
  });

  const scarica = h("button", { type: "button", id: "scarica-calendario", class: `${C.secondario} w-full sm:w-auto` },
    icona("scarica", "size-5"), "Aggiungi al calendario");
  scarica.addEventListener("click", () => scaricaFile(`${evento.id}.ics`, "text/calendar", calendarioIcs(calcola(), new Date())));
  const elenco = h("div", { class: "mt-4 space-y-4 empty:hidden", "aria-live": "polite" });
  const aggiorna = () => {
    const scadenze = calcola();
    elenco.replaceChildren(...(scadenze.length ? [righeScadenze(scadenze), scarica] : []));
  };
  aggiorna();

  return h("section", { class: "mt-6 rounded-2xl bg-accento-fondo p-4 sm:p-6" },
    h("h3", { class: "flex items-center gap-2 text-lg font-bold" }, icona("calendario", "size-5 text-accento"), "Le scadenze"),
    campi.length > 0 && h("p", { class: "mt-1 text-sm text-tenue" },
      "Indica le date: calcoliamo i termini e li trovi anche in «Scadenze». Restano in questo browser."),
    campi.length > 0 && h("div", { class: "mt-3 grid gap-3 sm:grid-cols-2" }, ...campi),
    elenco,
  );
}

export function paginaEvento(id: string): Pagina | null {
  const evento = catalogo.eventi.find((e) => e.id === id);
  if (!evento) return null;
  const fasi = vociEvento(catalogo, evento, stato.dati.profilo);
  const presenti = FASI.filter((f) => fasi[f]);
  const locale = presenti.some((f) => fasi[f]!.some((v) => v.livello_territoriale !== "nazionale"));

  return {
    titolo: evento.titolo,
    contenuto: [h("article", { class: "mx-auto max-w-3xl" },
      h("a", { href: "#eventi", class: C.azione }, icona("indietro", "size-4"), "Tutti gli eventi"),
      h("p", { class: "mt-1 text-sm font-bold uppercase tracking-wide text-tenue" }, ETICHETTE_CATEGORIA[evento.categoria]),
      h("h2", { class: `${C.titoloPagina} mt-1` }, evento.titolo),
      h("p", { class: C.intro }, evento.descrizione),
      pulsanteCondividi(evento.titolo, `evento-${evento.id}`),
      locale && !stato.dati.profilo.regione && h("p", { class: C.avviso },
        "Alcune regole cambiano da un posto all'altro: ", h("a", { href: "#domande-luogo", class: C.link }, "indica dove vivi"), " per vedere i dettagli locali."),
      sezioneScadenze(evento),
      h("ol", { class: "mt-8 space-y-8" },
        ...presenti.map((f, i) =>
          h("li", {},
            // con una sola fase il numero e il nome non aggiungono niente
            presenti.length > 1 && h("h3", { class: "mb-3 flex items-center gap-3 text-xl font-bold" },
              h("span", {
                class: "grid size-9 shrink-0 place-items-center rounded-full bg-inchiostro text-base text-carta", "aria-hidden": "true",
              }, String(i + 1)),
              ETICHETTE_FASE[f],
            ),
            h("ul", { class: "space-y-2.5" }, ...fasi[f]!.map((v) => schedaVoce(v, { evento }))),
          )),
      ),
    )],
  };
}

export function paginaVoce(id: string): Pagina | null {
  const voce = voceRisolta(id);
  if (!voce) return null;
  const eventi = eventiDellaVoce(catalogo, id);
  const dovere = voce.tipo === "dovere";
  const segna = h("button", { type: "button", id: "segna", "aria-pressed": String(fatta(voce)), class: `${fatta(voce) ? C.secondario : C.pulsante} mt-6 w-full sm:w-auto` },
    fatta(voce) ? "Fatta: rimettila tra le cose da fare" : "Segna come fatta");
  segna.addEventListener("click", () => {
    segnaFatta(voce.id, !fatta(voce));
    ridisegna();
  });
  const indietro = h("button", { type: "button", class: C.azione }, icona("indietro", "size-4"), "Indietro");
  indietro.addEventListener("click", () => {
    // chi arriva da un link condiviso non ha una pagina precedente nel sito
    if (history.state?.numero > 0) history.back();
    else location.hash = "situazione";
  });
  return {
    titolo: voce.titolo,
    contenuto: [h("article", { class: "mx-auto max-w-3xl" },
      indietro,
      h("p", { class: `mt-1 text-sm font-bold uppercase tracking-wide ${dovere ? "text-dovere" : "text-diritto"}` }, dovere ? "Dovere" : "Diritto"),
      h("h2", { class: `${C.titoloPagina} mb-4 mt-1` }, voce.titolo),
      corpoVoce(voce),
      segna,
      eventi.length > 0 && h("div", { class: "mt-10" }, sezione("Serve anche per", elencoLink(eventi.map(linkEvento)))),
    )],
  };
}
