// Service worker: tiene una copia del sito nel browser, così si apre anche senza rete.
// CACHE e FILE li scrive scripts/build-sw.mjs. Nessuna richiesta esce verso altri siti.
const CACHE = "__CACHE__";
const FILE = __FILE__;
// su github.io lo stesso dominio ospita altri progetti: tocchiamo solo le nostre copie
const PREFISSO = "emochefaccio-";

self.addEventListener("install", (e) => {
  e.waitUntil(
    caches.open(CACHE)
      .then((c) => c.addAll(FILE.map((f) => new Request(f, { cache: "reload" }))))
      .then(() => self.skipWaiting()),
  );
});

self.addEventListener("activate", (e) => {
  e.waitUntil(
    caches.keys()
      .then((nomi) => Promise.all(nomi.filter((n) => n.startsWith(PREFISSO) && n !== CACHE).map((n) => caches.delete(n))))
      .then(() => self.clients.claim()),
  );
});

/** La pagina dalla rete, per avere contenuti aggiornati; se la rete manca o è troppo lenta, dalla copia. */
async function paginaAggiornata(richiesta) {
  const copia = await caches.match("./index.html", { cacheName: CACHE });
  const rete = fetch(richiesta);
  if (!copia) return rete;
  const attesa = new Promise((r) => setTimeout(() => r(copia), 3000));
  return Promise.race([rete.then((r) => (r.ok ? r : copia)).catch(() => copia), attesa]);
}

self.addEventListener("fetch", (e) => {
  const { request } = e;
  if (request.method !== "GET" || !request.url.startsWith(self.registration.scope)) return;
  if (request.mode === "navigate") e.respondWith(paginaAggiornata(request));
  // gli altri file hanno il contenuto nel nome: la copia è sempre buona
  else e.respondWith(caches.match(request, { cacheName: CACHE }).then((copia) => copia ?? fetch(request)));
});
