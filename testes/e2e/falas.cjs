// Cada situação de fala, provocada numa posição preparada, com o bot de verdade respondendo. Uso: BOT=<id> node falas.cjs (padrão: todos os bots de pessoas)
const fs = require("node:fs"), path = require("node:path"), b = require("./base.cjs"), { confere } = b, F = process.env.FOTOS, PERFIS = path.join(__dirname, "../../src/bots/perfis");
const bots = fs.readdirSync(PERFIS).filter((f) => /^[\w-]+\.json$/.test(f)).map((f) => JSON.parse(fs.readFileSync(path.join(PERFIS, f), "utf8"))).filter((x) => x.falas && (!process.env.BOT || x.id === process.env.BOT));
const CENAS = [
  ["perda", "6k1/5ppp/8/3q4/8/8/5PPP/3R2K1 w - - 0 1", "d1d5"], // perde a dama
  ["captura", "k7/8/8/8/8/8/1Q6/6KR w - - 0 1", "b2b8"], // só pode tomar a dama
  ["xeque", "6k1/6pp/4P3/1b5K/8/8/8/R7 w - - 0 1", "a1a8"], // a única defesa dá xeque
  ["boa", "1b2rrk1/6pp/p3R3/1p1p4/8/5QqP/P1P3P1/5R1K w - - 1 28", "f3f7"], // sacrifício que gente deste nível quase nunca vê
  ["tempo", "rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1", "e2e4", { w: 50000, b: 4000 }],
  ["empate", "7k/8/8/8/8/8/3p4/4K3 w - - 0 1", "e1d2"], // sobram só os reis
];
/** O app só oferece continuar partida com algum lance, então a cena começa um lance das pretas antes. */
const antes = (Chess, fen) => {
  const alvo = fen.split(" ")[0], vira = (f) => f.replace(" w ", " b ").replace(/ \d+ \d+$/, " 0 1");
  for (const m of new Chess(vira(fen)).moves({ verbose: true })) { if (m.captured || m.piece === "p" || m.isKingsideCastle() || m.isQueensideCastle()) continue; const f = vira(m.after), c = new Chess(f); try { const v = c.move({ from: m.to, to: m.from }); if (c.fen().split(" ")[0] === alvo && !c.isGameOver()) return { fenInicial: f, lances: [{ uci: m.to + m.from, san: v.san, cor: "b", fen: c.fen() }] }; } catch { /* este não volta */ } }
  throw new Error("cena sem lance anterior: " + fen);
};
(async () => {
  const { Chess } = await import("chess.js");
  const s = await b.servir(), { nav, p, erros } = await b.abrir(s.url);
  for (const bot of bots) for (const [q, fen, lance, restante] of CENAS) {
    await p.reload(); await p.waitForSelector(".cartao.bot"); // sai da cena anterior: a tela do jogo grava a partida ao fechar
    await p.evaluate(({ bot, q, antes, restante }) => { const id = `cena-${bot.id}-${q}`, base = restante ? 60000 : null; localStorage.setItem("roque.partida", JSON.stringify({ id, modo: "bot", criadaEm: Date.now(), humano: "w", jogadores: { w: { nome: "Jogador 1" }, b: { nome: bot.nome, rating: bot.rating, bot: bot.id } }, ritmo: { base, incremento: 0 }, ...antes, relogio: restante ? { restante, ativo: "w", desde: null } : null, resultado: null, salvoEm: Date.now() })); localStorage.setItem(`roque.falas.${bot.id}`, JSON.stringify({ partida: id, lance: -20, ditas: { inicio: "x" }, antes: {} })); }, { bot, q, antes: antes(Chess, fen), restante });
    await p.reload(); await p.waitForSelector(".cartao.continuar"); await p.locator(".cartao.continuar").tap(); await p.waitForSelector(".tabuleiro"); await p.waitForTimeout(150); await b.tocar(p, lance);
    const el = p.locator(q === "empate" ? ".despedida q" : ".fala"); await el.waitFor({ timeout: 40000 }); const f = await el.innerText(); confere(bot.falas[q].includes(f), `${bot.nome}, ${q}: "${f}"`); if (F) { await p.waitForTimeout(250); await p.screenshot({ path: `${F}/cena-${bot.id}-${q}.png` }); }
    if (q !== "empate") await b.esperarFen(p, " w ", 40000);
  }
  confere(!erros.length, `sem erros no console ${erros}`); await nav.close(); process.exit(0);
})().catch((e) => { console.error(e); process.exit(1); });
