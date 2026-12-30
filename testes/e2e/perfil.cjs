// Perfil do bot: busca de partidas novas (API simulada), análise que continua de onde parou, prova, arquivo no lugar da API e versões.
const fs = require("node:fs"), path = require("node:path"), b = require("./base.cjs"), { confere } = b, F = process.env.FOTOS, EU = "pessoa-teste";
const PERFIS = path.join(__dirname, "../../src/bots/perfis"), BOT = require(`${PERFIS}/${process.env.BOT ?? "valentim"}.json`), PESSOAS = fs.readdirSync(PERFIS).filter((f) => f.endsWith(".modelo.json")).length;
const APRENDIZADO = `bots/${BOT.id}-aprendizado.json`, { visto } = JSON.parse(fs.readFileSync(path.join(__dirname, "../../public", APRENDIZADO), "utf8")), VERSOES = require(`${PERFIS}/${BOT.id}.versoes.json`);
(async () => {
  const { partida } = await import("../apoio/partidas.mjs"), s = await b.servir(), { nav, ctx, p, erros } = await b.abrir(s.url);
  const ancora = partida(20, visto, EU), novas = [0, 1, 2, 3].map((i) => partida(i, visto + 5000 + i * 900, EU)), blitz = partida(9, visto + 9000, EU, "180+2"); let modo = "ok", pedidos = 0;
  // O Playwright não alcança pedidos de página com service worker, então a API é trocada dentro da página.
  await p.exposeFunction("__api", (u) => { pedidos++; if (modo === "recusa") return { status: 403, corpo: {} }; return { status: 200, corpo: u.endsWith("/archives") ? { archives: [`https://api.chess.com/pub/player/${EU}/games/${new Date(visto * 1000).toISOString().slice(0, 7).replace("-", "/")}`] } : { games: modo === "outro" ? novas : [ancora, ...novas, blitz] } }; });
  const trocar = () => { const f = window.fetch; window.fetch = async (u, o) => { if (!String(u).startsWith("https://api.chess.com/")) return f(u, o); const r = await window.__api(String(u)); return new Response(JSON.stringify(r.corpo), { status: r.status }); }; };
  await p.addInitScript(trocar); await p.evaluate(trocar);
  const foto = async (n) => { if (F) { await p.waitForTimeout(150); await p.screenshot({ path: `${F}/perfil-${n}.png` }); } };
  const guardados = () => p.evaluate(() => new Promise((ok) => { const r = indexedDB.open("roque", 1); r.onsuccess = () => { const q = r.result.transaction("bots").objectStore("bots").getAll(); q.onsuccess = () => ok(q.result.map((x) => ({ id: x.id, visto: x.visto, contador: x.contador, prova: x.prova?.length, feitas: x.feitas && Object.keys(x.feitas).length, versao: x.versao }))); }; }));
  const abrir = async () => { await b.abrirBot(p, BOT.nome); await p.getByRole("button", { name: "Versões e atualização" }).tap(); await p.waitForSelector(".perfil-bot"); };
  const botao = p.getByRole("button", { name: "Atualizar com partidas novas" });

  await abrir(); await foto("inicio");
  confere(await botao.isDisabled(), "sem usuário o botão espera"); await p.getByLabel("Usuário no chess.com").fill(EU);
  modo = "recusa"; await botao.tap(); await p.waitForSelector("[role=alert]"); confere((await p.locator("[role=alert]").innerText()).includes("403") && await p.getByRole("button", { name: "Escolher arquivo" }).isVisible(), "recusa do chess.com oferece o arquivo"); await foto("recusa");
  modo = "outro"; await botao.tap(); await p.waitForFunction(() => document.querySelector("[role=alert]")?.textContent.includes("Confira se o usuário")); confere(true, "partidas de outra pessoa são recusadas");
  modo = "ok"; await botao.tap(); await p.waitForSelector(".novas"); const txt = await p.locator(".rola").innerText();
  confere(await p.locator(".novas .linha").count() === 4 && txt.includes("4 partidas novas") && txt.includes("1 partida de outro ritmo"), "lista só as rapid novas"); confere(/rival-0[\s\S]*Rapid 10\+0, brancas, Philidor/.test(txt) && txt.includes("Vitória, mate"), "horário, ritmo, cor, adversário, resultado e abertura"); await foto("novas");

  await p.getByRole("button", { name: "Analisar 4 partidas" }).tap(); await p.waitForSelector(".andamento", { timeout: 20000 });
  for (let i = 0; i < 400 && !(await guardados()).some((x) => x.feitas >= 1); i++) await p.waitForTimeout(50); await foto("analisando");
  await p.getByRole("button", { name: "Parar" }).tap(); await botao.waitFor(); await p.reload(); await p.waitForSelector(".tela"); await abrir();
  confere(await p.getByLabel("Usuário no chess.com").inputValue() === EU, "lembra o usuário"); await botao.tap(); await p.getByRole("button", { name: "Analisar 4 partidas" }).tap();
  await p.waitForFunction(() => Number(document.querySelector(".andamento")?.value) >= 5, null, { timeout: 20000 }); confere(true, "continua da última partida pronta");
  await p.waitForSelector(".nota-bot[role=status]", { timeout: 60000 }); const fim = await p.locator(".rola").innerText(); await foto("resultado");
  confere(fim.includes("O bot não mudou") && fim.includes("1 de 6") && fim.includes("3 partidas entraram"), "com pouca prova, guarda o aprendizado e mantém o bot"); confere(await p.locator(".comparar tbody tr").count() === 5 && fim.includes("Onde o bot anterior jogaria diferente"), "tabela e diferenças com partida e lance");
  let g = await guardados(); confere(g.find((x) => x.id === `aprendizado:${BOT.id}`).contador === 4 && !g.some((x) => x.id.startsWith("analise:")), "progresso guardado e análise temporária apagada");
  await p.getByRole("button", { name: "Concluir" }).tap(); await botao.tap(); await p.waitForFunction(() => document.querySelector(".nota-bot")?.textContent.includes("Nenhuma partida rapid")); confere(true, "não conta a mesma partida duas vezes"); await p.getByRole("button", { name: "Voltar", exact: true }).last().tap();

  modo = "recusa"; const mais = partida(5, visto + 20000, EU); await botao.tap(); await p.getByRole("button", { name: "Escolher arquivo" }).waitFor();
  await p.locator("input[type=file]").setInputFiles({ name: "mes.pgn", mimeType: "application/octet-stream", buffer: Buffer.from([ancora, ...novas, mais].map((x) => x.pgn).join("\n\n\n")) }); await p.waitForSelector(".novas"); confere(await p.locator(".novas .linha").count() === 1, "o arquivo PGN serve no lugar da API"); await p.getByRole("button", { name: "Voltar", exact: true }).last().tap();

  const op = p.getByRole("radiogroup", { name: "Versão do bot" }).getByRole("radio"); confere(await op.count() === VERSOES.length && await op.first().getAttribute("aria-checked") === "true", "a versão nova vem ligada");
  if (VERSOES.length > 1) {
  await op.nth(1).scrollIntoViewIfNeeded(); await op.nth(1).tap(); await p.waitForFunction(() => document.querySelectorAll("[aria-label='Versão do bot'] [role=radio]")[1].getAttribute("aria-checked") === "true"); await foto("versoes");
  await p.reload(); await p.waitForSelector(".tela"); await abrir(); confere(await op.nth(1).getAttribute("aria-checked") === "true", "a versão anterior continua ligada depois de reabrir");
  }
  await p.getByRole("button", { name: "Voltar" }).first().tap(); await p.getByRole("button", { name: "Voltar" }).first().tap(); await p.waitForSelector(".cartao-bot"); confere(await p.locator(".cartao-bot").count() === 1 + PESSOAS, "versões guardadas não aparecem como bots"); await p.locator(".cartao-bot", { hasText: BOT.nome }).tap(); await p.getByRole("button", { name: "Jogar", exact: true }).tap(); await p.waitForSelector(".tabuleiro");
  const ruins = erros.filter((e) => !/403|Failed to load/i.test(e)); confere(!ruins.length, `sem erros no console ${ruins}`); console.log(`  ${pedidos} pedidos à API simulada`); await nav.close(); process.exit(0);
})().catch((e) => { console.error(e); process.exit(1); });
