/**
 * Ajusta as duas tabelas da revisão com partidas geradas por scripts/arena.ts:
 *   node scripts/ajustar-curva.ts curva a.jsonl     inclinação por rating (Maia x Stockfish)
 *   node scripts/ajustar-curva.ts precisao a.jsonl NIVEL   precisão típica de um nível
 */
import { readFileSync } from "node:fs";
import { PARA_LICHESS } from "../src/bots/generico.ts";
import { interpolar } from "../src/revisao/curva.ts";
import { precisaoDaPartida } from "../src/revisao/classificar.ts";
import { FEN_INICIAL, deUci } from "../src/nucleo/partida.ts";
import { Chess } from "chess.js";
import { maiaNode, stockfishNode } from "./motores-node.ts";

type Jogo = { w: string; b: string; r: string; l: string[] };
const [, , modo, arquivos, nivel] = process.argv, limite = Date.now() + Number(process.env.LIMITE ?? 60) * 1000;
const jogos: Jogo[] = arquivos.split(",").flatMap((a) => readFileSync(a, "utf8").trim().split("\n").map((l) => JSON.parse(l)));
const sf = stockfishNode();
const fens = (j: Jogo) => { const c = new Chess(); return [FEN_INICIAL, ...j.l.map((u) => { c.move(deUci(u)); return c.fen(); })]; };

if (modo === "curva") {
  const maia = maiaNode(); await maia.carregar();
  const RATINGS = [250, 600, 1000, 1500, 2000, 2600], dados: { cp: number; e: number[] }[] = [];
  let s = 7; const rnd = () => (s = (s * 16807) % 2147483647) / 2147483647;
  while (Date.now() < limite) {
    const f = fens(jogos[Math.floor(rnd() * jogos.length)]), i = 8 + Math.floor(rnd() * (f.length - 9)); if (!f[i] || new Chess(f[i]).isGameOver()) continue;
    const cp = (await sf.analisar({ fen: f[i], nos: 60_000 })).linhas[0].cp; if (Math.abs(cp) < 40 || Math.abs(cp) > 900) continue;
    const e: number[] = []; for (const r of RATINGS) { const elo = interpolar(PARA_LICHESS, r); e.push((await maia.prever({ fen: f[i], anteriores: f.slice(Math.max(0, i - 7), i), elo, eloAdversario: elo })).esperado); }
    dados.push({ cp, e });
  }
  RATINGS.forEach((r, j) => {
    let melhor = [0, Infinity]; for (let k = 0.0004; k < 0.01; k += 0.00005) { const erro = dados.reduce((t, d) => t + (1 / (1 + Math.exp(-k * d.cp)) - d.e[j]) ** 2, 0); if (erro < melhor[1]) melhor = [k, erro]; }
    console.log(r, melhor[0].toFixed(5), "erro médio", Math.sqrt(melhor[1] / dados.length).toFixed(3), `n=${dados.length}`);
  });
} else {
  const ps: number[] = [];
  for (const j of jogos.filter((x) => x.w === nivel || x.b === nivel).reverse()) {
    if (Date.now() > limite) break;
    const cps: number[] = []; for (const f of fens(j)) { const c = new Chess(f); cps.push(c.isCheckmate() ? (c.turn() === "w" ? -100000 : 100000) : c.isGameOver() ? 0 : (await sf.analisar({ fen: f, nos: 40_000 })).linhas[0].cp * (c.turn() === "w" ? 1 : -1)); }
    for (const cor of ["w", "b"] as const) if (j[cor] === nivel) ps.push(precisaoDaPartida(cps, cor));
  }
  ps.sort((a, b) => a - b); console.log(nivel, "mediana", ps[ps.length >> 1]?.toFixed(1), "quartis", ps[ps.length >> 2]?.toFixed(1), ps[(ps.length * 3) >> 2]?.toFixed(1), "n", ps.length);
}
process.exit(0);
