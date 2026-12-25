import { cercaComuni, confermaGruppo, domandeVisibili, gruppiDaCompletare, rispondi, situazione } from "../engine";
import { catalogo, comuneScelto, haRisposto, modifica, stato } from "../stato";
import type { Domanda } from "../types";
import { C, h, icona, ridisegna, type Pagina } from "./base";

/** Le pagine del questionario: un gruppo di domande alla volta, in fondo il luogo. */
const PASSI = [...catalogo.gruppi, { id: "luogo", titolo: "Dove vivi" }];

function opzione(d: Domanda): HTMLElement {
  const input = h("input", {
    type: "checkbox", id: `risposta-${d.id}`, checked: stato.dati.profilo.risposte[d.id] === true,
    class: "mt-0.5 size-6 shrink-0 cursor-pointer accent-accento",
  });
  input.addEventListener("change", () => {
    modifica(({ profilo }) => { profilo.risposte = rispondi(catalogo.domande, profilo.risposte, d.id, input.checked); });
    ridisegna();
  });
  // le domande che dipendono da un'altra rientrano sotto quella
  const rientro = d.mostra_se ? "ml-6 border-l-4 border-l-accento" : "";
  return h("li", { class: rientro ? "pl-0" : "" }, h("label", {
    class: `${C.scheda} ${rientro} flex min-h-14 cursor-pointer items-start gap-3 p-4 hover:border-accento ` +
      "has-checked:border-accento has-checked:bg-accento-fondo " +
      "has-focus-visible:outline-3 has-focus-visible:outline-offset-2 has-focus-visible:outline-accento",
  }, input,
    h("span", { class: "min-w-0" },
      h("span", { class: "block font-bold leading-snug" }, d.testo),
      d.aiuto && h("span", { class: "mt-1 block text-sm leading-snug text-tenue" }, d.aiuto)),
  ));
}

function sceltaLuogo(): HTMLElement {
  const { profilo } = stato.dati;
  const regione = catalogo.regioni.find((r) => r.id === profilo.regione);
  const comune = comuneScelto();
  const conDettagli = new Set(catalogo.locale.comuni.map((c) => `${c.regione}/${c.id}`));

  const cerca = h("input", {
    type: "text", id: "cerca-comune", autocomplete: "off", autocapitalize: "words", spellcheck: "false", enterkeyhint: "search",
    placeholder: "Scrivi il nome del comune", class: `${C.campo} pl-10`, disabled: !stato.elencoComuni,
  });
  const trovati = h("div", { "aria-live": "polite" });
  cerca.addEventListener("input", () => {
    const comuni = cercaComuni(catalogo, stato.elencoComuni!, cerca.value);
    const nessuno = cerca.value.trim().length >= 2 && !comuni.length;
    trovati.replaceChildren(
      ...(nessuno ? [h("p", { class: "mt-2 text-sm text-tenue" }, "Nessun comune con questo nome. Puoi scegliere solo la Regione qui sotto.")] : []),
      ...(comuni.length ? [h("ul", { class: `${C.scheda} mt-2 divide-y divide-linea overflow-hidden` }, ...comuni.map((c) => {
        const b = h("button", { type: "button", class: "flex min-h-12 w-full cursor-pointer items-center justify-between gap-3 px-4 py-2 text-left hover:bg-accento-fondo" },
          h("span", { class: "font-bold" }, c.nome),
          h("span", { class: "text-right text-sm text-tenue" }, c.regione.nome, conDettagli.has(`${c.regione.id}/${c.id}`) && " · con dettagli locali"));
        b.addEventListener("click", () => {
          modifica((d) => { d.profilo.regione = c.regione.id; d.profilo.comune = c.id; });
          ridisegna();
          document.getElementById("togli-comune")?.focus({ preventScroll: true });
        });
        return h("li", {}, b);
      }))] : []),
    );
  });
  cerca.addEventListener("keydown", (e) => {
    if (e.key !== "Enter") return;
    e.preventDefault();
    trovati.querySelector("button")?.click();
  });

  const scelta = h("select", { id: "regione", class: C.campo },
    h("option", { value: "" }, "Scegli la Regione"),
    ...catalogo.regioni.map((r) => h("option", { value: r.id, selected: r.id === profilo.regione }, r.nome)));
  scelta.addEventListener("change", () => {
    modifica((d) => { d.profilo.regione = scelta.value || undefined; d.profilo.comune = undefined; });
    ridisegna();
  });

  const togli = h("button", { type: "button", id: "togli-comune", class: C.azione }, "Cambia");
  togli.addEventListener("click", () => {
    modifica((d) => { d.profilo.comune = undefined; });
    ridisegna();
    document.getElementById("cerca-comune")?.focus();
  });

  return h("div", { class: "space-y-6" },
    comune
      ? h("div", { class: "flex items-center gap-3 rounded-2xl border border-accento bg-accento-fondo p-4" },
          icona("luogo", "size-6 shrink-0 text-accento"),
          h("p", { class: "min-w-0 flex-1 leading-snug" }, h("strong", {}, comune[1]), h("span", { class: "block text-sm text-tenue" }, regione?.nome)),
          togli)
      : h("div", {},
          h("label", { for: "cerca-comune", class: C.etichetta }, "Comune"),
          h("div", { class: "relative" },
            icona("cerca", "pointer-events-none absolute left-3 top-1/2 size-5 -translate-y-1/2 text-tenue"), cerca),
          trovati),
    !comune && h("div", {},
      h("label", { for: "regione", class: C.etichetta }, "Oppure indica solo la Regione"), scelta),
  );
}

export function paginaDomande(id: string): Pagina {
  const indice = Math.max(0, PASSI.findIndex((p) => p.id === id));
  const passo = PASSI[indice];
  const luogo = passo.id === "luogo";
  const { profilo } = stato.dati;
  const s = situazione(catalogo, profilo);

  // si va al prossimo passo ancora da completare; se non ce ne sono, alla lista
  const mancanti = new Set(gruppiDaCompletare(catalogo, confermaGruppo(catalogo.domande, profilo.risposte, passo.id)).map((g) => g.id));
  if (!profilo.regione) mancanti.add("luogo");
  const prossimo = PASSI.slice(indice + 1).find((p) => mancanti.has(p.id));

  const avanti = h("button", { type: "submit", id: "avanti", class: `${C.pulsante} flex-1` },
    prossimo ? "Avanti" : "Vedi la tua lista", icona("freccia"));
  const modulo = h("form", { class: "mx-auto max-w-2xl" },
    h("div", { class: "mb-6" },
      h("div", { class: "flex gap-1.5", "aria-hidden": "true" },
        ...PASSI.map((_, i) => h("span", { class: `h-1.5 flex-1 rounded-full ${i <= indice ? "bg-accento" : "bg-linea"}` }))),
      h("div", { class: "mt-2 flex items-center justify-between gap-3" },
        h("p", { class: "text-sm font-bold text-tenue" }, `Passo ${indice + 1} di ${PASSI.length}`),
        haRisposto() && h("a", { href: "#situazione", class: C.azione }, "Vai alla lista")),
      h("h2", { class: C.titoloPagina }, passo.titolo),
      h("p", { class: C.intro }, luogo
        ? "Bollo auto, rifiuti e medico di base cambiano da un posto all'altro. Se preferisci non dirlo, vai avanti."
        : "Tocca quello che vale per te. Se non vale niente, vai avanti."),
    ),
    luogo
      ? sceltaLuogo()
      : h("ul", { class: "space-y-2.5" }, ...domandeVisibili(catalogo.domande, profilo.risposte).filter((d) => d.gruppo === passo.id).map(opzione)),
    // su telefono la barra resta a portata di pollice: qui la navigazione in basso è nascosta
    h("div", { class: "sticky bottom-0 -mx-4 mt-8 border-t border-linea bg-carta/95 px-4 pb-[calc(0.75rem+env(safe-area-inset-bottom))] pt-3 backdrop-blur sm:mx-0 sm:px-0" },
      h("p", { class: "mb-2 text-center text-sm text-tenue", "aria-live": "polite" },
        s.devi.length + s.puoi.length > 0
          ? h("span", {}, "Finora: ", h("strong", { class: "text-dovere" }, `${s.devi.length} da fare`), " · ",
              h("strong", { class: "text-diritto" }, `${s.puoi.length} che puoi chiedere`))
          : "Le risposte restano in questo browser"),
      h("div", { class: "flex gap-3" },
        indice > 0 && h("a", { href: `#domande-${PASSI[indice - 1].id}`, class: C.secondario }, "Indietro"),
        avanti),
    ),
  );
  modulo.addEventListener("submit", (e) => {
    e.preventDefault();
    modifica((d) => { d.profilo.risposte = confermaGruppo(catalogo.domande, d.profilo.risposte, passo.id); });
    location.hash = prossimo ? `domande-${prossimo.id}` : "situazione";
  });
  return { titolo: passo.titolo, contenuto: [modulo] };
}
