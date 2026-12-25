import { giorniTra } from "../engine";
import type { Fase } from "../types";

// --- piccolo helper per creare elementi senza innerHTML ---
export type Figlio = Node | string | null | undefined | false;
export function h<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  attr: Record<string, string | boolean | undefined> = {},
  ...figli: Figlio[]
): HTMLElementTagNameMap[K] {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(attr)) {
    if (v === false || v === undefined) continue;
    el.setAttribute(k, v === true ? "" : v);
  }
  for (const f of figli) if (f) el.append(f);
  return el;
}

/** Una pagina: il titolo della scheda del browser e il contenuto. */
export interface Pagina {
  titolo: string;
  contenuto: Node[];
}

// le pagine chiedono di ridisegnarsi senza conoscere il router (main.ts)
let disegna = () => {};
export const registraDisegno = (f: () => void): void => { disegna = f; };
/** Ridisegna la pagina corrente e riporta il focus dove era, per chi usa la tastiera. */
export function ridisegna(): void {
  const id = document.activeElement?.id;
  disegna();
  if (id) document.getElementById(id)?.focus({ preventScroll: true });
}

let aggiornaBarre = () => {};
export const registraNavigazione = (f: () => void): void => { aggiornaBarre = f; };
/** Aggiorna il numero di scadenze vicine nella navigazione, senza toccare la pagina. */
export const aggiornaNavigazione = (): void => aggiornaBarre();

/**
 * Campo data che avvisa solo quando la data è completa o viene tolta. Chi lo usa aggiorna il resto della pagina
 * ma non il campo: ridisegnarlo mentre si digita farebbe perdere il segno.
 */
export function campoData(id: string, valore: string | undefined, alCambio: (data: string | null) => void): HTMLInputElement {
  const input = h("input", { type: "date", id, value: valore, class: C.campo });
  input.addEventListener("change", () => {
    // digitando l'anno il browser passa da 0002, 0020, 0202
    if (input.value && input.value < "1900") return;
    alCambio(input.value || null);
    aggiornaNavigazione();
  });
  return input;
}

// icone a tratto (24×24), disegnate con un solo path ciascuna
const ICONE = {
  freccia: "m9 18 6-6-6-6",
  indietro: "m15 18-6-6 6-6",
  giu: "m6 9 6 6 6-6",
  esterno: "M7 17 17 7M8 7h9v9",
  calendario: "M8 2v4M16 2v4M3 10h18M5 4h14a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2z",
  cerca: "m21 21-4.3-4.3M11 18a7 7 0 1 0 0-14 7 7 0 0 0 0 14z",
  scarica: "M12 3v12m-5-5 5 5 5-5M5 21h14",
  carica: "M12 15V3M7 8l5-5 5 5M5 21h14",
  luogo: "M12 22s7-6.2 7-12a7 7 0 1 0-14 0c0 5.8 7 12 7 12zm0-9a3 3 0 1 0 0-6 3 3 0 0 0 0 6z",
  lucchetto: "M7 11V7a5 5 0 0 1 10 0v4M6 11h12a1 1 0 0 1 1 1v8a1 1 0 0 1-1 1H6a1 1 0 0 1-1-1v-8a1 1 0 0 1 1-1z",
  matita: "M12 20h9M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4z",
  condividi: "M4 12v8a1 1 0 0 0 1 1h14a1 1 0 0 0 1-1v-8M16 6l-4-4-4 4M12 2v13",
  bandiera: "M5 22V4M5 4h13l-3 4.5 3 4.5H5",
};
export function icona(nome: keyof typeof ICONE, classe = "size-5"): SVGSVGElement {
  const ns = "http://www.w3.org/2000/svg";
  const svg = document.createElementNS(ns, "svg");
  for (const [k, v] of Object.entries({
    viewBox: "0 0 24 24", fill: "none", stroke: "currentColor", "stroke-width": "2",
    "stroke-linecap": "round", "stroke-linejoin": "round", "aria-hidden": "true", class: classe,
  })) svg.setAttribute(k, v);
  const path = document.createElementNS(ns, "path");
  path.setAttribute("d", ICONE[nome]);
  svg.append(path);
  return svg;
}

// classi Tailwind ricorrenti
const FORMA_PULSANTE =
  "inline-flex min-h-12 cursor-pointer items-center justify-center gap-2 rounded-xl px-5 font-bold no-underline " +
  "disabled:cursor-not-allowed disabled:opacity-50";
export const C = {
  scheda: "rounded-2xl border border-linea bg-foglio",
  titoloPagina: "text-2xl font-bold leading-tight tracking-tight sm:text-3xl",
  titoloSezione: "text-xl font-bold sm:text-2xl",
  intro: "mt-2 max-w-2xl text-tenue",
  link: "text-accento underline decoration-1 underline-offset-2 hover:decoration-2",
  campo: "min-h-12 w-full rounded-xl border border-linea bg-foglio px-3 text-base text-inchiostro",
  etichetta: "mb-1 block text-sm font-bold text-tenue",
  avviso: "mt-3 rounded-xl border-l-4 border-avviso-bordo bg-avviso-fondo p-3 text-sm leading-relaxed",
  pulsante: `${FORMA_PULSANTE} bg-accento text-foglio hover:opacity-90`,
  secondario: `${FORMA_PULSANTE} border border-linea bg-foglio text-inchiostro hover:border-inchiostro`,
  azione: "inline-flex min-h-11 cursor-pointer items-center gap-1.5 text-sm font-bold text-accento no-underline hover:underline",
};

export const ETICHETTE_FASE: Record<Fase, string> = { prima: "Prima", durante: "Durante", dopo: "Dopo" };
export const ETICHETTE_CATEGORIA: Record<string, string> = {
  lavoro: "Lavoro", casa: "Casa", famiglia: "Famiglia", mobilita: "Mobilità", patrimonio: "Patrimonio",
  previdenza: "Previdenza", salute: "Salute", cittadinanza: "Cittadinanza e documenti", fisco: "Rapporti con il fisco", lutto: "Lutto in famiglia",
};

export const linkEsterno = (href: string, testo: string) =>
  h("a", { href, target: "_blank", rel: "noopener", class: C.link }, testo);

export const formattaData = (data: string) =>
  new Date(`${data}T00:00:00`).toLocaleDateString("it-IT", { day: "numeric", month: "long", year: "numeric" });

/** «oggi», «domani», «tra 5 giorni», «passata da 3 giorni» */
export function traQuanto(data: string, oggi: string): string {
  const g = giorniTra(oggi, data);
  if (g === 0) return "oggi";
  if (g === 1) return "domani";
  if (g === -1) return "passata ieri";
  if (g < 0) return `passata da ${-g} giorni`;
  return g < 60 ? `tra ${g} giorni` : `tra ${Math.round(g / 30.4)} mesi`;
}

/** Porta a una sezione della pagina: le ancore cambierebbero pagina (usiamo l'hash per navigare). */
export function scorriA(id: string): void {
  const fermo = matchMedia("(prefers-reduced-motion: reduce)").matches;
  document.getElementById(id)?.scrollIntoView({ behavior: fermo ? "auto" : "smooth", block: "start" });
}

export function scaricaFile(nome: string, tipo: string, contenuto: string): void {
  const link = h("a", { href: URL.createObjectURL(new Blob([contenuto], { type: `${tipo};charset=utf-8` })), download: nome });
  link.click();
  // il download parte in modo asincrono, su iPhone anche dopo una conferma: l'URL si libera più tardi
  setTimeout(() => URL.revokeObjectURL(link.href), 60_000);
}

/** Condivide il link a una pagina del sito (senza dati dell'utente); dove non si può, lo copia. */
export function pulsanteCondividi(titolo: string, hash: string): HTMLElement {
  const testo = h("span", { "aria-live": "polite" }, "Condividi");
  const b = h("button", { type: "button", class: C.azione }, icona("condividi", "size-4"), testo);
  b.addEventListener("click", async () => {
    const url = `${location.origin}${location.pathname}#${hash}`;
    try {
      if (navigator.share) await navigator.share({ title: titolo, url });
      else {
        await navigator.clipboard.writeText(url);
        testo.textContent = "Link copiato";
      }
    } catch (e) {
      // chiudere il pannello di condivisione non è un errore
      if ((e as Error).name !== "AbortError") testo.textContent = "Copia il link dalla barra degli indirizzi";
    }
  });
  return b;
}
