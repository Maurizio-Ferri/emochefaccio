# Contribuire a E mo' che faccio?

## Cosa entra nel catalogo

Una voce entra se:

1. deriva da una **norma**;
2. la controparte è un **ente pubblico**, oppure l'obbligo è **imposto per legge** anche se lo si adempie con un privato (es. RCA);
3. non farla comporta una **sanzione** o la **perdita di un diritto**.

Restano fuori: servizi per aziende, buone pratiche non obbligatorie, comportamenti quotidiani senza scadenze, consulenza sul caso specifico.

## Regole per scrivere una voce

1. **Almeno una fonte primaria**: enti pubblici, Normattiva, Gazzetta Ufficiale. Niente blog o giornali come unica fonte.
2. **In bozza niente numeri precisi** (importi, soglie, percentuali, giorni): si dice che la cosa esiste e si rimanda alla fonte. `npm run validate` blocca importi, percentuali e termini in `descrizione` e `passi`. Fanno eccezione le `scadenze` (vedi sotto).
3. **Linguaggio semplice**: frasi brevi, seconda persona, nessun termine tecnico non spiegato.
4. Livelli di maturità:
   - `bozza`: appena scritta, da controllare;
   - `controllata`: un controllo automatico (AI), diverso da chi ha scritto la bozza, ha confermato ogni affermazione, fonte e scadenza su pagine ufficiali. Si compila `controllato_il`. Il sito la mostra come "Controllata sulle fonti (AI)";
   - `verificata`: una persona ha aperto le fonti e controllato che dicano quello che scriviamo. Si compila `verificato_il` (AAAA-MM-GG);
   - `completa`: guida di livello 2 verificata da una persona.
5. Se una voce cambia da regione a regione o da comune a comune, scrivi la regola generale nella voce e i dettagli in `content/locale/`. L'id di un comune è quello di `content/comuni.json` (nome ISTAT in minuscolo, con i trattini: `reggio-nell-emilia`).

## Aggiungere una voce

1. Crea `content/voci/<id>.yaml` (l'id deve coincidere con il nome del file). Usa una voce esistente come modello.
2. Se deve comparire ne "La mia lista", indica in `quando` i flag di `content/profilo.yaml` che la attivano: devono essere tutti veri. Se ne basta uno, usa `{ uno_di: [flag_a, flag_b] }`; se un flag non deve essere attivo, usa `{ non: flag }`. `quando: []` = vale per tutti. Senza `quando` compare solo negli eventi e nella ricerca.
3. In `parole` metti i sinonimi con cui la gente la cerca ("macchina", "licenziato"): non ripetere le parole del titolo.
4. Se l'utente ha un documento con una data di scadenza, aggiungi `promemoria` (`domanda` e `titolo`): il sito gli chiede la data e gliela ricorda. Niente regole né termini: quelli stanno nelle `scadenze`.
5. Se fa parte di un evento, aggiungi l'id nella fase giusta di `content/eventi/<evento>.yaml`.
6. `npm run validate` e apri una Pull Request.

## Aggiungere una domanda

Le domande stanno in `content/profilo.yaml`, divise in gruppi: ogni gruppo è una pagina del questionario.

- `testo` è un'affermazione in prima persona ("Ho una partita IVA"): chi risponde la seleziona se vale per sé.
- `mostra_se` la fa comparire solo dopo un'altra risposta, che deve venire prima nel file.
- `esclude` elenca le domande incompatibili (affitto e proprietà della stessa casa).
- Ogni domanda deve servire ad almeno una voce (`quando`) o a un evento (`interessa_a`): `npm run validate` lo controlla.

## Portare una voce al livello 2

- `passi`: cosa fare, in ordine, in frasi brevi. Valgono le stesse regole della descrizione.
- `scadenze`: ognuna ha un `titolo` (l'azione), una `fonte` (la norma o la pagina che la fissa) e una data:
  - `ogni_anno: "MM-GG"` per una scadenza fissa ogni anno. Se si può fare solo da un certo giorno, aggiungi `si_apre: "MM-GG"`: chi ha segnato la voce come fatta la ritrova da fare da quel giorno, invece che dopo la scadenza;
  - `dal` più `giorni` o `mesi` per una scadenza contata da un fatto (`dal: nascita`, `giorni: 10`). La data di partenza la chiede l'evento, nel suo elenco `date` (`id`, `domanda`, `riferimento`). Negli eventi che non chiedono quella data la scadenza non compare.
- Le scadenze contengono giorni e date anche in bozza, ma il sito le mostra e le esporta nel calendario (`.ics`) solo quando la voce è almeno `controllata`. Verificare una voce di livello 2 significa controllare anche ogni scadenza sulla sua fonte.
