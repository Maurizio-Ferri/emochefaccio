import { eventiSuggeriti, flagAttivi, giorniTra, gruppiDaCompletare, ordinaPerUrgenza, risolviVoce, situazione } from "../engine";
import { catalogo, comuneScelto, fatta, haRisposto, mieScadenze, oggi, stato } from "../stato";
import type { Evento, VoceRisolta } from "../types";
import { C, h, icona, scorriA, type Pagina } from "./base";
import { elencoLink, righeScadenze } from "./elenchi";
import { schedaVoce } from "./scheda-voce";

const linkEvento = (e: Evento) => ({ href: `#evento-${e.id}`, titolo: e.titolo, testo: e.descrizione });

function sezioneStrumenti(voci: VoceRisolta[]): HTMLElement {
  return h("details", { id: "strumenti", class: "group/strumenti scroll-mt-20" },
    h("summary", { class: "flex min-h-12 cursor-pointer items-center gap-2" },
      icona("freccia", "size-5 text-accento transition-transform group-open/strumenti:rotate-90"),
      h("h3", { class: `${C.titoloSezione} text-accento` }, "Strumenti di base",
        h("span", { class: "ml-2 text-base text-tenue" }, `(${voci.length})`)),
    ),
    h("p", { class: "mb-3 text-tenue" }, "Valgono per tutti: servono per fare quasi tutto il resto online."),
    h("ul", { class: "space-y-2.5" }, ...voci.map((v) => schedaVoce(v))),
  );
}

/** Prima visita: a cosa serve il sito e da dove cominciare. */
function benvenuto(): Pagina {
  const perId = new Map(catalogo.voci.map((v) => [v.id, v]));
  const s = situazione(catalogo, stato.dati.profilo);
  return {
    titolo: "",
    contenuto: [h("div", { class: "mx-auto max-w-3xl space-y-10" },
      h("section", {},
        h("h2", { class: "text-3xl font-bold leading-[1.15] tracking-tight sm:text-5xl" }, "Cosa devi fare. E cosa ti spetta."),
        h("p", { class: "mt-4 text-lg leading-relaxed text-tenue" },
          "Se non sai che una cosa esiste, non la cercherai mai. Dicci come vivi: ti mostriamo gli obblighi e i diritti che ti riguardano, con le fonti ufficiali."),
        h("div", { class: "mt-6 flex flex-col gap-3 sm:flex-row" },
          h("a", { href: `#domande-${catalogo.gruppi[0].id}`, class: `${C.pulsante} text-lg` }, "Crea la tua lista", icona("freccia")),
          h("a", { href: "#eventi", class: C.secondario }, "Sta per succederti qualcosa?"),
        ),
        h("p", { class: "mt-4 flex items-start gap-2 text-sm text-tenue" },
          icona("lucchetto", "mt-0.5 size-4 shrink-0"), "Nessun account. Le tue risposte restano in questo browser."),
      ),
      h("section", {},
        h("h3", { class: `${C.titoloSezione} mb-3` }, "Sapevi che esistono?"),
        elencoLink(catalogo.in_evidenza.map((id) => perId.get(id)!).map((v) => ({ href: `#voce-${v.id}`, titolo: v.titolo, testo: v.descrizione.trim() }))),
      ),
      sezioneStrumenti(s.strumenti),
    )],
  };
}

function conteggio(id: string, numero: number, etichetta: string, colore: string): HTMLElement {
  const b = h("button", {
    type: "button", id: `vai-${id}`, disabled: numero === 0,
    class: `${C.scheda} flex cursor-pointer flex-col items-start p-3 text-left hover:border-inchiostro disabled:cursor-default disabled:opacity-60 sm:p-4`,
  },
    h("span", { class: `text-2xl font-bold sm:text-3xl ${colore}` }, String(numero)),
    h("span", { class: "text-sm font-bold text-tenue" }, etichetta),
  );
  b.addEventListener("click", () => scorriA(id));
  return b;
}

/** Riepilogo delle risposte, con il link per cambiarle un gruppo alla volta. */
function riepilogoRisposte(): HTMLElement {
  const attivi = flagAttivi(catalogo.domande, stato.dati.profilo.risposte);
  const regione = catalogo.regioni.find((r) => r.id === stato.dati.profilo.regione);
  const comune = comuneScelto()?.[1] ?? catalogo.locale.comuni.find((c) => c.id === stato.dati.profilo.comune)?.nome;
  const riga = (id: string, titolo: string, valori: string[]) =>
    h("li", {}, h("a", { href: `#domande-${id}`, class: "group flex items-start gap-3 px-4 py-3 text-inchiostro no-underline" },
      h("span", { class: "min-w-0 flex-1" },
        h("span", { class: "block font-bold group-hover:text-accento" }, titolo),
        h("span", { class: "mt-0.5 block text-sm leading-snug text-tenue" }, valori.join(" · ") || "Niente selezionato"),
      ),
      icona("matita", "mt-1 size-4 shrink-0 text-accento"),
    ));
  return h("section", { id: "risposte", class: "scroll-mt-20" },
    h("h3", { class: "mb-3 text-lg font-bold" }, "Le tue risposte"),
    h("ul", { class: `${C.scheda} divide-y divide-linea` },
      ...catalogo.gruppi.map((g) =>
        riga(g.id, g.titolo, catalogo.domande.filter((d) => d.gruppo === g.id && attivi.has(d.id)).map((d) => d.testo))),
      riga("luogo", "Dove vivi", [comune, regione?.nome].filter((x): x is string => Boolean(x))),
    ),
  );
}

export function paginaLista(): Pagina {
  if (!haRisposto()) return benvenuto();
  const { profilo, fatti } = stato.dati;
  const s = situazione(catalogo, profilo);
  const scadenze = mieScadenze();
  const prossima = new Map([...scadenze].reverse().map((x) => [x.voceId, x.data]));
  const vicine = scadenze.filter((x) => giorniTra(oggi(), x.data) <= 60).slice(0, 3);
  const daCompletare = gruppiDaCompletare(catalogo, profilo.risposte);
  const suggeriti = eventiSuggeriti(catalogo, profilo).slice(0, 6);

  // l'avanzamento si aggiorna da solo: ridisegnare sposterebbe le schede sotto il dito
  const barra = h("div", { class: "h-full rounded-full bg-diritto transition-[width]" });
  const testoBarra = h("p", { class: "mt-2 text-sm text-tenue", "aria-live": "polite" });
  const aggiornaBarra = () => {
    const n = s.devi.filter(fatta).length;
    barra.style.width = `${s.devi.length ? (n / s.devi.length) * 100 : 0}%`;
    testoBarra.textContent = n === s.devi.length ? "Hai segnato come fatti tutti i doveri." : `${n} di ${s.devi.length} doveri segnati come fatti`;
  };
  aggiornaBarra();

  const gruppo = (id: string, titolo: string, spiegazione: string, voci: VoceRisolta[], colore: string) =>
    voci.length > 0 && h("section", { id, class: "scroll-mt-20" },
      h("h3", { class: `flex items-baseline gap-2 ${C.titoloSezione} ${colore}` },
        titolo, h("span", { class: "text-base font-bold text-tenue" }, `(${voci.length})`)),
      h("p", { class: "mb-3 mt-1 text-tenue" }, spiegazione),
      h("ul", { class: "space-y-2.5" }, ...ordinaPerUrgenza(voci, scadenze, fatti, oggi()).map((v) =>
        schedaVoce(v, { scadenza: prossima.get(v.id), alCambio: aggiornaBarra }))),
    );

  return {
    titolo: "La mia lista",
    contenuto: [
      h("div", { class: "mb-5 flex items-end justify-between gap-3" },
        h("h2", { class: C.titoloPagina }, "La tua lista"),
        h("a", { href: `#domande-${catalogo.gruppi[0].id}`, class: `${C.azione} shrink-0` }, icona("matita", "size-4"), "Risposte"),
      ),
      h("div", { class: "grid items-start gap-10 lg:grid-cols-[minmax(0,1fr)_20rem]" },
        h("div", { class: "min-w-0 space-y-8" },
          h("div", { class: "space-y-4" },
            h("div", { class: "grid grid-cols-3 gap-2 sm:gap-3" },
              conteggio("devi", s.devi.length, "Devi", "text-dovere"),
              conteggio("puoi", s.puoi.length, "Puoi", "text-diritto"),
              conteggio("strumenti", s.strumenti.length, "Strumenti", "text-accento"),
            ),
            s.devi.length > 0 && h("div", {},
              h("div", { class: "h-2 overflow-hidden rounded-full bg-linea", "aria-hidden": "true" }, barra), testoBarra),
            daCompletare.length > 0 && h("a", {
              href: `#domande-${daCompletare[0].id}`,
              class: "flex items-center gap-3 rounded-2xl bg-accento-fondo p-4 text-inchiostro no-underline",
            },
              h("span", { class: "min-w-0 flex-1" },
                h("span", { class: "block font-bold" }, "Mancano alcune risposte"),
                h("span", { class: "text-sm text-tenue" }, `${daCompletare.map((g) => g.titolo).join(", ")}: potrebbero esserci altre cose per te.`),
              ),
              icona("freccia", "size-5 shrink-0 text-accento")),
          ),
          vicine.length > 0 && h("section", {},
            h("div", { class: "mb-3 flex items-center justify-between gap-3" },
              h("h3", { class: C.titoloSezione }, "In scadenza"),
              h("a", { href: "#scadenze", class: C.azione }, "Tutte", icona("freccia", "size-4"))),
            righeScadenze(vicine)),
          s.devi.length + s.puoi.length === 0 && h("p", { class: `${C.scheda} p-4 text-tenue` },
            "Con le risposte che hai dato non c'è ancora niente di specifico per te. Aggiungine altre, oppure cerca un evento in «Sto per…»."),
          gruppo("devi", "Devi", "Obblighi: se non li rispetti rischi sanzioni o di perdere un diritto.", s.devi, "text-dovere"),
          gruppo("puoi", "Puoi", "Diritti e agevolazioni: di solito, se non li chiedi, non arrivano.", s.puoi, "text-diritto"),
          sezioneStrumenti(s.strumenti),
          suggeriti.length > 0 && h("section", {},
            h("h3", { class: C.titoloSezione }, "Potrebbe servirti"),
            h("p", { class: "mb-3 mt-1 text-tenue" }, "Guide per eventi legati alla tua situazione."),
            elencoLink(suggeriti.map(linkEvento))),
        ),
        h("aside", { class: "min-w-0 lg:sticky lg:top-20 lg:max-h-[calc(100dvh-6rem)] lg:overflow-y-auto" }, riepilogoRisposte()),
      ),
    ],
  };
}

/** Pagina di una singola voce, da condividere o da aprire dalla ricerca. */
export const voceRisolta = (id: string): VoceRisolta | undefined => {
  const v = catalogo.voci.find((x) => x.id === id);
  return v && risolviVoce(v, catalogo, stato.dati.profilo);
};
