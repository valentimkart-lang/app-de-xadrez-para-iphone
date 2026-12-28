/** Prova com as partidas que o treino não viu: os dois bots escolhem de verdade, várias vezes, em cada posição. Uso: node provar.ts <id> <parte> <partes> | node provar.ts <id> resumo */
import { readFileSync, writeFileSync } from "node:fs";
import { BOTS_DO_APP } from "../../src/bots/doApp.ts";
import { faseDe } from "../../src/bots/pessoal/tracos.ts";
import { chavePosicao } from "../../src/bots/posicao.ts";
import { criarBot, perfilGenerico } from "../../src/bots/registro.ts";
import type { Contexto } from "../../src/bots/tipos.ts";
import { pontosEsperados } from "../../src/revisao/curva.ts";
import { maiaNode, stockfishNode } from "../motores-node.ts";
import { type Avaliada, deProva, pasta } from "./comum.ts";
import { carregar } from "./treinar.ts";

const VEZES = 6, [id, parte, partes] = process.argv.slice(2), perfil = BOTS_DO_APP.find((b) => b.id === id)!;
interface Linha { g: number; fase: string; nova: boolean; eu: number; gen: number; topo: number; perdaEu: number; perdaBot: number; perdaGen: number; cap: number[]; }
if (parte !== "resumo") {
  const minhas = carregar(id).filter((p) => deProva(p.g) && Math.floor(p.g / 5) % Number(partes) === Number(parte)), maia = maiaNode(), sf = stockfishNode(); await maia.carregar();
  let s = 7919 * (Number(parte) + 1); const aleatorio = () => ((s = (s * 1103515245 + 12345) % 2147483648) / 2147483648), m = { maia: () => maia, stockfish: () => sf, aleatorio }, r: Linha[] = [];
  let g = -1, eles = [criarBot(perfil, m)], gens = [criarBot(perfilGenerico(perfil.rating), m)];
  for (const p of minhas) {
    if (p.g !== g) { g = p.g; eles = [criarBot(perfil, m)]; gens = [...Array(VEZES)].map(() => criarBot(perfilGenerico(perfil.rating), m)); }
    const lances = [p.meu, p.veio].filter(Boolean).map((uci) => ({ uci })), c = { partida: { lances, relogio: null }, fen: p.fen, cor: p.fen.split(" ")[1], anteriores: p.anteriores } as unknown as Contexto;
    const pr = await (eles[0] as unknown as { prever(c: Contexto): Promise<[string, number][]> }).prever(c), topoCp = pontosEsperados(Math.max(...p.cp), 1500), perda = (u: string) => topoCp - pontosEsperados(p.cp[p.lances.indexOf(u)], 1500);
    const esc: string[] = []; for (const b of gens) esc.push(await b.escolherLance(c));
    const media = (f: (u: string) => number) => esc.reduce((a, u) => a + f(u), 0) / esc.length;
    r.push({ g, fase: faseDe(p.fen), nova: !perfil.repertorio![chavePosicao(p.fen)], eu: pr.find(([u]) => u === p.lance)![1], gen: media((u) => Number(u === p.lance)), topo: Number([...pr].sort((a, b) => b[1] - a[1])[0][0] === p.lance), perdaEu: perda(p.lance), perdaBot: pr.reduce((a, [u, q]) => a + q * perda(u), 0), perdaGen: media(perda), cap: [] });
  }
  writeFileSync(new URL(`prova-${parte}.json`, pasta(id)), JSON.stringify(r)); console.log("pronto", r.length); process.exit(0);
}
const t: Linha[] = [0, 1, 2, 3].flatMap((k) => JSON.parse(readFileSync(new URL(`prova-${k}.json`, pasta(id)), "utf8"))), md = (v: Linha[], k: "eu" | "gen" | "topo" | "perdaEu" | "perdaBot" | "perdaGen") => v.reduce((a, x) => a + x[k], 0) / v.length, pc = (x: number) => (100 * x).toFixed(1) + "%";
const gs = [...new Set(t.map((x) => x.g))], por = new Map(gs.map((g) => [g, t.filter((x) => x.g === g)])), dif: number[] = [], um: number[] = [], dois: number[] = [];
for (let i = 0; i < 2000; i++) { const v = gs.flatMap(() => por.get(gs[Math.floor(Math.random() * gs.length)])!); um.push(md(v, "eu")); dois.push(md(v, "gen")); dif.push(um.at(-1)! - dois.at(-1)!); }
const ic = (v: number[]) => { v.sort((a, b) => a - b); return `${pc(v[50])} a ${pc(v[1949])}`; };
console.log(`${gs.length} partidas, ${t.length} posições\n${perfil.nome}: ${pc(md(t, "eu"))} (${ic(um)}) | genérico ${perfil.rating}: ${pc(md(t, "gen"))} (${ic(dois)}) | diferença ${ic(dif)} | lance mais provável acerta ${pc(md(t, "topo"))}`);
for (const [n, v] of [...["abertura", "meio", "final"].map((f) => [f, t.filter((x) => x.fase === f)]), ["já vista", t.filter((x) => !x.nova)], ["nova", t.filter((x) => x.nova)]] as [string, Linha[]][]) console.log(`${n} (${v.length}): bot ${pc(md(v, "eu"))} genérico ${pc(md(v, "gen"))} | perda média pessoa ${md(v, "perdaEu").toFixed(3)} bot ${md(v, "perdaBot").toFixed(3)} genérico ${md(v, "perdaGen").toFixed(3)}`);
