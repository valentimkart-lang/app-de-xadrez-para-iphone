// Aberturas: percorre uma trilha inteira, da primeira aula ao último desbloqueio.
// LADO=w|b (padrão w), SO=1 para parar depois da primeira abertura, DIST para outra pasta.
const b = require("./base.cjs"), fs = require("node:fs"), path = require("node:path"); const { confere } = b;
const DIST = process.env.DIST ?? path.join(__dirname, "../../dist"), LADO = process.env.LADO ?? "w", ler = (f) => fs.readFileSync(path.join(DIST, "aberturas", f), "utf8"), FOTOS = process.env.FOTOS;
const foto = (p, n) => FOTOS && p.waitForTimeout(280).then(() => p.screenshot({ path: `${FOTOS}/${n}-${LADO}.png` }));
(async () => {
  const { Chess } = await import("chess.js"), s = await b.servir(DIST), trilha = JSON.parse(ler("indice.json"))[LADO];
  const { nav, ctx, p, erros } = await b.abrir(s.url, { aparelho: process.env.APARELHO ?? "iPhone 15 Pro", config: { animacao: "sem" } });
  // Depois da primeira abertura, as pausas do adversário encolhem para o teste não demorar.
  await ctx.addInitScript(() => { const st = window.setTimeout; window.setTimeout = (f, ms, ...a) => st(f, window.__rapido && ms >= 400 && ms < 1000 ? 60 : ms, ...a); });
  await p.reload(); await p.waitForSelector(".tela");
  const botao = (n) => p.getByRole("button", { name: n }), menu = () => p.locator(".menu").getByRole("button", { name: "Aberturas" }), irTrilha = async () => { await menu().tap(); await p.getByRole("tab", { name: LADO === "w" ? "Brancas" : "Pretas" }).tap(); await p.waitForSelector(".cartao-ab"); };
  const cabe = async (onde) => { const [h, c] = await p.locator(".comentario").evaluate((e) => [e.scrollHeight, e.clientHeight]); if (h > c + 1) throw new Error(`FALHOU: comentário não cabe em ${onde} (${h} > ${c})`); };
  const esperar = async (fen) => { for (let i = 0; i < 250; i++) { if ((await b.fen(p)) === fen) return; await p.waitForTimeout(20); } throw new Error(`FALHOU: esperava ${fen}, veio ${await b.fen(p)}`); };
  const fase = (f) => p.waitForSelector(`.comentario.${f}`, { timeout: 20000 }), id = () => p.locator(".comentario").getAttribute("data-exercicio");
  const LANCE = (u) => ({ from: u.slice(0, 2), to: u.slice(2, 4), promotion: u[4] });
  /** Joga o exercício certo do começo ao fim, a partir do lance k. */
  const jogar = async (fen0, lances, lado, antesDe = {}) => {
    const c = new Chess(fen0);
    for (let k = 0; k < lances.length; k++) { if (c.turn() === lado) { await esperar(c.fen()); await fase("jogando"); if (antesDe[k]) await antesDe[k](c); await b.tocar(p, lances[k]); } c.move(LANCE(lances[k])); if (c.isCheckmate()) break; }
    await fase("resolvido"); await esperar(c.fen());
  };
  const errado = (c, certo, bons = []) => { // um lance que perde peça na hora, para ser erro com certeza
    const V = { p: 1, n: 3, b: 3, r: 5, q: 9, k: 0 }; let pior = null;
    for (const m of c.moves({ verbose: true })) { if (m.lan === certo || bons.includes(m.lan) || m.promotion || m.san.includes("#")) continue; const d = new Chess(m.after), g = Math.max(-9, ...d.moves({ verbose: true }).filter((x) => x.captured).map((x) => { const e = new Chess(x.after); return V[x.captured] - (e.moves({ verbose: true }).some((y) => y.to === x.to) ? V[x.piece] : 0); })); if (!pior || g > pior.g) pior = { g, m }; }
    return pior.m.lan; };

  await irTrilha(); confere(await p.locator(".cartao-ab").count() === trilha.length, `trilha com ${trilha.length} aberturas`); confere(await p.locator(".trancada").count() === trilha.length - 1, "só a primeira começa liberada"); await foto(p, "trilha-inicio");
  if (trilha[1]) { const t = await p.locator(".cartao-ab").nth(1).innerText(); confere(/ver \d+ linhas na aula, jogar \d+ linhas de memória e acertar 8 de 10 puzzles/.test(t), "a bloqueada diz o que falta"); await p.locator(".cartao-ab").nth(1).tap({ force: true }); confere(await p.locator(".trilha").count() === 1, "a bloqueada não abre"); }

  let totalComentarios = 0, pontos = 0;
  for (let i = 0; i < (process.env.SO ? 1 : trilha.length); i++) {
    const item = trilha[i], a = JSON.parse(ler(`${item.id}.json`)), primeira = i === 0, puz = new Map(ler(`${item.id}.puzzles.txt`).trim().split("\n").map((l) => { const [z, fen, lances, r] = l.split("|"); return [z, { fen, lances: lances.split(" "), r: +r }]; })), ini = Date.now();
    console.log(`\n${item.nome}`); await p.evaluate((v) => { window.__rapido = v; }, !primeira);
    await p.locator(".cartao-ab").nth(i).tap(); await p.waitForSelector(".etapa"); confere(await p.locator(".etapa[disabled]").count() === 2, "memória e puzzles esperam a aula"); if (primeira) await foto(p, "detalhe");
    // Aula
    await botao(/^Aula/).tap(); await p.waitForSelector(".resumo-ab"); if (primeira) await foto(p, "resumo"); await botao("Ver a linha principal").tap();
    for (const [n, l] of a.linhas.entries()) {
      const c = new Chess(); for (const x of l.lances.slice(0, l.desvio)) c.move(LANCE(x.u));
      if (n) { await esperar(c.fen()); const t = await p.locator(".comentario").innerText(); if (!t.includes(l.muda)) throw new Error("FALHOU: não explica o desvio"); if (await p.locator(".setas g").count() !== 2) throw new Error("FALHOU: faltam as duas setas do desvio"); await cabe(`${l.id}, desvio`); if (primeira && n === 1) await foto(p, "desvio"); await botao("Avançar").tap(); }
      for (let k = l.desvio; k < l.lances.length; k++) {
        c.move(LANCE(l.lances[k].u)); await esperar(c.fen()); const t = await p.locator(".comentario").innerText(); if (!t.includes(l.lances[k].c)) throw new Error(`FALHOU: comentário trocado em ${l.id} ${k}`); await cabe(`${l.id} ${k}`); totalComentarios++;
        if (primeira && n === 0 && k === 4) await foto(p, "aula");
        if (primeira && n === 1 && k === l.desvio + 2) { // fecha o app no meio da aula
          await p.waitForTimeout(150); await p.reload(); await irTrilha(); if (!/Aula 1\//.test(await p.locator(".cartao-ab").first().innerText())) throw new Error("FALHOU: progresso no cartão"); await p.locator(".cartao-ab").first().tap(); await botao(/^Aula/).tap(); await p.waitForSelector(".comentario"); await esperar(c.fen()); console.log("  ok  fechou no meio da aula e voltou no mesmo lance");
          await botao("Voltar").last().tap(); await p.waitForTimeout(80); if ((await b.fen(p)) === c.fen()) throw new Error("FALHOU: voltar"); await botao("Avançar").tap(); await esperar(c.fen()); }
        if (k < l.lances.length - 1) await botao("Avançar").tap();
      }
      await botao(n < a.linhas.length - 1 ? "Próxima linha" : "Terminar a aula").tap();
    }
    await p.waitForSelector(".etapa"); confere(await p.locator(".etapa[disabled]").count() === 0, `aula completa: ${a.linhas.length} linhas conferidas com o arquivo`);
    // Memória
    await botao(/^Memória/).tap(); await p.waitForSelector(".comentario"); let jogadas = 0; const sujas = new Set();
    for (;;) {
      const atual = await id(), l = a.linhas.find((x) => x.id === atual); jogadas++; const us = l.lances.map((x) => x.u), antes = {};
      if (primeira && jogadas === 1) { // erro com explicação, lance jogável e dica
        const k = us.findIndex((_, j) => j >= 4 && (j % 2 === 0) === (LADO === "w")); antes[k] = async (c) => {
          await b.tocar(p, errado(c, us[k], l.lances[k].bons)); await fase("errou"); await cabe("erro"); const t = await p.locator(".comentario").innerText(); confere(t.length > 40, `erro explicado: ${t.replace(/\s+/g, " ")}`); await foto(p, "erro"); await botao("Tentar de novo").tap(); await fase("jogando"); }; sujas.add(l.id); }
      else if (primeira && jogadas === 2) { const k = l.lances.findIndex((x, j) => x.bons?.length && (j % 2 === 0) === (LADO === "w")); if (k >= 0) antes[k] = async () => { await b.tocar(p, l.lances[k].bons[0]); await fase("jogavel"); await cabe("jogável"); confere(/jogável/.test(await p.locator(".comentario").innerText()), "lance bom fora da linha é jogável"); await foto(p, "jogavel"); await botao("Voltar e tentar outro").tap(); await fase("jogando"); }; }
      else if (primeira && jogadas === 3) { const k = LADO === "w" ? 2 : 3; antes[k] = async () => { await botao(/Dica/).tap(); confere(await p.locator(".marca.dica").count() === 1, "dica marca a peça"); await botao("Mostrar o lance").tap(); confere(await p.locator(".setas g").count() === 1, "segunda dica mostra o lance"); }; sujas.add(l.id); }
      await jogar(new Chess().fen(), us, LADO, antes); const ult = await botao(/Ver resultado/).count(); await botao(ult ? "Ver resultado" : "Próxima linha").tap(); if (ult) break; await p.waitForTimeout(40);
    }
    confere(jogadas === a.linhas.length + sujas.size, `memória: ${a.linhas.length} linhas, ${sujas.size} voltaram no fim`); await p.waitForSelector(".resultado"); pontos += 20 * a.linhas.length;
    // Puzzles
    await botao("Ir para os puzzles").tap(); await p.waitForSelector(".comentario");
    const rodada = async (errarN) => { const ratings = []; let voltas = 0; const vistos = new Set();
      for (;;) { const zid = await id(), z = puz.get(zid); if (!z) throw new Error(`FALHOU: puzzle ${zid} não é desta abertura`); const nova = !vistos.has(zid); if (nova) { vistos.add(zid); ratings.push(z.r); } else voltas++;
        const antes = nova && ratings.length <= errarN ? { 1: async (c) => { await b.tocar(p, errado(c, z.lances[1])); await p.waitForSelector(".comentario.errou, .comentario.jogavel", { timeout: 20000 }); if (await p.locator(".jogavel").count()) { await botao("Voltar e tentar outro").tap(); await fase("jogando"); await botao(/Dica/).tap(); } else { await cabe("erro no puzzle"); if (primeira && ratings.length === 1) await foto(p, "erro-puzzle"); await botao("Tentar de novo").tap(); await fase("jogando"); } } } : {};
        await jogar(z.fen, z.lances, LADO, antes); if (primeira && ratings.length === 4 && nova) await foto(p, "puzzle-certo"); const ult = await botao("Ver resultado").count(); await botao(ult ? "Ver resultado" : "Próximo puzzle").tap(); if (ult) break; await p.waitForTimeout(40); }
      await p.waitForSelector(".resultado"); return { ratings, voltas }; };
    if (primeira) { const r = await rodada(3); confere(r.voltas === 3, "os três errados voltaram no fim"); confere(/7\/10/.test(await p.locator(".resultado").innerText()) && /Só esta parte se repete/.test(await p.locator(".resultado").innerText()), "7 de 10 não passa e só os puzzles se repetem"); await foto(p, "reprovado"); await botao("Nova rodada").tap(); await p.waitForSelector(".comentario"); pontos += 70; }
    const r = await rodada(i === 1 ? 2 : 0); confere(r.ratings.length === 10 && r.ratings.every((x, k) => !k || x >= r.ratings[k - 1]), `dez puzzles, do fácil ao difícil: ${r.ratings.join(", ")}`); pontos += i === 1 ? 80 : 100;
    const t = await p.locator(".resultado").innerText(); confere(/Abertura concluída/.test(t), `concluída${trilha[i + 1] ? `, e liberou ${trilha[i + 1].nome}` : ", a última da trilha"}`); if (trilha[i + 1] && !t.includes(`Próxima liberada: ${trilha[i + 1].nome}`)) throw new Error("FALHOU: aviso de desbloqueio"); if (primeira) await foto(p, "concluida");
    if (trilha[i + 1]) await botao("Ver a trilha").tap(); else { await botao("Voltar para a abertura").tap(); await p.waitForSelector(".etapa"); await botao("Voltar").first().tap(); }
    await p.waitForSelector(".cartao-ab"); confere(await p.locator(".trancada").count() === Math.max(0, trilha.length - i - 2) && await p.locator(".cartao-ab.feita").count() === i + 1, `trilha: ${i + 1} concluídas (${Math.round((Date.now() - ini) / 1000)} s)`);
  }
  const n = +(/(\d+) pontos/.exec(await p.locator(".resumo-trilha").innerText())[1]); confere(n === pontos, `pontos de aberturas: ${n}; comentários vistos: ${totalComentarios}`); await foto(p, "trilha-fim");
  // Fecha, reabre, refaz; a aba Puzzles e o outro perfil ficam de fora.
  await p.waitForTimeout(200); await p.reload(); await irTrilha(); confere(await p.locator(".cartao-ab.feita").count() > 0, "conclusão salva entre sessões");
  await p.locator(".cartao-ab").first().tap(); await botao("Refazer do começo").tap(); await p.getByRole("button", { name: "Refazer", exact: true }).tap(); confere(/0\/\d/.test(await botao(/^Aula/).innerText()) && await p.locator(".faixa-feita").count() === 1, "refazer zera as etapas e mantém concluída"); await botao("Voltar").first().tap(); await p.waitForSelector(".cartao-ab"); confere(await p.locator(".cartao-ab.feita").count() > 0 && (trilha.length < 2 || await p.locator(".trancada").count() < trilha.length - 1), "refazer não tranca as próximas");
  await p.locator(".menu").getByRole("button", { name: "Puzzles" }).tap(); await p.waitForSelector(".placar-puzzle"); confere(await p.locator(".placar-puzzle output").textContent() === "400", "pontos da aba Puzzles não mudaram"); await botao("Voltar").first().tap();
  await botao("Ajustes").tap(); await botao("Novo perfil").tap(); await p.getByPlaceholder("Nome").fill("Bia"); await botao("Salvar").tap(); await irTrilha(); confere(await p.locator(".trancada").count() === trilha.length - 1 && /0 pontos/.test(await p.locator(".resumo-trilha").innerText()), "outro perfil começa do zero");
  const ruins = erros.filter((e) => !/404|due to access control/.test(e)); confere(!ruins.length, `sem erros no console ${ruins}`); await nav.close(); s.derrubar();
})().catch((e) => { console.error(e); process.exit(1); });
