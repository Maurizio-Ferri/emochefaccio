import { calendarioIcs, dateRichieste, giorniTra, vociConPromemoria } from "../engine";
import { catalogo, mieScadenze, modifica, oggi, stato } from "../stato";
import { C, campoData, h, icona, scaricaFile, type Pagina } from "./base";
import { elencoLink, righeScadenze } from "./elenchi";

/** Le scadenze raggruppate per vicinanza, con il pulsante per il calendario. */
function elenco(): HTMLElement[] {
  const adesso = oggi();
  const tutte = mieScadenze();
  if (!tutte.length) {
    return [h("p", { class: `${C.scheda} p-4 text-tenue` }, "Non c'è ancora nessuna data. Aggiungi qui sotto quelle dei tuoi documenti.")];
  }
  const gruppi: [string, typeof tutte][] = [
    ["Date passate", tutte.filter((s) => s.data < adesso)],
    ["Entro un mese", tutte.filter((s) => s.data >= adesso && giorniTra(adesso, s.data) <= 31)],
    ["Più avanti", tutte.filter((s) => giorniTra(adesso, s.data) > 31)],
  ];
  const future = tutte.filter((s) => s.data >= adesso);
  const scarica = h("button", { type: "button", id: "scarica-calendario", class: `${C.pulsante} w-full sm:w-auto` },
    icona("scarica"), "Aggiungi al calendario");
  scarica.addEventListener("click", () => scaricaFile("scadenze.ics", "text/calendar", calendarioIcs(future, new Date())));
  return [
    ...gruppi.filter(([, s]) => s.length).map(([titolo, s]) =>
      h("section", {}, h("h3", { class: "mb-2 text-sm font-bold uppercase tracking-wide text-tenue" }, titolo), righeScadenze(s))),
    ...(future.length ? [scarica] : []),
  ];
}

export function paginaScadenze(): Pagina {
  const contenitore = h("div", { class: "space-y-6", "aria-live": "polite" }, ...elenco());
  const campi = vociConPromemoria(catalogo, stato.dati.profilo).map((v) => {
    const input = campoData(`promemoria-${v.id}`, stato.dati.promemoria[v.id], (data) => {
      modifica(({ promemoria }) => {
        if (data) promemoria[v.id] = data;
        else delete promemoria[v.id];
      });
      contenitore.replaceChildren(...elenco());
    });
    return h("div", {}, h("label", { for: input.id, class: C.etichetta }, v.promemoria!.domanda), input);
  });
  const conDate = catalogo.eventi.filter((e) => dateRichieste(catalogo, e).length > 0);

  return {
    titolo: "Scadenze",
    contenuto: [h("div", { class: "mx-auto max-w-3xl space-y-10" },
      h("div", {},
        h("h2", { class: C.titoloPagina }, "Le tue scadenze"),
        h("p", { class: C.intro }, "Le date che ti riguardano, in ordine. Portale nel tuo calendario: ti avvisa una settimana prima."),
      ),
      contenitore,
      h("section", {},
        h("h3", { class: C.titoloSezione }, "Documenti e rinnovi"),
        h("p", { class: "mb-4 mt-1 text-tenue" }, "Copia la data dal documento o dalla ricevuta. Resta in questo browser."),
        h("div", { class: `${C.scheda} grid gap-4 p-4 sm:grid-cols-2 sm:p-5` }, ...campi),
      ),
      h("section", {},
        h("h3", { class: C.titoloSezione }, "Sta per succedere qualcosa?"),
        h("p", { class: "mb-3 mt-1 text-tenue" }, "In queste guide basta una data per calcolare tutti i termini."),
        elencoLink(conDate.map((e) => ({ href: `#evento-${e.id}`, titolo: e.titolo, testo: e.descrizione }))),
      ),
    )],
  };
}
