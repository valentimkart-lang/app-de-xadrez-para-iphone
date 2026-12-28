/* Service worker do Roque. Cada arquivo é guardado com o hash do conteúdo, então uma
   versão nova só baixa o que mudou e nunca mistura arquivos de versões diferentes. */
const LISTA = {"assets/bricolage-grotesque-extra-wght-normal-CgLch1Jp.woff2":["8ea17a8e12e9",7076,"nucleo"],"assets/bricolage-grotesque-latin-ext-wght-normal-DXDYb96W.woff2":["67273604749a",17340,"nucleo"],"assets/bricolage-grotesque-latin-wght-normal-BxCaGILC.woff2":["4fe7c14e28d5",45892,"nucleo"],"assets/bricolage-grotesque-vietnamese-wght-normal-BZepcnHa.woff2":["c4936da12147",8008,"nucleo"],"assets/index-BVyNHX9z.js":["8b9471981b76",282724,"nucleo"],"assets/index-C5V_W1d7.css":["bd44e7e42587",22411,"nucleo"],"assets/maia.worker-DgUjUn1P.js":["0acfa6f1a494",126997,"nucleo"],"bots/valentim.jpg":["64ed836c3295",44388,"nucleo"],"dados/livro.json":["57ae16ae6909",340710,"nucleo"],"dados/puzzles.txt":["ebb1d2c5b142",1598354,"nucleo"],"icones/icone-180.png":["b69e48d5eda7",4299,"nucleo"],"icones/icone-192.png":["84cdd3c07559",4571,"nucleo"],"icones/icone-512.png":["f5240d02b6d3",14931,"nucleo"],"index.html":["b8c5e62c343e",1146,"nucleo"],"licencas/avisos.txt":["552adbc83709",1351,"nucleo"],"licencas/roque-e-maia-AGPL-3.0.txt":["8486a10c4393",34523,"nucleo"],"licencas/stockfish-GPL-3.0.txt":["0b383d5a63da",35821,"nucleo"],"manifest.webmanifest":["d0d94fda696b",513,"nucleo"],"motores/maia3-5m.onnx":["f7bd01b3e41d",22550022,"pesado"],"motores/ort.wasm":["4b884c203b0f",14848852,"pesado"],"motores/stockfish-19-lite-single.js":["2ecba87750dc",28360,"nucleo"],"motores/stockfish-19-lite-single.wasm":["ee4f115bdb2d",1845971,"nucleo"],"pecas/bauhaus.json":["93842459c032",51257,"nucleo"],"pecas/cartoon.json":["9505bb6b54eb",80921,"nucleo"],"pecas/contorno.json":["d72c2ad12574",72645,"nucleo"],"pecas/cristal.json":["f71a0e7d3864",91621,"nucleo"],"pecas/duotone.json":["d16ed5622b6d",57069,"nucleo"],"pecas/egipcio.json":["1966849d5b5f",91029,"nucleo"],"pecas/estencil.json":["d3397fc92234",60293,"nucleo"],"pecas/geometrico.json":["182e98a35c9e",53701,"nucleo"],"pecas/gotico.json":["2a05c8f329fb",74421,"nucleo"],"pecas/icone.json":["37d58c327dba",68733,"nucleo"],"pecas/linha-unica.json":["bef4d0798a86",62233,"nucleo"],"pecas/madeira.json":["b3ab4210a688",80521,"nucleo"],"pecas/medieval.json":["706cdffa7452",77865,"nucleo"],"pecas/neon.json":["371f2e883581",140949,"nucleo"],"pecas/nordico.json":["06052a9672b8",54053,"nucleo"],"pecas/papel.json":["64ae25b0e38d",55881,"nucleo"],"pecas/pixel.json":["fe177c951d98",57877,"nucleo"],"pecas/silhueta.json":["9480e84349a6",49041,"nucleo"],"pecas/steampunk.json":["cdefd8faccf2",91257,"nucleo"],"pecas/totem.json":["3f7557c5fba2",57197,"nucleo"],"sons/acerto.mp3":["0db9a17b1199",11643,"nucleo"],"sons/captura.mp3":["a466bcf3642e",5687,"nucleo"],"sons/erro.mp3":["9cf257a24cd9",6627,"nucleo"],"sons/fim.mp3":["e02a5f8d93cb",24809,"nucleo"],"sons/inicio.mp3":["cceb544b7800",12897,"nucleo"],"sons/lance.mp3":["e0cd284e168f",5060,"nucleo"],"sons/promocao.mp3":["0c7280aaa7cd",12897,"nucleo"],"sons/roque.mp3":["1f9225807d7a",6941,"nucleo"],"sons/xeque.mp3":["aea71437f558",10389,"nucleo"],"arquivos.json":["b436b0416e56",0,"nucleo"]};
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
