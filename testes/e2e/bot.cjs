// Partida completa contra o bot (Stockfish faz o papel do humano), pré-lance, revisão e "tentar de novo".
const b = require("./base.cjs"); const { confere } = b; const NIVEL = +(process.env.NIVEL ?? 250), COR = process.env.COR ?? "w";
(async () => {
  const { stockfishNode } = await import("../../scripts/motores-node.ts"), sf = stockfishNode();
  const s = await b.servir(), { nav, p, erros } = await b.abrir(s.url, { config: { nivelBot: NIVEL, cor: COR, ritmo: { base: 180000, incremento: 2000 } } });
  await p.locator(".cartao.bot").tap(); await p.getByRole("button", { name: "Jogar", exact: true }).tap(); await p.waitForSelector(".tabuleiro");
  let n = 0, tempos = [], fez = false;
  const acabou = () => p.locator(".folha h2").count();
  while (!(await acabou()) && n < 70) {
    const t0 = Date.now(); while (!(await b.fen(p)).includes(` ${COR} `) && !(await acabou())) { if (Date.now() - t0 > 40000) throw new Error("bot travou: " + await b.fen(p)); await p.waitForTimeout(30); }
    if (n) tempos.push(Date.now() - t0); if (await acabou()) break;
    const f = await b.fen(p), a = await sf.analisar({ fen: f, nos: 60000 });
    if (process.env.MAX && n >= +process.env.MAX) break;
    await b.tocar(p, a.linhas[0].pv[0]); n++;
    if (!fez && n === 3) { // pré-lance: marca um lance de peão qualquer enquanto o bot pensa
      const { Chess } = await import("chess.js"); const col = "ah".split("").find((c) => new RegExp(COR === "w" ? "P" : "p").test(new Chess(f).get(c + (COR === "w" ? 2 : 7))?.type.replace("p", COR === "w" ? "P" : "p") ?? ""));
      if (col && (await b.fen(p)).includes(` ${COR === "w" ? "b" : "w"} `)) { await b.tocar(p, COR === "w" ? `${col}2${col}3` : `${col}7${col}6`); const m = await p.locator(".marca.prelance").count(); if (m === 2) { fez = true; console.log("  ok  pré-lance marcado"); } }
    }
    await p.waitForTimeout(60);
  }
  tempos.sort((x, y) => x - y); console.log(`  ${n} lances do humano; resposta do bot: mediana ${tempos[tempos.length >> 1]} ms, máxima ${tempos.at(-1)} ms`);
  if (!(await acabou())) { await p.getByRole("button", { name: "Opções" }).tap(); await p.getByRole("button", { name: "Propor empate" }).tap(); await p.waitForTimeout(3000); if (!(await acabou())) { await p.getByRole("button", { name: "Opções" }).tap(); await p.getByRole("button", { name: "Desistir" }).tap(); await p.getByRole("button", { name: "Desistir" }).tap(); } }
  await p.waitForSelector(".folha h2"); console.log("  fim:", (await p.locator(".folha").innerText()).split("\n").slice(0, 2).join(" / "));
  const F = process.env.FOTOS ?? "/tmp"; const t = Date.now(); await p.getByRole("button", { name: "Revisar partida" }).tap(); await p.waitForTimeout(700); await p.screenshot({ path: `${F}/rev-${NIVEL}-0.png` });
  let travou = 0; for (let k = 0; k < 8; k++) { const q = Date.now(); await p.evaluate(() => new Promise((ok) => requestAnimationFrame(() => ok()))); travou = Math.max(travou, Date.now() - q); } confere(travou < 250, `a tela responde durante a análise (${travou} ms)`);
  await p.waitForSelector(".resumo", { timeout: 100000 }); console.log(`  análise em ${((Date.now() - t) / 1000).toFixed(1)} s`); await p.waitForTimeout(200); await p.screenshot({ path: `${F}/rev-${NIVEL}-1.png` }); console.log("  " + (await p.locator(".resumo").innerText()).replace(/\s+/g, " "));
  await p.getByRole("button", { name: "Ver lance a lance" }).tap(); let tentou = false;
  for (let i = 0; i < n * 2 + 2; i++) {
    const novo = p.getByRole("button", { name: "Tentar de novo" });
    if (!tentou && await novo.isEnabled()) {
      await p.waitForTimeout(250); await p.screenshot({ path: `${F}/rev-${NIVEL}-2.png` }); console.log("  explicação:", (await p.locator(".tecnico").innerText()).replace(/\s+/g, " ")); await novo.tap();
      const f = await b.fen(p), a = await sf.analisar({ fen: f, nos: 400000 }); const { pontosEsperados } = await import("../../src/revisao/curva.ts");
      // Joga o lance que a própria revisão indica e confere, com outro motor e mais cálculo, se a indicação é boa.
      const lances = await p.evaluate(() => new Promise((ok) => { const r = indexedDB.open("roque"); r.onsuccess = () => { const q = r.result.transaction("revisoes").objectStore("revisoes").getAll(); q.onsuccess = () => ok(q.result.at(-1).lances); }; })), melhor = lances[i].melhor, meu = await sf.analisar({ fen: f, nos: 400000, somente: [melhor] });
      const perda = pontosEsperados(a.linhas[0].cp, 1500) - pontosEsperados(meu.linhas[0].cp, 1500); confere(perda < 0.04, `a revisão indicou ${melhor}, e o motor independente concorda (diferença ${perda.toFixed(3)})`);
      await b.tocar(p, melhor); await p.getByText(/Isso mesmo|Ainda não/).waitFor({ timeout: 15000 }); confere(await p.getByText("Isso mesmo").count() === 1, "tentar de novo aceita o melhor lance"); await p.screenshot({ path: `${F}/rev-${NIVEL}-3.png` }); tentou = true; await p.getByRole("button", { name: "Seguir" }).tap(); continue;
    }
    const av = p.getByRole("button", { name: "Avançar", exact: true }); if (!(await av.count())) break; await av.tap();
  }
  confere(tentou, "houve lance para tentar de novo"); await p.getByRole("button", { name: "Voltar" }).first().tap(); 
  const ruins = erros.filter((e) => !e.includes("404")); confere(!ruins.length, `sem erros no console ${ruins}`); await nav.close(); s.derrubar(); sf.encerrar?.(); process.exit(0);
})().catch((e) => { console.error(e); process.exit(1); });
