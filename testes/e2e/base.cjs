// Apoio dos testes em WebKit: servidor igual ao GitHub Pages (subpasta, sem COOP/COEP) e gestos no tabuleiro.
const http = require("node:http"), fs = require("node:fs"), path = require("node:path");
const { webkit, devices } = require("playwright");
const DIST = path.resolve(process.env.DIST ?? path.join(__dirname, "../../dist")), TIPOS = { html: "text/html", js: "text/javascript", css: "text/css", wasm: "application/wasm", json: "application/json", png: "image/png", mp3: "audio/mpeg", woff2: "font/woff2", webmanifest: "application/manifest+json", txt: "text/plain; charset=utf-8" };

exports.servir = (raiz = DIST) => new Promise((ok) => {
  const s = http.createServer((q, r) => {
    let c = decodeURIComponent(new URL(q.url, "http://x").pathname);
    if (!c.startsWith("/roque/")) { r.writeHead(404); return r.end(); }
    c = c.slice(7); if (!c || c.endsWith("/")) c += "index.html"; const f = path.join(s.raiz, c);
    if (!fs.existsSync(f)) { r.writeHead(404); return r.end(); }
    r.writeHead(200, { "Content-Type": TIPOS[c.split(".").pop()] ?? "application/octet-stream", "Content-Length": fs.statSync(f).size, "Cache-Control": "max-age=600" });
    fs.createReadStream(f).pipe(r);
  });
  s.raiz = raiz; const abertos = new Set(); s.on("connection", (c) => { abertos.add(c); c.on("close", () => abertos.delete(c)); });
  s.derrubar = () => { s.close(); abertos.forEach((c) => c.destroy()); };
  s.listen(0, () => { s.url = `http://localhost:${s.address().port}/roque/`; ok(s); });
});

exports.abrir = async (url, { aparelho = "iPhone 15 Pro", viewport, config = {}, contexto } = {}) => {
  const nav = contexto ? null : await webkit.launch();
  const ctx = contexto ?? await nav.newContext({ ...devices[aparelho], ...(viewport && { viewport, screen: viewport }), locale: "pt-BR" });
  const p = await ctx.newPage(), erros = [];
  p.on("pageerror", (e) => erros.push(`pageerror: ${e.message}`)); p.on("console", (m) => { if (m.type() === "error") erros.push(`console: ${m.text()}`); });
  p.on("crash", () => erros.push("a página caiu"));
  await p.addInitScript((c) => { if (!localStorage.getItem("roque.config")) localStorage.setItem("roque.config", JSON.stringify({ pulouInstalar: true, ...c })); }, config);
  await p.goto(url); await p.waitForSelector(".tela");
  return { nav, ctx, p, erros };
};

const xy = async (p, casa) => {
  const t = await p.locator(".tabuleiro").boundingBox(), virado = (await p.locator(".coordenadas .lin").first().textContent()) === "1";
  let x = casa.charCodeAt(0) - 97, y = 8 - Number(casa[1]); if (virado) { x = 7 - x; y = 7 - y; }
  return [t.x + (x + 0.5) * t.width / 8, t.y + (y + 0.5) * t.height / 8];
};
exports.xy = xy;
exports.fen = (p) => p.locator(".tabuleiro").getAttribute("data-fen");
exports.tocar = async (p, uci) => {
  await p.touchscreen.tap(...await xy(p, uci.slice(0, 2))); await p.touchscreen.tap(...await xy(p, uci.slice(2, 4)));
  if (uci[4]) await p.getByRole("button", { name: `Promover a ${{ q: "dama", r: "torre", b: "bispo", n: "cavalo" }[uci[4]]}` }).tap();
};
exports.arrastar = async (p, uci) => {
  const [a, b] = [await xy(p, uci.slice(0, 2)), await xy(p, uci.slice(2, 4))];
  await p.mouse.move(...a); await p.mouse.down(); await p.mouse.move((a[0] + b[0]) / 2, (a[1] + b[1]) / 2, { steps: 4 }); await p.mouse.move(...b, { steps: 4 }); await p.mouse.up();
};
exports.esperarFen = async (p, trecho, ms = 5000) => { const t = Date.now(); while (Date.now() - t < ms) { if ((await exports.fen(p)).includes(trecho)) return; await p.waitForTimeout(40); } throw new Error(`esperava "${trecho}", veio "${await exports.fen(p)}"`); };
/** Cada peça precisa estar desenhada na casa que o FEN diz. */
exports.pecasNoLugar = async (p) => {
  await p.waitForTimeout(260);
  const { Chess } = await import("chess.js"), c = new Chess(await exports.fen(p), { skipValidation: true }); let n = 0;
  for (const el of await p.locator(".peca").all()) {
    const casa = await el.getAttribute("data-peca"), cx = await el.boundingBox(), [x, y] = await xy(p, casa); n++;
    if (Math.hypot(cx.x + cx.width / 2 - x, cx.y + cx.height / 2 - y) > 2) throw new Error(`FALHOU: peça de ${casa} desenhada fora do lugar`);
    if (!c.get(casa)) throw new Error(`FALHOU: peça sobrando em ${casa}`);
  }
  if (n !== c.board().flat().filter(Boolean).length) throw new Error("FALHOU: número de peças"); console.log(`  ok  ${n} peças desenhadas no lugar`);
};
/** Da tela inicial até a página de um bot; "Bot" é o genérico. */
exports.abrirBot = async (p, nome = "Bot") => { await p.locator(".cartao.bot").tap(); await p.locator(".cartao-bot").filter({ has: p.locator("strong", { hasText: new RegExp(`^${nome}$`) }) }).tap(); await p.waitForSelector(".capa-bot"); };
exports.confere = (cond, nome) => { if (!cond) throw new Error(`FALHOU: ${nome}`); console.log(`  ok  ${nome}`); };
