/** Escolhe o nível da Maia que melhor prevê a pessoa, numa amostra recente do treino (nunca da prova). Uso: node nivel.ts <id> <usuario> <parte> <partes> | node nivel.ts <id> resumo */
import { lancesDe } from "../../src/bots/pessoal/partidas.ts";
import { maiaNode } from "../motores-node.ts";
import { gravar, lerJson, partidas, reserva, tem } from "./comum.ts";

const [id, usuario, parte, partes] = process.argv.slice(2), NIVEIS = [600, 750, 900, 1050, 1200, 1350, 1500];
if (usuario === "resumo") {
  const v = Array.from({ length: 16 }, (_, k) => `nivel-${k}.json`).filter((f) => tem(id, f)).map((f) => lerJson<{ n: number; ll: number[]; ig: number[] }>(id, f)), n = v.reduce((a, x) => a + x.n, 0), m = (k: "ll" | "ig", i: number) => v.reduce((a, x) => a + x[k][i], 0) / n;
  const ll = NIVEIS.map((_, i) => m("ll", i)); NIVEIS.forEach((e, i) => console.log(e, "log", ll[i].toFixed(4), "chance do lance dele", (100 * m("ig", i)).toFixed(1) + "%"));
  gravar(id, "elo.json", NIVEIS[ll.indexOf(Math.max(...ll))]); console.log(n, "lances; escolhido", NIVEIS[ll.indexOf(Math.max(...ll))]); process.exit(0);
}
const fora = reserva(id), ls = partidas(id).filter((x) => !fora.has(x.url)).slice(-300).flatMap((x) => lancesDe(x, usuario)).filter((p) => p.i >= 8), passo = Math.floor(ls.length / 1100), m = maiaNode(), s = { n: 0, ll: NIVEIS.map(() => 0), ig: NIVEIS.map(() => 0) }; await m.carregar();
for (const p of ls.filter((_, k) => k % passo === 0).filter((_, k) => k % Number(partes) === Number(parte))) {
  for (const [i, elo] of NIVEIS.entries()) { const q = new Map((await m.prever({ fen: p.fen, anteriores: p.anteriores, elo, eloAdversario: elo })).lances).get(p.lance) ?? 0; s.ll[i] += Math.log(Math.max(q, 1e-4)); s.ig[i] += q; }
  s.n++;
}
gravar(id, `nivel-${parte}.json`, s); process.exit(0);
