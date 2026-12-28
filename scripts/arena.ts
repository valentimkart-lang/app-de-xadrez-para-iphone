/**
 * Calibração: node scripts/arena.ts <jogador A> <jogador B> <partidas> [semente] [arquivo pgn]
 * Jogador: um rating (bot genérico) ou sf1700 (Stockfish com UCI_Elo).
 */
import { appendFileSync } from "node:fs";
import { criarBot, perfilGenerico } from "../src/bots/registro.ts";
import { novaPartida, Partida } from "../src/nucleo/partida.ts";
import { maiaNode, stockfishNode } from "./motores-node.ts";

const [a, b, n = "10", semente = "1", saida] = process.argv.slice(2);
let s = Number(semente) * 7919;
const rnd = () => ((s = (s * 1103515245 + 12345) % 2147483648) / 2147483648);
const maia = maiaNode(); await maia.carregar();
let v = 0, e = 0, d = 0, plies = 0;
const fim = Date.now() + Number(process.env.LIMITE ?? 100) * 1000;
for (let i = 0; i < Number(n) && Date.now() < fim; i++) {
  const p = new Partida(novaPartida({ modo: "bot", w: { nome: a }, b: { nome: b }, ritmo: { base: null, incremento: 0 } }));
  const motor = stockfishNode();
  const jogador = (nome: string) => {
    if (nome.startsWith("sf")) return (fen: string) => motor.analisar({ fen, elo: Number(nome.slice(2)), nos: 100_000 }).then((r) => r.melhor);
    const bot = criarBot(perfilGenerico(Number(nome)), { stockfish: () => motor, maia: () => maia, aleatorio: rnd });
    return (fen: string) => bot.escolherLance({ partida: p.estado, fen, cor: p.vez, anteriores: [p.estado.fenInicial, ...p.estado.lances.map((l) => l.fen)].slice(-8, -1) });
  };
  const A = jogador(a), B = jogador(b), aBrancas = i % 2 === 0;
  while (!p.acabou && p.estado.lances.length < 240) {
    const u = await ((p.vez === "w") === aBrancas ? A : B)(p.fen);
    if (!p.jogar(u)) throw new Error(`lance ilegal ${u} em ${p.fen}`);
  }
  motor.encerrar();
  const venc = p.estado.resultado?.vencedor ?? null;
  if (venc == null) e++; else if ((venc === "w") === aBrancas) v++; else d++;
  plies += p.estado.lances.length;
  if (saida) appendFileSync(saida, JSON.stringify({ w: aBrancas ? a : b, b: aBrancas ? b : a, r: venc, l: p.estado.lances.map((x) => x.uci) }) + "\n");
}
const t = v + e + d, pts = (v + e / 2) / t, lim = Math.min(0.985, Math.max(0.015, pts));
console.log(`${a} x ${b}: +${v} =${e} -${d} (${(pts * 100).toFixed(0)}%) diferença ~${Math.round(400 * Math.log10(lim / (1 - lim)))} Elo, ${Math.round(plies / t)} meios-lances`);
process.exit(0);
