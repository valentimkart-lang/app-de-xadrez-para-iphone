/* Service worker do Roque. Cada arquivo é guardado com o hash do conteúdo, então uma
   versão nova só baixa o que mudou e nunca mistura arquivos de versões diferentes. */
const LISTA = {"assets/bricolage-grotesque-extra-wght-normal-CgLch1Jp.woff2":["8ea17a8e12e9",7076,"nucleo"],"assets/bricolage-grotesque-latin-ext-wght-normal-DXDYb96W.woff2":["67273604749a",17340,"nucleo"],"assets/bricolage-grotesque-latin-wght-normal-BxCaGILC.woff2":["4fe7c14e28d5",45892,"nucleo"],"assets/bricolage-grotesque-vietnamese-wght-normal-BZepcnHa.woff2":["c4936da12147",8008,"nucleo"],"assets/index-Ctn8G29x.css":["bb277cfedbce",19042,"nucleo"],"assets/index-DqvILmA-.js":["3ce0a94949f4",134067,"nucleo"],"assets/maia.worker-DgUjUn1P.js":["0acfa6f1a494",126997,"nucleo"],"dados/livro.json":["57ae16ae6909",340710,"nucleo"],"dados/puzzles.txt":["ebb1d2c5b142",1598354,"nucleo"],"icones/icone-180.png":["b69e48d5eda7",4299,"nucleo"],"icones/icone-192.png":["84cdd3c07559",4571,"nucleo"],"icones/icone-512.png":["f5240d02b6d3",14931,"nucleo"],"index.html":["a1d52cdd9f7d",1146,"nucleo"],"licencas/avisos.txt":["2fc6c0eb5c04",1065,"nucleo"],"licencas/roque-e-maia-AGPL-3.0.txt":["8486a10c4393",34523,"nucleo"],"licencas/stockfish-GPL-3.0.txt":["0b383d5a63da",35821,"nucleo"],"manifest.webmanifest":["d0d94fda696b",513,"nucleo"],"motores/maia3-5m.onnx":["f7bd01b3e41d",22550022,"pesado"],"motores/ort.wasm":["4b884c203b0f",14848852,"pesado"],"motores/stockfish-19-lite-single.js":["2ecba87750dc",28360,"nucleo"],"motores/stockfish-19-lite-single.wasm":["ee4f115bdb2d",1845971,"nucleo"],"sons/acerto.mp3":["0db9a17b1199",11643,"nucleo"],"sons/captura.mp3":["a466bcf3642e",5687,"nucleo"],"sons/erro.mp3":["9cf257a24cd9",6627,"nucleo"],"sons/fim.mp3":["e02a5f8d93cb",24809,"nucleo"],"sons/inicio.mp3":["cceb544b7800",12897,"nucleo"],"sons/lance.mp3":["e0cd284e168f",5060,"nucleo"],"sons/promocao.mp3":["0c7280aaa7cd",12897,"nucleo"],"sons/roque.mp3":["1f9225807d7a",6941,"nucleo"],"sons/xeque.mp3":["aea71437f558",10389,"nucleo"],"arquivos.json":["78054947408d",0,"nucleo"]};
const BASE = new URL("./", self.location).href;
const chave = (c) => `${BASE}${c}?h=${LISTA[c][0]}`;

self.addEventListener("install", (e) => e.waitUntil((async () => {
  const cache = await caches.open("roque");
  await Promise.all(Object.keys(LISTA).filter((c) => LISTA[c][2] === "nucleo").map(async (c) => {
    if (await cache.match(chave(c))) return;
    const r = await fetch(`${BASE}${c}?v=${LISTA[c][0]}`, { cache: "no-cache" });
    if (!r.ok) throw new Error(`${c}: ${r.status}`);
    await cache.put(chave(c), r);
  }));
})()));

self.addEventListener("activate", (e) => e.waitUntil((async () => {
  const cache = await caches.open("roque"), valem = new Set(Object.keys(LISTA).map(chave));
  await Promise.all((await cache.keys()).filter((r) => !valem.has(r.url)).map((r) => cache.delete(r)));
  await self.clients.claim();
})()));

self.addEventListener("message", (e) => { if (e.data === "assumir") self.skipWaiting(); });

self.addEventListener("fetch", (e) => {
  const u = new URL(e.request.url);
  if (e.request.method !== "GET" || !u.href.startsWith(BASE) || u.searchParams.has("baixar")) return;
  let c = decodeURIComponent(u.href.slice(BASE.length).split(/[?#]/)[0]);
  if (e.request.mode === "navigate" && !LISTA[c]) c = "index.html";
  if (!LISTA[c]) return;
  e.respondWith((async () => (await (await caches.open("roque")).match(chave(c))) ?? fetch(e.request))());
});
