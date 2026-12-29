/** Maia e Stockfish em cada posição em que a pessoa jogou, e a avaliação final das partidas que ela largou. Retoma de onde parou. Uso: node avaliar.ts <id> <usuario> <parte> <partes> */
import { appendFileSync } from "node:fs";
import { Chess } from "chess.js";
import { avaliarLance, avaliarFinal, largou } from "../../src/bots/pessoal/avaliar.ts";
import { lancesDe } from "../../src/bots/pessoal/partidas.ts";
import { maiaNode, stockfishNode } from "../motores-node.ts";
import { eloDe, linhas, partidas, pasta } from "./comum.ts";

const [id, usuario, parte, partes] = process.argv.slice(2), meu = (_: unknown, k: number) => k % Number(partes) === Number(parte), xs = partidas(id);
const feitas = new Set(linhas(id, "avaliadas").map((l) => l.chave)), finais = new Set(linhas(id, "finais").map((l) => l.jogo));
const falta = xs.flatMap((x) => lancesDe(x, usuario)).filter((p) => !feitas.has(`${p.jogo}#${p.i}`)).filter(meu), falta2 = xs.filter((x) => largou(x, usuario) && !finais.has(x.url)).filter(meu);
const maia = maiaNode(), sf = stockfishNode(), m = { maia: () => maia, stockfish: () => sf }; await maia.carregar();
for (const x of falta2) appendFileSync(new URL(`finais-${parte}.jsonl`, pasta(id)), JSON.stringify(await avaliarFinal(x, usuario, m)) + "\n");
let n = 0; const elo = eloDe(id), t0 = Date.now();
for (const p of falta) {
  appendFileSync(new URL(`avaliadas-${parte}.jsonl`, pasta(id)), JSON.stringify({ ...(await avaliarLance(p, m, undefined, elo)), chave: `${p.jogo}#${p.i}` }) + "\n");
  if (++n % 100 === 0) console.log(`${parte}: ${n}/${falta.length} ${Math.round((Date.now() - t0) / n)} ms cada`);
}
console.log(`${parte}: pronto ${n} lances, ${falta2.length} finais`); process.exit(0);
