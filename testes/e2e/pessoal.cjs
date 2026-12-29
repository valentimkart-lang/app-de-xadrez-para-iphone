// Bot Valentim: escolha com foto e descrição, partida inteira de cada cor, falas, tempo no relógio, revisão e uso sem internet.
const b = require("./base.cjs"), { confere } = b, COR = process.env.COR ?? "w", RITMO = process.env.RITMO === "60" ? { base: 60000, incremento: 0 } : { base: 180000, incremento: 2000 }, F = process.env.FOTOS;
const perfil = require("../../src/bots/perfis/valentim.json"), todas = Object.values(perfil.falas).flat();
(async () => {
  const { stockfishNode } = await import("../../scripts/motores-node.ts"), sf = stockfishNode(), s = await b.servir(), { nav, ctx, p, erros } = await b.abrir(s.url, { config: { cor: COR, ritmo: RITMO } });
  await p.locator(".offline button").tap(); await p.waitForSelector(".offline.ok", { timeout: 30000 }); s.derrubar(); await p.reload(); await p.waitForSelector(".tela");
  await p.locator(".cartao.bot").tap(); const amigos = p.locator(".secao-bots", { hasText: "Amigos" }).locator(".cartao-bot"), carta = amigos.filter({ hasText: "Valentim" }); confere((await carta.innerText()).includes("700"), "Valentim está em Amigos, com nome e rating");
  const img = carta.locator("img"); confere(await img.evaluate((i) => i.complete && i.naturalWidth === 384 && Math.abs(i.clientWidth - i.clientHeight) < 1), "foto inteira e sem distorção, com o servidor derrubado");
  await carta.tap(); await p.waitForSelector(".capa-bot"); confere((await p.locator(".capa-bot").innerText()).includes(perfil.descricao), "descrição ao tocar"); await p.waitForTimeout(150); if (F) await p.screenshot({ path: `${F}/lista.png` });
  await p.evaluate(() => { window.__falas = []; new MutationObserver(() => { const f = document.querySelector(".fala")?.textContent, n = document.querySelectorAll(".lances button").length; if (f && window.__falas.at(-1)?.[0] !== f) window.__falas.push([f, Math.floor(n / 2)]); }).observe(document.body, { childList: true, subtree: true, characterData: true }); });
  await p.getByRole("button", { name: "Jogar", exact: true }).tap(); await p.waitForSelector(".fala", { timeout: 3000 }); confere(await p.locator(".jogador .avatar.foto").count() === 1, "foto ao lado do tabuleiro"); if (F) await p.screenshot({ path: `${F}/inicio-${COR}.png` });
  const acabou = () => p.locator(".folha h2").count(), fim = Date.now() + Number(process.env.LIMITE ?? 60) * 1000; let n = 0, viu = false, foto = false; const tempos = [];
  while (!(await acabou()) && Date.now() < fim) {
    const t0 = Date.now(); while (!(await b.fen(p)).includes(` ${COR} `) && !(await acabou())) { if (Date.now() - t0 > 50000) throw new Error("bot travou: " + await b.fen(p)); await p.waitForTimeout(30); }
    if (await acabou()) break; if (n) tempos.push(Date.now() - t0);
    if (F && !foto && n > 2 && await p.locator(".fala").count()) { foto = true; await p.screenshot({ path: `${F}/fala-${COR}.png` }); }
    const a = await sf.analisar({ fen: await b.fen(p), nos: 30000 }); await b.tocar(p, a.linhas[0].pv[0].slice(0, 4) + (a.linhas[0].pv[0][4] ?? "")); n++; await p.waitForTimeout(80);
  }
  const natural = !!(await acabou()); if (!natural) { await p.getByRole("button", { name: "Opções" }).tap(); await p.getByRole("button", { name: "Desistir" }).tap(); await p.getByRole("button", { name: "Desistir" }).tap(); }
  await p.waitForSelector(".despedida"); await p.waitForTimeout(250); if (F) await p.screenshot({ path: `${F}/fim-${COR}.png` });
  tempos.sort((x, y) => x - y); const falas = await p.evaluate(() => window.__falas); console.log(`  ${n} lances, ${natural ? "terminou no tabuleiro" : "encerrada por desistência"}: ${(await p.locator(".folha").innerText()).split("\n").slice(0, 2).join(", ")}; tempo do bot: mediana ${tempos[tempos.length >> 1]} ms, maior ${tempos.at(-1)} ms`); console.log("  falas:", JSON.stringify(falas));
  confere(!/tempo/i.test(await p.locator(".motivo").innerText()), "não perdeu no tempo"); confere(todas.includes(await p.locator(".despedida q").innerText()) && falas.every(([f]) => todas.includes(f)), "só diz as falas combinadas"); confere(falas.every(([, l], i) => !i || l - falas[i - 1][1] >= 8), "no máximo uma fala a cada 8 lances");
  await p.getByRole("button", { name: "Revisar partida" }).tap(); await p.waitForSelector(".resumo", { timeout: 60000 }); confere((await p.locator(".resumo").innerText()).includes("Valentim"), "revisão funciona na partida contra ele");
  const ruins = erros.filter((e) => !/404|Failed to load|could not connect/i.test(e)); confere(!ruins.length, `sem erros no console ${ruins}`); await nav.close(); process.exit(0);
})().catch((e) => { console.error(e); process.exit(1); });
