import { describe, expect, it } from "vitest";
import { creaCopia, dataValida, datiVuoti, leggiCopia, ripulisci, type Dati } from "./storage";

const OGGI = "2026-12-26";
const dati: Dati = {
  profilo: { risposte: { ha_patente: true, in_affitto: false }, regione: "lazio", comune: "roma" },
  fatti: { isee: "2026-12-01" },
  date: { "nascita-figlio": { nascita: "2026-11-03" } },
  promemoria: { "rinnovo-patente": "2028-04-02" },
};

describe("dati salvati", () => {
  it("legge le voci fatte della prima versione, che erano senza data", () => {
    expect(ripulisci({ profilo: { risposte: {} }, fatti: ["isee", 3] }, OGGI).fatti).toEqual({ isee: OGGI });
  });

  it("scarta quello che non ha la forma giusta", () => {
    expect(ripulisci(null, OGGI)).toEqual(datiVuoti());
    expect(ripulisci({
      profilo: { risposte: { ha_patente: "sì", in_affitto: true }, regione: 7 },
      fatti: { isee: "ieri" }, date: { x: { y: "2026-02-30" }, z: "no" }, promemoria: ["a"],
    }, OGGI)).toEqual({ ...datiVuoti(), profilo: { risposte: { in_affitto: true } } });
  });

  it("riconosce solo date che esistono", () => {
    expect(dataValida("2028-02-29")).toBe(true);
    for (const x of ["2027-02-29", "2026-13-01", "26-12-2026", "", null]) expect(dataValida(x)).toBe(false);
  });

  it("una copia si rilegge identica, un file qualsiasi no", () => {
    expect(leggiCopia(creaCopia(dati), OGGI)).toEqual(dati);
    expect(leggiCopia("non è json", OGGI)).toBeNull();
    expect(leggiCopia('{"altro": true}', OGGI)).toBeNull();
  });
});
