// Jogo local: partidas completas, regras especiais, relógio, modo mesa, persistência, PGN e histórico.
const b = require("./base.cjs"); const { confere } = b;
const LOCAL = { ritmoLocal: { base: null, incremento: 0 } };
const novo = async (p, { mesa, ritmo } = {}) => {
  await p.locator(".cartao.local").tap();
  if (ritmo) await p.getByRole("button", { name: ritmo, exact: true }).tap();
  if (mesa !== undefined && (await p.getByRole("switch", { name: /Modo mesa/ }).getAttribute("aria-checked")) !== String(mesa)) await p.getByRole("switch", { name: /Modo mesa/ }).tap();
  await p.getByRole("button", { name: "Jogar", exact: true }).tap(); await p.waitForSelector(".tabuleiro");
};
const jogar = async (p, lances) => { for (const u of lances.split(" ")) { const antes = await b.fen(p); await b.tocar(p, u); for (let i = 0; i < 50 && (await b.fen(p)) === antes; i++) await p.waitForTimeout(20); if ((await b.fen(p)) === antes) throw new Error(`lance ${u} não saiu em ${antes}`); } };
const sair = async (p) => { await p.getByRole("button", { name: "Ver tabuleiro" }).tap(); await p.getByRole("button", { name: "Voltar" }).first().tap(); await p.waitForSelector(".cartao", { timeout: 4000 }); };
const fim = async (p, titulo, motivo) => { await p.waitForSelector(".folha h2", { timeout: 4000 }); const t = await p.locator(".folha").innerText(); confere(t.includes(titulo) && t.includes(motivo), `${titulo}, por ${motivo}`); };

(async () => {
  const s = await b.servir(), { nav, ctx, p, erros } = await b.abrir(s.url, { config: LOCAL });
  // 1. Partida completa com roque dos dois lados, en passant e mate.
  await p.locator(".cartao.local").tap(); await p.getByPlaceholder("Quem joga de brancas").fill("Ana"); await p.getByPlaceholder("Quem joga de pretas").fill("Beto");
  await p.getByRole("button", { name: "Jogar", exact: true }).tap(); await p.waitForSelector(".tabuleiro");
  await b.arrastar(p, "e2e4"); await b.esperarFen(p, "4P3"); confere(true, "lance arrastando");
  await b.arrastar(p, "e7e2"); confere((await b.fen(p)).includes(" b "), "lance ilegal arrastado volta para a casa");
  const alvo = await b.xy(p, "e7"); await p.waitForTimeout(250);
  const c2 = await p.locator('[data-peca="e7"]').boundingBox(); confere(Math.abs(c2.x + c2.width / 2 - alvo[0]) < 2 && Math.abs(c2.y + c2.height / 2 - alvo[1]) < 2, "a peça volta exatamente ao lugar");
  await jogar(p, "a7a6 e4e5 d7d5 e5d6"); confere((await b.fen(p)).startsWith("rnbqkbnr/1pp1pppp/p2P4/8"), "en passant");
  await jogar(p, "e7d6 g1f3 g8f6 f1e2 f8e7 e1g1 e8g8"); confere((await b.fen(p)).includes("RNBQ1RK1 w"), "roque dos dois lados"); await b.pecasNoLugar(p);
  // Navegar pelos lances não altera a partida.
  const vivo = await b.fen(p); await p.getByRole("button", { name: "Voltar" }).last().tap(); await p.getByRole("button", { name: "Voltar" }).last().tap(); confere((await b.fen(p)) !== vivo, "volta lances");
  await b.tocar(p, "d2d4"); confere((await b.fen(p)) !== vivo, "não joga em posição antiga"); await p.locator(".lances button").last().tap(); confere((await b.fen(p)) === vivo, "retorna ao lance atual pela lista");
  // Fechar e abrir: continua.
  await p.reload(); await p.waitForSelector(".cartao.continuar"); await p.locator(".cartao.continuar").tap(); confere((await b.fen(p)) === vivo, "partida retomada depois de fechar o app");
  await p.getByRole("button", { name: "Girar" }).tap(); confere((await p.locator(".coordenadas .lin").first().textContent()) === "1", "gira o tabuleiro"); await b.pecasNoLugar(p);
  await jogar(p, "d2d4"); await p.getByRole("button", { name: "Opções" }).tap(); await p.getByRole("button", { name: "Propor empate" }).tap(); await p.getByRole("button", { name: "Recusar" }).tap(); confere(await p.locator(".folha").count() === 0, "empate recusado segue o jogo");
  await p.getByRole("button", { name: "Opções" }).tap(); await p.getByRole("button", { name: "Desistir" }).tap(); await p.getByRole("button", { name: "Beto desiste" }).tap(); await fim(p, "Ana venceu", "desistência");
  await p.getByRole("button", { name: "Exportar PGN" }).tap(); const pgn = await p.locator(".pgn").innerText(); confere(/\[White "Ana"\]/.test(pgn) && pgn.includes("exd6") && pgn.includes("O-O") && pgn.trim().endsWith("1-0"), "PGN completo");
  await p.getByRole("button", { name: "Fechar" }).tap(); await sair(p);
  // 2. Mate do louco no modo mesa.
  await novo(p, { mesa: true }); await b.pecasNoLugar(p); confere(await p.locator(".peca.virada").count() === 16 && await p.locator(".jogador.virada").count() === 1, "modo mesa vira o lado de cima");
  await p.waitForTimeout(250); await p.screenshot({ path: `${process.env.FOTOS ?? "/tmp"}/mesa.png` });
  await jogar(p, "f2f3 e7e5 g2g4"); await b.arrastar(p, "d8h4"); await fim(p, "Beto venceu", "xeque-mate"); await p.waitForTimeout(250); await p.screenshot({ path: `${process.env.FOTOS ?? "/tmp"}/fim.png` }); await sair(p);
  // 3. Promoção, afogamento, repetição, material insuficiente, 50 lances.
  const prefixo = async (fen, primeiros) => { // posição semeada já com lances, porque a tela inicial só oferece partidas com lances
    const { Partida } = await import("../../src/nucleo/partida.ts"); const e = { id: "t" + Math.random(), modo: "local", criadaEm: Date.now(), jogadores: { w: { nome: "Ana" }, b: { nome: "Beto" } }, ritmo: { base: null, incremento: 0 }, fenInicial: fen, lances: [], relogio: null, resultado: null, salvoEm: Date.now() };
    const q = new Partida(e); for (const u of primeiros.split(" ")) if (!q.jogar(u)) throw new Error("semente " + u); await p.evaluate((x) => localStorage.setItem("roque.partida", x), JSON.stringify(q.estado)); await p.reload(); await p.waitForSelector(".cartao"); if (!(await p.locator(".cartao.continuar").count())) throw new Error("sem continuar: " + await p.evaluate(() => localStorage.getItem("roque.partida"))); await p.locator(".cartao.continuar").tap(); await p.waitForSelector(".tabuleiro");
  };
  await prefixo("8/P6k/8/8/8/8/7K/8 w - - 0 1", "h2h3 h7h6"); await p.touchscreen.tap(...await b.xy(p, "a7")); await p.touchscreen.tap(...await b.xy(p, "a8")); await p.waitForSelector(".opcoes"); await p.screenshot({ path: `${process.env.FOTOS ?? "/tmp"}/promo.png` });
  await p.getByRole("button", { name: "Promover a cavalo" }).tap(); await fim(p, "Empate", "material insuficiente"); await sair(p);
  await prefixo("7k/8/8/6Q1/8/8/8/K7 w - - 0 1", "a1b1 h8h7"); await jogar(p, "b1a1 h7h8 g5g6"); await fim(p, "Empate", "afogamento"); await sair(p);
  await prefixo("4k3/8/8/8/8/8/8/R3K3 w Q - 0 1", "a1a2 e8e7"); await jogar(p, "a2a1 e7e8 a1a2 e8e7 a2a1 e7e8 a1a2"); await fim(p, "Empate", "repetição"); await sair(p);
  await prefixo("4k3/8/8/8/8/8/8/R3K3 w - - 97 80", "a1a2 e8e7"); await jogar(p, "a2a3"); await fim(p, "Empate", "50 lances"); await sair(p);
  // 4. Relógio: 1+0, conta certo, queda de seta mesmo com a tela congelada, e pausa ao fechar.
  await novo(p, { mesa: false, ritmo: "1+0" }); await jogar(p, "e2e4 e7e5"); const rel = () => p.locator(".relogio").allInnerTexts(); await p.waitForTimeout(3100); let r = await rel(); confere(r[0] === "1:00" && ["0:57", "0:56"].includes(r[1]), `relógio corre só para quem joga (${r})`);
  await p.reload(); await p.waitForTimeout(3000); await p.locator(".cartao.continuar").tap(); r = await rel(); confere(["0:57", "0:56", "0:55"].includes(r[1]), `fechado, o relógio pausa (${r})`);
  await p.evaluate(() => { const real = Date.now; const t = real(); Date.now = () => real() + 70_000; void t; }); await p.waitForTimeout(400); await fim(p, "venceu", "tempo"); await sair(p);
  // 5. Histórico.
  await p.getByRole("button", { name: "Partidas" }).tap(); await p.waitForSelector(".linha"); confere(await p.locator(".linha").count() === 7, `histórico com 7 partidas (${await p.locator(".linha").count()})`); await p.screenshot({ path: `${process.env.FOTOS ?? "/tmp"}/historico.png` });
  await p.locator(".linha").first().tap(); await p.getByRole("button", { name: "Apagar" }).tap(); await p.getByRole("button", { name: "Apagar" }).tap(); await p.waitForTimeout(300); confere(await p.locator(".linha").count() === 6, "apaga uma partida");
  const ruins = erros.filter((e) => !e.includes("404")); confere(!ruins.length, `sem erros no console ${ruins}`); await nav.close(); s.derrubar();
})().catch((e) => { console.error(e); process.exit(1); });
