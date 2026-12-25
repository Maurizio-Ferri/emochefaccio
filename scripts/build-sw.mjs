// Dopo la build: scrive dist/sw.js con l'elenco dei file da tenere per l'uso senza rete.
// Il nome della copia dipende dal contenuto: cambia, e si aggiorna, solo quando cambia il sito.

import { createHash } from "node:crypto";
import { readFileSync, readdirSync, writeFileSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const dist = join(root, "dist");

const file = readdirSync(dist, { recursive: true, withFileTypes: true })
  .filter((f) => f.isFile())
  .map((f) => join(f.parentPath, f.name).slice(dist.length + 1).replaceAll("\\", "/"))
  // i .woff servono solo ai browser che non hanno né woff2 né service worker
  .filter((f) => f !== "sw.js" && !f.endsWith(".woff") && !f.endsWith(".map"))
  .sort();

const modello = readFileSync(join(root, "scripts", "sw.js"), "utf8");
const impronta = createHash("sha256").update(modello);
for (const f of file) impronta.update(f).update(readFileSync(join(dist, f)));

writeFileSync(join(dist, "sw.js"), modello
  .replace("__CACHE__", `emochefaccio-${impronta.digest("hex").slice(0, 12)}`)
  .replace("__FILE__", JSON.stringify(file.map((f) => `./${f}`))));
console.log(`✓ Service worker: ${file.length} file disponibili senza rete`);
