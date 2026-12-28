// Cópia dos dados, perfis, bot importado aparecendo sem mudar a interface, segundo plano e gestos bloqueados.
const b = require("./base.cjs"), fs = require("node:fs"); const { confere } = b;
(async () => {
  const s = await b.servir(), { nav, p, erros } = await b.abrir(s.url, { config: { cor: "w", nivelBot: 600, ritmo: { base: 60000, incremento: 0 } } });
  await p.evaluate(() => { navigator.canShare = () => false; });
  await p.getByRole("button", { name: "Ajustes" }).tap(); await p.getByRole("button", { name: "Novo perfil" }).tap(); await p.getByPlaceholder("Nome").fill("Caio"); await p.getByPlaceholder("Rating (opcional)").fill("850"); await p.getByRole("button", { name: "Salvar" }).tap(); await p.waitForTimeout(200);
  confere((await p.locator(".perfil.ligado").innerText()).includes("rating 850"), "perfil novo com rating");
  const [d] = await Promise.all([p.waitForEvent("download"), p.getByRole("button", { name: "Guardar cópia" }).tap()]), arq = await d.path(), json = fs.readFileSync(arq, "utf8"); confere(json.includes("Caio"), "cópia dos dados");
  await p.getByRole("button", { name: "Editar Caio" }).tap(); await p.getByRole("button", { name: "Apagar perfil" }).tap(); await p.getByRole("button", { name: /Apagar mesmo/ }).tap(); await p.waitForTimeout(300); confere(await p.locator(".perfil").count() === 1, "apaga perfil com confirmação");
  await p.locator("input[type=file]").setInputFiles({ name: "c.json", mimeType: "application/json", buffer: Buffer.from(json) }); await p.waitForTimeout(400); confere(await p.locator(".perfil").count() === 2, "restaura a cópia");
  await p.locator("input[type=file]").setInputFiles({ name: "x.json", mimeType: "application/json", buffer: Buffer.from("{oi") }); await p.waitForTimeout(200); confere(await p.locator(".aviso").count() === 1, "arquivo inválido é recusado com aviso");
  await p.getByRole("button", { name: "Licenças" }).tap(); await p.waitForSelector(".pgn.alto"); confere((await p.locator(".pgn.alto").innerText()).includes("Stockfish"), "licenças"); await p.getByRole("button", { name: "Fechar" }).tap();
  // Bot importado de PGN: só entra no banco; a tela já o oferece.
  const { importarPgn } = await import("../../src/bots/importar.ts"), { perfil } = importarPgn('[Event "x"]\n[White "Zed"]\n[Black "Y"]\n[WhiteElo "900"]\n[BlackElo "900"]\n\n1. b3 e5 *\n\n[Event "y"]\n[White "Y"]\n[Black "Zed"]\n[WhiteElo "900"]\n[BlackElo "900"]\n\n1. e4 b6 *', { jogador: "Zed" });
  const copia = JSON.parse(json); copia.bots = [perfil]; await p.locator("input[type=file]").setInputFiles({ name: "c.json", mimeType: "application/json", buffer: Buffer.from(JSON.stringify(copia)) }); await p.waitForTimeout(400);
  await p.getByRole("button", { name: "Jogar" }).tap(); await p.locator(".cartao.bot").tap(); await p.getByRole("button", { name: "Zed" }).tap(); await p.getByRole("button", { name: "Jogar", exact: true }).tap(); await p.waitForSelector(".tabuleiro"); await b.tocar(p, "e2e4"); await b.esperarFen(p, " w ", 40000); confere((await b.fen(p)).startsWith("rnbqkbnr/p1pppppp/1p6"), "bot importado joga o repertório dele");
  // Segundo plano: na sua vez o tempo real corre.
  const rel = () => p.locator(".relogio").allInnerTexts(); await b.tocar(p, "d2d4"); await b.esperarFen(p, " w ", 40000);
  await p.evaluate(() => { Object.defineProperty(document, "hidden", { configurable: true, get: () => window.__fora }); window.__fora = true; document.dispatchEvent(new Event("visibilitychange")); const r = Date.now; Date.now = () => r() + 20000; window.__fora = false; document.dispatchEvent(new Event("visibilitychange")); });
  await p.waitForTimeout(200); const r = await rel(); confere(/0:(3[6-9]|40)/.test(r[1]), `20 s fora descontados do seu relógio (${r})`);
  confere(await p.evaluate(() => { const e = new Event("gesturestart", { cancelable: true }); document.dispatchEvent(e); return e.defaultPrevented && getComputedStyle(document.querySelector(".tabuleiro")).touchAction === "none" && getComputedStyle(document.body).webkitUserSelect === "none"; }), "sem zoom, rolagem ou seleção no tabuleiro");
  const ruins = erros.filter((e) => !e.includes("404")); confere(!ruins.length, `sem erros no console ${ruins}`); await nav.close(); s.derrubar();
})().catch((e) => { console.error(e); process.exit(1); });
