// Puzzles: resolver pela solução da base, errar, dica, solução, perfis e pontuação salva.
const b = require("./base.cjs"), fs = require("node:fs"), path = require("node:path"); const { confere } = b;
const base = new Map(fs.readFileSync(path.join(__dirname, "../../public/dados/puzzles.txt"), "utf8").trim().split("\n").map((l) => { const [, fen, lances, r] = l.split("|"); return [fen, { lances: lances.split(" "), rating: +r }]; }));
(async () => {
  const s = await b.servir(), { nav, p, erros } = await b.abrir(s.url), pontos = async () => +(await p.locator(".placar-puzzle output").textContent());
  await p.addInitScript(() => { window.__sons = 0; const f = AudioBufferSourceNode.prototype.start; AudioBufferSourceNode.prototype.start = function (...a) { window.__sons++; return f.apply(this, a); }; }); await p.reload();
  await p.locator(".cartao.puz").tap(); await p.waitForSelector(".tabuleiro[data-fen]"); confere(await pontos() === 400, "começa com 400");
  const ler = async () => { await p.waitForSelector(".recado.abrindo"); const f = await b.fen(p), z = base.get(f); if (!z) throw new Error("puzzle fora da base " + f); await p.waitForSelector(".recado.jogando"); return z; };
  const { Chess } = await import("chess.js");
  const resolver = async (z, fen0) => { const c = new Chess(fen0); c.move(z.lances[0]); for (let k = 1; k < z.lances.length; k += 2) { const alvo = c.fen(); for (let i = 0; i < 100 && (await b.fen(p)) !== alvo; i++) await p.waitForTimeout(30); await p.waitForTimeout(30); await b.tocar(p, z.lances[k]); c.move(z.lances[k]); if (c.isCheckmate()) break; if (z.lances[k + 1]) c.move(z.lances[k + 1]); } await p.waitForSelector(".recado.resolvido"); };
  let ant = 400; const ratings = [];
  const fenDe = (z) => [...base].find(([, v]) => v === z)[0];
  for (let i = 0; i < 8; i++) { const z = await ler(); ratings.push(z.rating); await resolver(z, fenDe(z)); const n = await pontos(); if (n <= ant) throw new Error("não ganhou pontos"); ant = n; if (i === 0) await p.screenshot({ path: `${process.env.FOTOS ?? "/tmp"}/puz-certo.png` }); await p.getByRole("button", { name: "Próximo puzzle" }).tap(); }
  confere(ant > 480, `8 acertos: 400 para ${ant}; puzzles de ${ratings.join(", ")}`);
  let z = await ler(); // erro proposital: um lance legal que não é o da solução nem mate
  const c = new Chess(await b.fen(p)), ruim = c.moves({ verbose: true }).find((m) => m.lan !== z.lances[1] && !m.promotion && !m.san.includes("#"));
  await b.tocar(p, ruim.lan); await p.waitForSelector(".recado.errou"); const dep = await pontos(); confere(dep < ant && dep >= 400, `errar tira pouco (${ant} para ${dep})`); await p.waitForTimeout(250); await p.screenshot({ path: `${process.env.FOTOS ?? "/tmp"}/puz-erro.png` });
  await p.getByRole("button", { name: "Tentar de novo" }).tap(); await resolver(z, fenDe(z)); confere(await pontos() === dep, "acertar depois de errar não pontua duas vezes"); await p.getByRole("button", { name: "Próximo puzzle" }).tap();
  z = await ler(); await p.getByRole("button", { name: /Dica/ }).tap(); confere(await p.locator(".marca.dica").count() === 1, "dica marca a peça"); await resolver(z, fenDe(z)); confere(await pontos() === dep, "com dica não pontua"); await p.getByRole("button", { name: "Próximo puzzle" }).tap();
  z = await ler(); await p.getByRole("button", { name: "Ver solução" }).tap(); await p.waitForTimeout(500 + z.lances.length * 850); const f = new Chess(fenDe(z)); z.lances.forEach((u) => f.move(u)); confere(await b.fen(p) === f.fen(), "mostra a solução inteira");
  const final = await pontos(); await p.reload(); await p.locator(".cartao.puz").tap(); await p.waitForSelector(".tabuleiro[data-fen]"); confere(await pontos() === final, "pontuação salva entre sessões");
  await p.getByRole("button", { name: "Voltar" }).first().tap(); await p.getByRole("button", { name: "Ajustes" }).tap(); await p.getByRole("button", { name: "Novo perfil" }).tap(); await p.getByPlaceholder("Nome").fill("Bia"); await p.getByRole("button", { name: "Salvar" }).tap();
  await p.getByRole("button", { name: "Puzzles" }).last().tap(); await p.waitForSelector(".tabuleiro[data-fen]"); confere(await pontos() === 400, "outro perfil começa em 400"); await p.waitForTimeout(900);
  const sons = await p.evaluate(() => window.__sons); confere(sons > 0, `sons tocados: ${sons}`); await p.getByRole("button", { name: "Silenciar" }).tap(); const q = await p.evaluate(() => window.__sons); await p.getByRole("button", { name: "Ver solução" }).tap(); await p.waitForTimeout(1200); confere(await p.evaluate(() => window.__sons) === q, "silenciar funciona");
  const ruins = erros.filter((e) => !/404|arquivos\.json due to access control/.test(e)); /* o segundo é o fetch cortado pelo reload do teste */ confere(!ruins.length, `sem erros no console ${ruins}`); await nav.close(); s.derrubar();
})().catch((e) => { console.error(e); process.exit(1); });
