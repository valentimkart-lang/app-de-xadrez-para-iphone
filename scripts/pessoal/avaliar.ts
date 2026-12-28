/** Maia e Stockfish em cada posição em que a pessoa jogou. Retoma de onde parou. Uso: node avaliar.ts <id> <usuario> <parte> <partes> */
import { appendFileSync, existsSync, readFileSync } from "node:fs";
import { Chess } from "chess.js";
import { maiaNode, stockfishNode } from "../motores-node.ts";
import { type Avaliada, ELOS, lerJson, NOS, type PartidaCrua, pasta, posicoes } from "./comum.ts";

const [id, usuario, parte, partes] = process.argv.slice(2), arq = new URL(`avaliadas-${parte}.jsonl`, pasta(id));
const crus = lerJson<PartidaCrua[]>(id, "partidas.json").sort((a, b) => a.end_time - b.end_time);
const chave = (p: { g: number; i: number }) => `${crus[p.g].url}#${p.i}`;
const feitas = new Set<string>();
for (let k = 0; k < 16; k++) { const f = new URL(`avaliadas-${k}.jsonl`, pasta(id)); if (existsSync(f)) for (const l of readFileSync(f, "utf8").split("\n")) if (l) feitas.add(JSON.parse(l).chave); }
const falta = posicoes(crus, usuario).filter((p) => !feitas.has(chave(p))).filter((_, k) => k % Number(partes) === Number(parte));
const maia = maiaNode(), sf = stockfishNode(); await maia.carregar();
let n = 0; const t0 = Date.now();
for (const p of falta) {
  const lances = new Chess(p.fen).moves({ verbose: true }).map((m) => m.lan), maiaP: number[][] = [];
  for (const elo of ELOS) { const m = new Map((await maia.prever({ fen: p.fen, anteriores: p.anteriores, elo, eloAdversario: elo })).lances); maiaP.push(lances.map((u) => Number((m.get(u) ?? 0).toPrecision(4)))); }
  const v = new Map((await sf.analisar({ fen: p.fen, nos: NOS, multipv: lances.length })).linhas.map((l) => [l.pv[0], l.cp]));
  const pior = Math.min(...v.values());
  const r: Avaliada & { chave: string } = { ...p, chave: chave(p), lances, cp: lances.map((u) => v.get(u) ?? pior), maia: maiaP };
  appendFileSync(arq, JSON.stringify(r) + "\n");
  if (++n % 100 === 0) console.log(`${parte}: ${n}/${falta.length} ${Math.round((Date.now() - t0) / n)} ms cada`);
}
console.log(`${parte}: pronto ${n}`); process.exit(0);
