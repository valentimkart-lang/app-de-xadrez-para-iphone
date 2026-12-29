/* Service worker do Roque. Cada arquivo é guardado com o hash do conteúdo, então uma
   versão nova só baixa o que mudou e nunca mistura arquivos de versões diferentes. */
const LISTA = __LISTA__, CASA = "__CASA__";
const BASE = new URL("./", self.location).href;
const chave = (c) => `${BASE}${c}?h=${LISTA[c][0]}`;

self.addEventListener("install", (e) => e.waitUntil((async () => {
  const cache = await caches.open(CASA);
  await Promise.all(Object.keys(LISTA).filter((c) => LISTA[c][2] === "nucleo").map(async (c) => {
    if (await cache.match(chave(c))) return;
    const r = await fetch(`${BASE}${c}?v=${LISTA[c][0]}`, { cache: "no-cache" });
    if (!r.ok) throw new Error(`${c}: ${r.status}`);
    await cache.put(chave(c), r);
  }));
})()));

self.addEventListener("activate", (e) => e.waitUntil((async () => {
  const cache = await caches.open(CASA), valem = new Set(Object.keys(LISTA).map(chave));
  await Promise.all((await cache.keys()).filter((r) => !valem.has(r.url)).map((r) => cache.delete(r)));
  await self.clients.claim();
})()));

self.addEventListener("message", (e) => { if (e.data === "assumir") self.skipWaiting(); });

self.addEventListener("fetch", (e) => {
  const u = new URL(e.request.url);
  if (e.request.method !== "GET" || !u.href.startsWith(BASE) || u.searchParams.has("baixar")) return;
  let c = decodeURIComponent(u.href.slice(BASE.length).split(/[?#]/)[0]);
  if (CASA === "roque" && c.startsWith("teste/")) return; // a versão de teste tem o próprio serviço
  if (e.request.mode === "navigate" && !LISTA[c]) c = "index.html";
  if (!LISTA[c]) return;
  e.respondWith((async () => (await (await caches.open(CASA)).match(chave(c))) ?? fetch(e.request))());
});
