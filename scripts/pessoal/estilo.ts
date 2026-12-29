/** Partidas do bot pessoal contra o genérico de mesmo rating: força e estilo. Uso: node estilo.ts <id> <parte> | node estilo.ts <id> resumo <usuario>. T=0.8 testa outra temperatura */
import { appendFileSync, existsSync, readFileSync } from "node:fs";
import { Chess } from "chess.js";
import { criarBot, perfilGenerico } from "../../src/bots/registro.ts";
import { novaPartida, Partida } from "../../src/nucleo/partida.ts";
import { maiaNode, stockfishNode } from "../motores-node.ts";
import type { PartidaCrua } from "../../src/bots/pessoal/partidas.ts";
import { lerJson, pasta, perfilDe, reserva } from "./comum.ts";

const [id, parte] = process.argv.slice(2), perfil = perfilDe(id), arq = (k: number | string) => new URL(`estilo${process.env.T ? `-t${process.env.T}` : ""}-${k}.jsonl`, pasta(id));
if (process.env.T) perfil.modelo!.temperatura = Number(process.env.T);
if (parte !== "resumo") {
  const maia = maiaNode(), sf = stockfishNode(), m = { maia: () => maia, stockfish: () => sf }, fim = Date.now() + Number(process.env.LIMITE ?? 90) * 1000; await maia.carregar();
  for (let i = Number(parte); Date.now() < fim; i++) {
    const cor = i % 2 ? "b" : "w", p = new Partida(novaPartida({ modo: "bot", w: { nome: "w" }, b: { nome: "b" }, ritmo: { base: null, incremento: 0 } })), ele = criarBot(perfil, m), gen = criarBot(perfilGenerico(perfil.rating), m);
    while (!p.acabou && p.estado.lances.length < 240) { const joga = p.vez === cor ? ele : gen, c = { partida: p.estado, fen: p.fen, cor: p.vez, anteriores: [p.estado.fenInicial, ...p.estado.lances.map((l) => l.fen)].slice(-8, -1) }; if (await joga.desiste?.(c)) { p.desistir(p.vez); break; } const u = await joga.escolherLance(c); if (!p.jogar(u)) throw new Error(`ilegal ${u} em ${p.fen}`); }
    appendFileSync(arq(parte), JSON.stringify({ cor, v: p.estado.resultado?.vencedor ?? null, largou: p.estado.resultado?.motivo === "desistencia", san: p.estado.lances.map((l) => l.san) }) + "\n");
  }
  process.exit(0);
}
interface J { cor: string; v: string | null; largou?: boolean; san: string[] }
const bot: J[] = []; for (let k = 0; k < 16; k++) if (existsSync(arq(k))) for (const l of readFileSync(arq(k), "utf8").split("\n")) if (l) bot.push(JSON.parse(l));
// As partidas do teste final ficam de fora: estes números servem para ajustar.
const fora = reserva(id), eu: J[] = lerJson<PartidaCrua[]>(id, "partidas.json").filter((x) => !fora.has(x.url)).map((x) => { const c = new Chess(); c.loadPgn(x.pgn); return { san: c.history(), x }; }).map(({ san, x }) => ({ san, largou: x.white.result === "resigned" || x.black.result === "resigned", v: x.white.result === "win" ? "w" : x.black.result === "win" ? "b" : null, cor: x.white.username.toLowerCase() === process.argv[4]?.toLowerCase() ? "w" : "b" }));
const ver = (v: J[]) => { let n = 0, cap = 0, xq = 0, damas = 0, longas = 0; const roq: number[] = []; for (const j of v) { let rocou = 0; j.san.forEach((s, i) => { if ((i % 2 === 0) !== (j.cor === "w")) return; n++; if (s.includes("x")) cap++; if (/[+#]/.test(s)) xq++; if (s.startsWith("O-O") && !rocou) rocou = Math.floor(i / 2) + 1; if (/^Q.*x/.test(s) && /^[A-Z]?.*x/.test(j.san[i + 1] ?? "") && j.san[i + 1].slice(-2) === s.replace(/[+#]/, "").slice(-2)) damas++; }); if (rocou) roq.push(rocou); if (j.san.length >= 40) longas++; } roq.sort((a, b) => a - b); const pt = v.reduce((a, j) => a + (j.v === j.cor ? 1 : j.v ? 0 : 0.5), 0); return `${v.length} partidas | pontos ${(100 * pt / v.length).toFixed(0)}% | capturas ${(100 * cap / n).toFixed(1)}% | xeques ${(100 * xq / n).toFixed(1)}% | roca em ${(100 * roq.length / v.length).toFixed(0)}% (mediana no lance ${roq[roq.length >> 1]}) | desiste em ${(100 * v.filter((j) => j.largou && j.v !== j.cor).length / v.length).toFixed(0)}%`; };
console.log("pessoa:", ver(eu)); console.log("bot:   ", ver(bot));
