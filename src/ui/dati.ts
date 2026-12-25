import { creaCopia, leggiCopia } from "../storage";
import { azzera, haRisposto, modifica, oggi, stato } from "../stato";
import { C, h, icona, ridisegna, scaricaFile, type Pagina } from "./base";

export function paginaDati(): Pagina {
  const esito = h("p", { class: "text-sm font-bold", role: "status" });

  const salva = h("button", { type: "button", class: `${C.secondario} w-full sm:w-auto` }, icona("scarica"), "Salva una copia");
  salva.addEventListener("click", () => scaricaFile(`emochefaccio-${oggi()}.json`, "application/json", creaCopia(stato.dati)));

  const file = h("input", { type: "file", id: "ripristina", accept: "application/json,.json", class: "sr-only" });
  file.addEventListener("change", async () => {
    const scelto = file.files?.[0];
    if (!scelto) return;
    const copia = leggiCopia(await scelto.text(), oggi());
    file.value = "";
    if (!copia) {
      esito.textContent = "Questo file non è una copia dei dati di questo sito.";
      return;
    }
    if (haRisposto() && !confirm("La copia sostituisce le risposte e le date che hai adesso. Continuare?")) return;
    modifica((d) => Object.assign(d, copia));
    esito.textContent = "Copia ripristinata: trovi tutto nella tua lista.";
  });

  const cancella = h("button", { type: "button", id: "cancella", class: `${C.secondario} w-full !text-dovere sm:w-auto` }, "Cancella i miei dati");
  cancella.addEventListener("click", () => {
    if (!confirm("Cancellare risposte, date e cose fatte da questo browser? Non si può annullare.")) return;
    azzera();
    ridisegna();
    document.getElementById("esito-dati")!.textContent = "Fatto: in questo browser non c'è più niente di tuo.";
  });
  esito.id = "esito-dati";

  const blocco = (titolo: string, testo: string, ...azioni: HTMLElement[]) =>
    h("section", { class: `${C.scheda} p-4 sm:p-5` },
      h("h3", { class: "text-lg font-bold" }, titolo),
      h("p", { class: "mt-1 leading-relaxed text-tenue" }, testo),
      azioni.length > 0 && h("div", { class: "mt-4 flex flex-col gap-3 sm:flex-row" }, ...azioni));

  return {
    titolo: "I tuoi dati",
    contenuto: [h("div", { class: "mx-auto max-w-3xl space-y-4" },
      h("h2", { class: C.titoloPagina }, "I tuoi dati"),
      h("p", { class: `${C.intro} !mb-6` },
        "Risposte, date e cose fatte stanno solo in questo browser: nessuno le riceve, nemmeno noi. Per questo, se cambi telefono o svuoti il browser, le perdi."),
      esito,
      blocco("Porta la lista con te", "Salva un file con i tuoi dati e aprilo su un altro dispositivo. Contiene le tue risposte: conservalo come un documento personale.",
        salva,
        h("label", {
          for: "ripristina",
          class: `${C.secondario} w-full sm:w-auto has-focus-visible:outline-3 has-focus-visible:outline-accento`,
        }, file, icona("carica"), "Apri una copia")),
      blocco("Ricomincia da capo", "Cancella tutto quello che il sito ha salvato in questo browser.", cancella),
    )],
  };
}
