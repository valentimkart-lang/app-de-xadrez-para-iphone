/** Onde o bot ainda se desvia da pessoa: treina em 3/4 do treino, prevê o resto e compara situações que os traços não descrevem. Uso: node desvios.ts <id> <parte 0-3> | node desvios.ts <id> resumo */
import { Chess, type Square } from "chess.js";
import { type Dado, treinar } from "../../src/bots/pessoal/aprender.ts";
import { preverLances } from "../../src/bots/pessoal/pessoal.ts";
import { faseDe, tracos } from "../../src/bots/pessoal/tracos.ts";
import { dados, desistencias, gravar, lerJson, receitaDe, reserva } from "./comum.ts";

const [id, parte] = process.argv.slice(2);
if (parte !== "resumo") {
  const fora = reserva(id), ds = dados(id).filter((d) => !fora.has(d.jogo)), jogos = [...new Set(ds.map((d) => d.jogo))], fold = new Map(jogos.map((j, i) => [j, i % 4])), te = ds.filter((d) => fold.get(d.jogo) === Number(parte) && d.lances.length > 1);
  const j = treinar(ds.filter((d) => fold.get(d.jogo) !== Number(parte)), desistencias(id).filter((x) => !fora.has(x.jogo)), receitaDe(id)), s: Record<string, [number, number, number]> = {};
  const nota = (d: Dado, k: string, p: number, eu: number) => { const x = (s[k] ??= [0, 0, 0]); x[0] += eu; x[1] += p; x[2] += p * (1 - p); };
  for (const d of te) {
    const p = preverLances(j, d), c = new Chess(d.fen), topo = Math.max(...d.cp), sit = topo >= 300 ? "ganhando" : topo <= -300 ? "perdendo" : "igual", n = Number(d.fen.split(" ")[5]), fase = faseDe(d.fen), ts = tracos(d), acc: Record<string, [number, number]> = {}, brancas = c.turn() === "w";
    const ele = brancas ? "b" : "w", pecaVeio = d.veio && c.get(d.veio.slice(2, 4) as Square)?.type, preso = c.inCheck();
    d.lances.forEach((u, i) => {
      const t = ts[i], m = c.get(u.slice(0, 2) as Square)!, eu = Number(u === d.lance), por = (k: string) => { const a = (acc[k] ??= [0, 0]); a[0] += eu; a[1] += p[i]; }, cap = Object.keys(t).some((k) => k.startsWith("captura "));
      por(`peça ${m.type} | ${sit}`); if (cap) { por(`captura | ${sit}`); por(`captura ${m.type}`); } if (t["troca-igual"]) por(`troca igual | ${sit}`); if (t["troca-damas"]) por(`troca de damas | ${sit}`); if (Object.keys(t).some((k) => k.startsWith("xeque"))) { por(`xeque | ${sit}`); por(`xeque ${cap ? "com" : "sem"} captura`); }
      if (/^e[18][gc][18]$/.test(u) && m.type === "k") { por("roque"); por(u[2] === "g" ? "roque curto" : "roque longo"); por(`roque lances ${n <= 8 ? "1-8" : n <= 12 ? "9-12" : "13+"}`); }
      if (n <= 14) por(`peça ${m.type} | lances ${n <= 3 ? "1-3" : n <= 6 ? "4-6" : n <= 10 ? "7-10" : "11-14"}`);
      if (m.type === "p") { por(`peão coluna ${u[0]} | ${fase}`); por(`avança peão | ${fase} ${sit}`); }
      if (p[i] === Math.max(...p)) por("lance mais provável"); por(`posição ${["melhor", "2º", "3º"][[...d.cp].sort((a, b) => b - a).indexOf(d.cp[i])] ?? "4º+"} do motor`);
      if (preso) por(`em xeque: ${cap ? "captura" : m.type === "k" ? "rei" : "tapa"}`); if (t.foge && d.veio) por(`foge | ataque de ${pecaVeio}`); if (t.foge === 1 && !cap) por(`foge sem capturar ${m.type}`); if (!cap && c.isAttacked(u.slice(0, 2) as Square, ele) === false && !t["mesma-peca meio"]) por(`lance calmo | ${fase}`);
      if (d.resta / d.base < 0.3) por(`relógio baixo: peça ${m.type}`); por(`${brancas ? "brancas" : "pretas"}: peça ${m.type}`); if (d.i <= 1) por(`primeiro lance ${u}`);
    });
    for (const [k, [a, b]] of Object.entries(acc)) nota(d, k, b, a);
  }
  gravar(id, `desvios-${parte}.json`, { n: te.length, s }); process.exit(0);
}
const v = [0, 1, 2, 3].map((k) => lerJson<{ n: number; s: Record<string, [number, number, number]> }>(id, `desvios-${k}.json`)), n = v.reduce((a, x) => a + x.n, 0), t: Record<string, [number, number, number]> = {};
for (const x of v) for (const [k, y] of Object.entries(x.s)) { const z = (t[k] ??= [0, 0, 0]); y.forEach((w, i) => { z[i] += w; }); }
console.log(n, "lances"); for (const [k, [a, b, w]] of Object.entries(t).filter(([, x]) => x[0] + x[1] > 40).sort((x, y) => Math.abs(y[1][0] - y[1][1]) / Math.sqrt(y[1][2]) - Math.abs(x[1][0] - x[1][1]) / Math.sqrt(x[1][2])).slice(0, 38)) console.log(`${k.padEnd(36)} ele ${String(a).padStart(6)} bot ${b.toFixed(0).padStart(6)} | ${(100 * (b / a - 1)).toFixed(0)}% | z ${((a - b) / Math.sqrt(w)).toFixed(1)}`);
