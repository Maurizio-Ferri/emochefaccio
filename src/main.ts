import "@fontsource/atkinson-hyperlegible/400.css";
import "@fontsource/atkinson-hyperlegible/700.css";
import "./style.css";
import { giorniTra } from "./engine";
import { mieScadenze, oggi, stato } from "./stato";
import type { ElencoComuni } from "./types";
import { registraDisegno, registraNavigazione, ridisegna, type Pagina } from "./ui/base";
import { paginaDati } from "./ui/dati";
import { paginaDomande } from "./ui/domande";
import { paginaEventi, paginaEvento, paginaVoce } from "./ui/eventi";
import { paginaLista } from "./ui/lista";
import { paginaScadenze } from "./ui/scadenze";

const NOME = "E mo’ che faccio?";
const app = document.getElementById("app")!;

/** Pagina e scheda della navigazione per l'indirizzo corrente. Un indirizzo sconosciuto porta alla pagina più vicina. */
function pagina(hash: string): [pagina: Pagina, scheda: string] {
  if (hash.startsWith("domande")) return [paginaDomande(hash.slice("domande-".length)), "situazione"];
  if (hash.startsWith("evento-")) return [paginaEvento(hash.slice("evento-".length)) ?? paginaEventi(), "eventi"];
  if (hash.startsWith("voce-")) return [paginaVoce(hash.slice("voce-".length)) ?? paginaEventi(), ""];
  if (hash === "eventi") return [paginaEventi(), "eventi"];
  if (hash === "scadenze") return [paginaScadenze(), "scadenze"];
  if (hash === "dati") return [paginaDati(), ""];
  return [paginaLista(), "situazione"];
}

function disegna(): void {
  const hash = location.hash.slice(1);
  const [{ titolo, contenuto }, scheda] = pagina(hash);
  app.replaceChildren(...contenuto);
  document.title = titolo ? `${titolo} — ${NOME}` : NOME;
  // durante il questionario la barra in basso lascia il posto ai pulsanti Indietro e Avanti
  document.body.toggleAttribute("data-questionario", hash.startsWith("domande"));

  document.querySelectorAll<HTMLAnchorElement>("[data-scheda]").forEach((a) => {
    if (a.dataset.scheda === scheda) a.setAttribute("aria-current", "page");
    else a.removeAttribute("aria-current");
  });
  contaScadenze();
}

/** Il numero sulla scheda Scadenze: quelle passate e quelle entro un mese. */
function contaScadenze(): void {
  const urgenti = mieScadenze().filter((s) => giorniTra(oggi(), s.data) <= 31).length;
  document.querySelectorAll<HTMLElement>("[data-urgenti]").forEach((el) => {
    el.hidden = urgenti === 0;
    el.textContent = String(urgenti);
  });
}
registraDisegno(disegna);
registraNavigazione(contaScadenze);

// --- navigazione: tornando indietro si ritrova il punto in cui si era ---
history.scrollRestoration = "manual";
const altezze = new Map<number, number>();
let numero = 0;
let ultimo = 0;

/** Ogni pagina visitata ha un numero, salvato nella cronologia del browser. true se la pagina è nuova. */
function riconosciPagina(): boolean {
  const nuova = typeof history.state?.numero !== "number";
  if (nuova) history.replaceState({ numero: ++ultimo }, "");
  numero = history.state.numero;
  ultimo = Math.max(ultimo, numero);
  return nuova;
}

if (typeof history.state?.numero !== "number") history.replaceState({ numero: 0 }, "");
numero = ultimo = history.state.numero;
addEventListener("scroll", () => altezze.set(numero, scrollY), { passive: true });
addEventListener("hashchange", () => {
  const nuova = riconosciPagina();
  const altezza = nuova ? 0 : altezze.get(numero) ?? 0;
  disegna();
  scrollTo(0, altezza);
  app.focus({ preventScroll: true });
});

disegna();

// l'elenco dei comuni pesa: arriva in un file a parte, sempre intero, così nessuno sa quale regione interessa
import("./generated/comuni.json")
  .then((m) => {
    stato.elencoComuni = m.default as unknown as ElencoComuni;
    ridisegna();
  })
  .catch(() => {
    /* si può comunque scegliere la Regione */
  });

// il sito funziona anche senza rete e si può installare (vedi scripts/build-sw.mjs); in sviluppo no, per non servire file vecchi
if (import.meta.env.PROD && "serviceWorker" in navigator) {
  addEventListener("load", () => navigator.serviceWorker.register("./sw.js").catch(() => {
    /* senza service worker il sito resta un normale sito */
  }));
}
