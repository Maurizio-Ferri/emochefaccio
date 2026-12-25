import type { ScadenzaCalcolata } from "../engine";
import { oggi } from "../stato";
import { C, h, icona, traQuanto } from "./base";

/** Elenco compatto di link, una riga ciascuno: titolo e inizio della descrizione. */
export function elencoLink(link: { href: string; titolo: string; testo: string }[]): HTMLElement {
  return h("ul", { class: `${C.scheda} divide-y divide-linea overflow-hidden` },
    ...link.map((l) => h("li", {},
      h("a", { href: l.href, class: "group flex items-center gap-3 px-4 py-3 text-inchiostro no-underline hover:bg-accento-fondo" },
        h("span", { class: "min-w-0 flex-1" },
          h("span", { class: "block font-bold leading-snug group-hover:text-accento" }, l.titolo),
          h("span", { class: "mt-0.5 line-clamp-2 text-sm leading-snug text-tenue" }, l.testo),
        ),
        icona("freccia", "size-5 shrink-0 text-tenue group-hover:text-accento"),
      ),
    )),
  );
}

export function righeScadenze(scadenze: ScadenzaCalcolata[]): HTMLElement {
  const adesso = oggi();
  return h("ol", { class: `${C.scheda} divide-y divide-linea overflow-hidden` },
    ...scadenze.map((s) => {
      const data = new Date(`${s.data}T00:00:00`);
      const parte = (o: Intl.DateTimeFormatOptions) => data.toLocaleDateString("it-IT", o).replace(".", "");
      return h("li", {}, h("a", { href: `#voce-${s.voceId}`, class: "group flex items-center gap-4 px-4 py-3 text-inchiostro no-underline hover:bg-accento-fondo" },
        h("time", { datetime: s.data, class: "w-12 shrink-0 text-center leading-tight" },
          h("span", { class: "block text-xl font-bold" }, parte({ day: "numeric" })),
          h("span", { class: "block text-xs font-bold uppercase text-tenue" }, ` ${parte({ month: "short" })} `),
          h("span", { class: "block text-xs text-tenue" }, parte({ year: "numeric" })),
        ),
        h("span", { class: "min-w-0 flex-1" },
          h("span", { class: "block font-bold leading-snug group-hover:text-accento" }, s.titolo),
          h("span", { class: `mt-0.5 block text-sm ${s.data < adesso ? "font-bold text-dovere" : "text-tenue"}` },
            traQuanto(s.data, adesso), s.annuale && " · ogni anno"),
        ),
        icona("freccia", "size-5 shrink-0 text-tenue"),
      ));
    }),
  );
}
