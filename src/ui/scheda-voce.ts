import { descriviScadenza, giorniTra, scadenzeVisibili } from "../engine";
import { comuneScelto, fatta, oggi, segnaFatta, stato } from "../stato";
import type { Evento, VoceRisolta } from "../types";
import { C, aggiornaNavigazione, formattaData, h, icona, linkEsterno, pulsanteCondividi, traQuanto } from "./base";

const ETICHETTE_MATURITA: Record<string, string> = {
  bozza: "Bozza da verificare",
  controllata: "Controllata sulle fonti (AI)",
  verificata: "Verificata",
  completa: "Guida completa",
};
const CLASSI_MATURITA: Record<string, string> = {
  bozza: "border-linea text-tenue",
  controllata: "border-accento/40 bg-accento-fondo text-accento",
  verificata: "border-diritto/40 bg-diritto-fondo text-diritto",
  completa: "border-diritto/40 bg-diritto-fondo text-diritto",
};
const SEGNALA = "https://github.com/Maurizio-Ferri/emochefaccio/issues/new?template=segnala-errore.yml&voce=";

function avvisoLuogo(v: VoceRisolta): HTMLElement | false {
  if (!v.dettaglio_locale_mancante) return false;
  if (v.livello_territoriale === "regionale") {
    return h("p", { class: C.avviso }, "Scadenze e modalità cambiano da regione a regione: verifica sul sito della tua Regione.");
  }
  const comune = comuneScelto();
  return comune?.[2]
    ? h("p", { class: C.avviso },
        "Modalità e scadenze cambiano da comune a comune: verifica sul ",
        linkEsterno(comune[2], `sito del Comune di ${comune[1]}`), ".")
    : h("p", { class: C.avviso }, "Modalità e scadenze cambiano da comune a comune: verifica sul sito del tuo Comune.");
}

/** Tutto il contenuto di una voce: descrizione, passi, scadenze, dettagli locali e fonti. */
export function corpoVoce(v: VoceRisolta, evento?: Evento): HTMLElement {
  const scadenze = scadenzeVisibili(v, evento);
  const fondoNote = v.tipo === "dovere" ? "bg-dovere-fondo" : "bg-diritto-fondo";
  return h("div", {},
    h("p", { class: "leading-relaxed" }, v.descrizione.trim()),
    v.passi && h("div", { class: "mt-4" },
      h("p", { class: "font-bold" }, "Come si fa"),
      h("ol", { class: "mt-2 list-decimal space-y-2 pl-6 leading-relaxed marker:font-bold marker:text-tenue" },
        ...v.passi.map((p) => h("li", {}, p))),
    ),
    scadenze.length > 0 && h("ul", { class: "mt-4 space-y-2 rounded-xl border border-linea p-3 text-sm" },
      ...scadenze.map((s) => h("li", { class: "flex gap-2" },
        icona("calendario", "mt-0.5 size-4 shrink-0 text-accento"),
        h("span", {}, h("strong", {}, s.titolo), ` — ${descriviScadenza(s, evento)}`),
      )),
    ),
    ...v.note_locali.map((n) =>
      h("p", { class: `mt-3 rounded-xl ${fondoNote} p-3 text-sm leading-relaxed` }, h("strong", {}, `${n.luogo}: `), n.testo)),
    avvisoLuogo(v),
    h("div", { class: "mt-4 rounded-xl bg-carta p-3 text-sm" },
      h("p", { class: "font-bold" }, "Dove agire e fonti ufficiali"),
      h("p", { class: "mt-1 text-tenue" }, v.ente),
      h("ul", { class: "mt-1" },
        ...v.fonti.map((f) => h("li", {},
          h("a", { href: f.url, target: "_blank", rel: "noopener", class: `${C.link} flex min-h-11 items-center gap-2 py-1.5` },
            icona("esterno", "size-4 shrink-0 text-tenue"), h("span", { class: "min-w-0 break-words" }, f.titolo)),
        )),
      ),
      h("span", { class: `mt-2 inline-block rounded-full border px-2.5 py-0.5 text-xs font-bold ${CLASSI_MATURITA[v.maturita]}` },
        ETICHETTE_MATURITA[v.maturita]),
    ),
    h("div", { class: "mt-2 flex flex-wrap gap-x-5" },
      pulsanteCondividi(v.titolo, `voce-${v.id}`),
      h("a", { href: SEGNALA + encodeURIComponent(v.titolo), target: "_blank", rel: "noopener", class: C.azione },
        icona("bandiera", "size-4"), "Segnala un errore"),
    ),
  );
}

interface Opzioni {
  evento?: Evento;
  /** data della prossima scadenza dell'utente per questa voce */
  scadenza?: string;
  /** chiamata quando la voce viene segnata o tolta dalle fatte */
  alCambio?: () => void;
}

/** Scheda compatta: si legge il titolo, si tocca per aprire il resto. */
export function schedaVoce(v: VoceRisolta, { evento, scadenza, alCambio }: Opzioni = {}): HTMLElement {
  const casella = h("input", {
    type: "checkbox", id: `fatto-${v.id}`, checked: fatta(v), "aria-label": `Fatto: ${v.titolo}`,
    class: "size-6 cursor-pointer accent-inchiostro",
  });
  const fattaIl = h("p", { class: "mb-3 text-sm font-bold text-tenue" });
  const aggiornaFatta = () => {
    const si = fatta(v);
    voce.classList.toggle("fatta", si);
    fattaIl.hidden = !si;
    fattaIl.textContent = si ? `Fatta il ${formattaData(stato.dati.fatti[v.id])}` : "";
  };
  casella.addEventListener("change", () => {
    segnaFatta(v.id, casella.checked);
    aggiornaFatta();
    aggiornaNavigazione();
    alCambio?.();
  });

  const corpo = h("div", { id: `corpo-${v.id}`, hidden: true, class: "border-t border-linea p-4 sm:p-5" }, fattaIl);
  const titolo = h("button", {
    type: "button", id: `apri-${v.id}`, "aria-expanded": "false", "aria-controls": corpo.id, "aria-labelledby": `titolo-${v.id}`,
    class: "flex min-h-14 w-full cursor-pointer items-start gap-2 py-3.5 pr-3 text-left",
  },
    h("span", { class: "min-w-0 flex-1" },
      h("span", { id: `titolo-${v.id}`, class: "block font-bold leading-snug group-[.fatta]:line-through" }, v.titolo),
      scadenza && h("span", {
        class: `mt-1 flex items-center gap-1.5 text-sm font-bold group-[.fatta]:hidden ${giorniTra(oggi(), scadenza) <= 31 ? "text-dovere" : "text-accento"}`,
      }, icona("calendario", "size-4 shrink-0"), `${formattaData(scadenza)} · ${traQuanto(scadenza, oggi())}`),
      h("span", { class: "mt-1 line-clamp-2 text-sm leading-snug text-tenue group-[.aperta]:hidden" }, v.descrizione.trim()),
    ),
    icona("giu", "mt-0.5 size-5 shrink-0 text-tenue transition-transform group-[.aperta]:rotate-180"),
  );
  const apri = (si: boolean) => {
    // il contenuto si crea alla prima apertura
    if (si && corpo.childElementCount === 1) corpo.append(corpoVoce(v, evento));
    corpo.hidden = !si;
    voce.classList.toggle("aperta", si);
    titolo.setAttribute("aria-expanded", String(si));
    si ? stato.aperte.add(v.id) : stato.aperte.delete(v.id);
  };
  titolo.addEventListener("click", () => apri(corpo.hidden));

  const voce = h("li", { class: `group ${C.scheda} overflow-hidden border-l-4 ${v.tipo === "dovere" ? "border-l-dovere" : "border-l-diritto"}` },
    h("div", { class: "flex items-start group-[.fatta]:opacity-60" },
      h("label", { class: "grid size-13 shrink-0 cursor-pointer place-items-center" }, casella),
      h("h4", { class: "min-w-0 flex-1" }, titolo),
    ),
    corpo,
  );
  aggiornaFatta();
  if (stato.aperte.has(v.id)) apri(true);
  return voce;
}
