// Peças, cores e movimento: escolha, persistência, uso na partida e deslize medido quadro a quadro.
const b = require("./base.cjs"), { webkit, devices } = require("playwright"); const { confere } = b;
const foto = (p, n) => process.env.FOTOS && p.screenshot({ path: `${process.env.FOTOS}/${n}.png` });
/** Posições distintas que a peça ocupou entre sair e chegar. */
const medir = async (p, uci, jogar = () => b.tocar(p, uci)) => {
  await p.evaluate(() => { window.__q = []; window.__para = false; const t0 = performance.now(), f = () => {
    window.__q.push([performance.now() - t0, ...[...document.querySelectorAll(".peca")].map((e) => { const r = e.getBoundingClientRect(); return `${e.dataset.peca}:${r.left.toFixed(1)},${r.top.toFixed(1)}`; })]);
    if (!window.__para) requestAnimationFrame(f); }; f(); });
  await jogar(); await p.waitForTimeout(600);
  return p.evaluate((casa) => { window.__para = true; const v = window.__q.map((q) => [q[0], q.find((x) => typeof x === "string" && x.startsWith(casa + ":"))]);
    const i = v.findLastIndex((x, k) => k && x[1] !== v[k - 1][1]), fim = v[i], ini = v.find((x) => x[1] && v.indexOf(x) > 0 && x[1] !== fim[1] && v.slice(v.indexOf(x), i).every((y) => y[1]));
    return { passos: new Set(v.slice(ini ? v.indexOf(ini) : i).map((x) => x[1])).size, ms: ini ? Math.round(fim[0] - ini[0]) : 0 }; }, uci.slice(2, 4));
};
const local = async (p) => { await p.locator(".cartao.local").tap(); await p.getByRole("button", { name: "Jogar", exact: true }).tap(); await p.waitForTimeout(300); };
const partes = {
  async escolhas(s) {
    const { nav, p, erros } = await b.abrir(s.url, { config: { ritmoLocal: { base: null, incremento: 0 } } });
    await p.getByRole("button", { name: "Ajustes" }).tap(); await p.getByRole("button", { name: /Tabuleiro e peças/ }).tap();
    await p.waitForFunction(() => document.querySelectorAll(".conjuntos img").length === 124 && [...document.querySelectorAll(".conjuntos img")].every((i) => i.complete && i.naturalWidth > 0)); confere(true, "31 conjuntos carregados"); await foto(p, "pecas");
    const srcs = await p.evaluate(() => new Set([...document.querySelectorAll(".conjuntos img")].map((i) => i.src)).size); confere(srcs === 124, "nenhuma peça repetida entre conjuntos");
    await p.getByRole("button", { name: "Madeira" }).tap(); await p.waitForTimeout(150); confere(await p.locator(".vitrine .peca[src^='data:image/webp']").count() === 18, "o tabuleiro de cima usa o conjunto escolhido"); await foto(p, "madeira");
    await p.getByRole("tab", { name: "Cores" }).tap(); const cor = (n = "escura") => p.evaluate((n) => document.documentElement.style.getPropertyValue("--casa-" + n), n);
    const d = await p.locator(".disco").boundingBox(), em = (g, r) => [d.x + d.width / 2 * (1 + r * Math.cos(g * Math.PI / 180)), d.y + d.height / 2 * (1 - r * Math.sin(g * Math.PI / 180))];
    await p.touchscreen.tap(...em(120, .7)); let [r, g, a] = (await cor()).match(/\w\w/g).map((x) => parseInt(x, 16)); confere(g > r && g > a && Math.abs(r - a) < 8, `roda: toque no verde dá verde (${await cor()})`);
    await p.mouse.move(...em(120, .7)); await p.mouse.down(); await p.mouse.move(...em(60, .7), { steps: 5 }); await p.mouse.move(...em(270, .6), { steps: 5 }); await p.mouse.up(); [r, g, a] = (await cor()).match(/\w\w/g).map((x) => parseInt(x, 16)); confere(a > r && r > g, `roda: arrastar até o roxo (${await cor()})`); await foto(p, "roda");
    const pixel = await p.locator(".tabuleiro").evaluate((e) => getComputedStyle(e).backgroundImage); confere(pixel.includes(`rgb(${r}, ${g}, ${a})`), "o tabuleiro muda junto");
    await p.getByRole("tab", { name: "Barras" }).tap(); await p.getByLabel("Matiz").fill("20"); await p.getByLabel("Saturação").fill("60"); await p.getByLabel("Brilho").fill("55"); confere(await cor() === "#8c5438", `barras (${await cor()})`); await foto(p, "barras");
    await p.getByLabel("Brilho").fill("0"); await p.getByLabel("Brilho").fill("55"); confere(await cor() === "#8c5438", "passar pelo preto não perde a cor");
    await p.getByRole("tab", { name: "Casas claras" }).tap(); await p.getByLabel("Brilho").fill("95"); confere(await cor("clara") !== "#e9dcc0" && await cor() === "#8c5438", "casas claras mudam em separado");
    await p.getByRole("button", { name: "Voltar" , exact: true }).tap(); await p.getByRole("button", { name: "Jogar" }).tap(); await local(p); await b.tocar(p, "e2e4"); await b.pecasNoLugar(p); await p.touchscreen.tap(...await b.xy(p, "g8")); await p.waitForTimeout(100); await foto(p, "partida");
    await p.getByRole("button", { name: "Opções" }).tap(); await p.getByRole("button", { name: "Tabuleiro e peças" }).tap(); await p.getByRole("button", { name: "Neon" }).tap(); await p.getByRole("button", { name: "Voltar", exact: true }).tap(); confere((await b.fen(p)).includes("4P3"), "muda as peças no meio da partida e volta para ela"); await foto(p, "partida-neon");
    await p.reload(); await p.waitForSelector(".tela"); confere(await cor() === "#8c5438" && await p.locator(".cartao img[src^='data:image/webp']").count() === 4, "peças e cores continuam depois de fechar e abrir");
    await p.getByRole("button", { name: "Ajustes" }).tap(); await p.getByRole("button", { name: /Tabuleiro e peças/ }).tap(); await p.getByRole("tab", { name: "Cores" }).tap(); await p.getByRole("button", { name: "Voltar às cores originais" }).tap(); confere(await cor() === "#5f8c94" && await cor("clara") === "#e9dcc0", "volta às cores originais");
    confere(!erros.length, `sem erros no console ${erros}`); await nav.close();
  },
  async movimento(s) {
    for (const reducedMotion of ["no-preference", "reduce"]) {
      const nav = await webkit.launch(), ctx = await nav.newContext({ ...devices["iPhone 15 Pro"], reducedMotion }), { p, erros } = await b.abrir(s.url, { contexto: ctx, config: { ritmoLocal: { base: null, incremento: 0 } } });
      await local(p); const m = await medir(p, "e2e4"); confere(m.passos >= 6 && m.ms > 130, `${reducedMotion}: lance desliza (${m.passos} posições em ${m.ms} ms)`);
      await b.tocar(p, "d7d5"); await p.waitForTimeout(300);
      const cap = await medir(p, "e4d5", async () => { await b.tocar(p, "e4d5"); confere(await p.locator(".capturada").evaluate((e) => Number(getComputedStyle(e).opacity)) > .5, "a capturada espera a outra chegar"); });
      confere(cap.passos >= 6, `captura desliza (${cap.passos} posições)`); confere(await p.locator(".capturada").evaluate((e) => getComputedStyle(e).opacity) === "0", "e some no fim");
      for (const u of ["d8d5", "g1f3", "a7a6", "f1e2", "a6a5"]) { await b.tocar(p, u); await p.waitForTimeout(280); }
      const torre = await medir(p, "e1f1", () => b.tocar(p, "e1g1")); confere(torre.passos >= 6, `no roque a torre também desliza (${torre.passos} posições)`); await b.pecasNoLugar(p);
      await p.waitForTimeout(100); await b.arrastar(p, "h7h5"); await b.pecasNoLugar(p); const volta = await medir(p, "h5h7", () => p.locator(".acoes").getByRole("button", { name: "Voltar" }).tap()); confere(volta.passos >= 6, `voltar um lance desliza (${volta.passos} posições)`);
      confere(!erros.length, `sem erros no console ${erros}`); await nav.close();
    }
    const { nav, p } = await b.abrir(s.url, { config: { ritmoLocal: { base: null, incremento: 0 }, animacao: "sem" } }); await local(p); const m = await medir(p, "e2e4"); confere(m.passos <= 2, `"Sem animação" vai direto (${m.passos})`); await nav.close();
  },
  async bot(s) {
    const { nav, p, erros } = await b.abrir(s.url, { config: { cor: "w", nivelBot: 700, ritmo: { base: 180000, incremento: 2000 }, pecas: "cristal" } });
    await p.locator(".cartao.bot").tap(); await p.getByRole("button", { name: "Jogar", exact: true }).tap(); await b.tocar(p, "a2a3"); await b.esperarFen(p, " w ", 40000); await p.waitForTimeout(400);
    const antes = await b.fen(p); const meu = await medir(p, "e2e4"); confere(meu.passos >= 6, `contra o bot, o seu lance desliza (${meu.passos} posições em ${meu.ms} ms)`);
    await b.esperarFen(p, " w ", 20000); await p.waitForTimeout(400); await p.evaluate(() => { window.__m = new Map(); window.__fim = false; const f = () => { document.querySelectorAll('.peca[data-cor="b"]').forEach((e) => { const r = e.getBoundingClientRect(), k = e.src + e.dataset.peca; if (!window.__m.has(e)) window.__m.set(e, new Set()); window.__m.get(e).add(`${r.left.toFixed(1)},${r.top.toFixed(1)}`); }); if (!window.__fim) requestAnimationFrame(f); }; f(); });
    await b.tocar(p, "h2h3"); await b.esperarFen(p, " w ", 20000); await p.waitForTimeout(400); const n = await p.evaluate(() => { window.__fim = true; return Math.max(...[...window.__m.values()].map((x) => x.size)); }); confere(antes && n >= 6, `o lance do bot desliza (${n} posições)`);
    confere(!erros.length, `sem erros no console ${erros}`); await nav.close();
  },
};
(async () => { const s = await b.servir(); for (const n of process.env.PARTE ? [process.env.PARTE] : Object.keys(partes)) await partes[n](s); s.derrubar(); })().catch((e) => { console.error(e); process.exit(1); });
