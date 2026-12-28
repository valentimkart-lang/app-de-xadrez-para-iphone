// Instalação do serviço offline, download com progresso, servidor derrubado e atualização de versão.
const b = require("./base.cjs"), fs = require("node:fs"), os = require("node:os"), path = require("node:path"); const { confere } = b;
(async () => {
  const s = await b.servir(), { nav, ctx, p, erros } = await b.abrir(s.url, { config: { cor: "w", nivelBot: 1200 } });
  await p.getByRole("button", { name: "Baixar" }).tap(); await p.waitForSelector(".offline.ok", { timeout: 40000 }); confere(true, "bot baixado");
  const guardado = await p.evaluate(async () => { const c = await caches.open("roque"); return (await c.keys()).length; }); console.log("  arquivos guardados:", guardado);
  // Versão nova: muda o index e espera o aviso.
  const v2 = fs.mkdtempSync(path.join(os.tmpdir(), "roque-")); fs.cpSync(s.raiz, v2, { recursive: true });
  const novoHash = "abcabcabcabc", lista = JSON.parse(fs.readFileSync(path.join(v2, "arquivos.json"), "utf8")), velho = lista["index.html"][0];
  fs.writeFileSync(path.join(v2, "index.html"), fs.readFileSync(path.join(v2, "index.html"), "utf8").replace("<title>Roque</title>", "<title>Roque 2</title>"));
  for (const f of ["sw.js", "arquivos.json"]) fs.writeFileSync(path.join(v2, f), fs.readFileSync(path.join(v2, f), "utf8").replaceAll(velho, novoHash)); s.raiz = v2;
  await p.evaluate(async () => { const r = await navigator.serviceWorker.getRegistration(); await r.update(); }); await p.waitForSelector(".nova-versao", { timeout: 15000 }); confere(await p.title() === "Roque", "versão nova espera o toque");
  await p.locator(".nova-versao").tap(); await p.waitForFunction(() => document.title === "Roque 2", null, { timeout: 15000 }); confere(true, "atualiza depois do toque"); await p.waitForSelector(".offline.ok"); confere(true, "o bot baixado foi aproveitado na versão nova");
  s.derrubar(); fs.rmSync(v2, { recursive: true }); await p.waitForTimeout(300);
  await p.reload(); await p.waitForSelector(".cartao.bot"); confere(true, "abre com o servidor fora do ar");
  await p.locator(".cartao.bot").tap(); await p.getByRole("button", { name: "Jogar", exact: true }).tap(); await p.waitForSelector(".tabuleiro"); for (const u of ["e2e4", "g1f3", "b1c3"]) { await b.tocar(p, u); await b.esperarFen(p, " b ", 2000).catch(() => {}); await b.esperarFen(p, " w ", 30000); } confere(true, "bot joga sem servidor");
  await p.getByRole("button", { name: "Opções" }).tap(); await p.getByRole("button", { name: "Desistir" }).tap(); await p.getByRole("button", { name: "Desistir" }).tap(); await p.getByRole("button", { name: "Revisar partida" }).tap(); await p.waitForSelector(".resumo", { timeout: 40000 }); confere(true, "revisão sem servidor");
  await p.getByRole("button", { name: "Voltar" }).first().tap(); await p.locator(".cartao.puz").tap(); await p.waitForSelector(".tabuleiro[data-fen]"); confere(true, "puzzles sem servidor");
  await p.getByRole("button", { name: "Voltar" }).first().tap(); await p.locator(".menu").getByRole("button", { name: "Aberturas" }).tap(); await p.getByRole("tab", { name: "Pretas" }).tap(); await p.locator(".cartao-ab").first().tap(); await p.getByRole("button", { name: /^Aula/ }).tap(); await p.getByRole("button", { name: "Ver a linha principal" }).tap(); await p.waitForSelector(".comentario"); await p.getByRole("button", { name: "Avançar" }).tap(); confere(true, "aberturas sem servidor");
  const ruins = erros.filter((e) => !/404|Could not connect/.test(e)); confere(!ruins.length, `sem erros no console ${ruins}`); await nav.close();
})().catch((e) => { console.error(e); process.exit(1); });
