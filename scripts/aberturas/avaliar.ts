/** Confere linhas com o Stockfish, com memória em disco. Uso: node avaliar.ts <arquivo com uma linha em SAN por linha> [parte partes] */
import { appendFileSync, existsSync, readFileSync } from "node:fs";
import { Chess } from "chess.js";
import { stockfishNode } from "../motores-node.ts";

export interface Opcao { u: string; cp: number; pv: string[]; mate: number | null }
export const NOS = 1_200_000, LARGURA = 6;
const MEMORIA = new URL("../../.aberturas-cache/avaliacoes.jsonl", import.meta.url), memoria = new Map<string, Opcao[]>();
if (existsSync(MEMORIA)) for (const l of readFileSync(MEMORIA, "utf8").split("\n")) if (l) try { const { f, o } = JSON.parse(l); memoria.set(f, o); } catch { /* linha cortada */ }
const chave = (fen: string) => fen.split(" ").slice(0, 4).join(" ");
let sf: ReturnType<typeof stockfishNode> | null = null;
/** Melhores lances para quem joga, do melhor para o pior. */
export async function opcoes(fen: string): Promise<Opcao[]> {
  const k = chave(fen), m = memoria.get(k); if (m) return m;
  const a = await (sf ??= stockfishNode()).analisar({ fen, nos: NOS, multipv: LARGURA }), o = a.linhas.map((l) => ({ u: l.pv[0], cp: l.cp, pv: l.pv.slice(0, 8), mate: l.mate }));
  memoria.set(k, o); appendFileSync(MEMORIA, JSON.stringify({ f: k, o }) + "\n"); return o;
}
/** Avaliação de um lance para quem joga; se não está entre os primeiros, mede a posição seguinte. */
export async function valor(fen: string, uci: string): Promise<number> {
  const o = await opcoes(fen), x = o.find((y) => y.u === uci); if (x) return x.cp;
  const c = new Chess(fen); c.move({ from: uci.slice(0, 2), to: uci.slice(2, 4), promotion: uci[4] });
  if (c.isCheckmate()) return 100_000; if (c.isGameOver()) return 0; return -(await opcoes(c.fen()))[0].cp;
}
export const fechar = () => sf?.encerrar();
export const san = (fen: string, pv: string[], n = 5) => { const c = new Chess(fen); return pv.slice(0, n).map((u) => c.move({ from: u.slice(0, 2), to: u.slice(2, 4), promotion: u[4] }).san).join(" "); };

if (process.argv[1]?.endsWith("avaliar.ts")) {
  const [arq, parte = "0", partes = "1"] = process.argv.slice(2), linhas = readFileSync(arq, "utf8").split("\n").filter(Boolean).filter((_, i) => i % Number(partes) === Number(parte));
  for (const l of linhas) {
    const c = new Chess(), [rot, txt] = l.includes(":") ? l.split(":") : ["", l], r: string[] = [];
    for (const s of txt.trim().split(/\s+/)) {
      const f = c.fen(), o = await opcoes(f), v = c.turn() === "w" ? 1 : -1; let m; try { m = c.move(s); } catch { r.push(`ILEGAL ${s} em ${f}`); break; }
      const x = await valor(f, m.lan), perda = o[0].cp - x;
      r.push(`${s}[${(x * v / 100).toFixed(1)}${perda >= 25 ? ` perde ${perda}, melhor ${san(f, o[0].pv, 1)}${o[1] ? "/" + san(f, o[1].pv, 1) : ""}` : ""}]`);
    }
    const o = c.isGameOver() ? [] : await opcoes(c.fen()); console.log(`${rot}: ${r.join(" ")} || segue ${o.slice(0, 3).map((y) => `${san(c.fen(), y.pv, 4)} (${y.cp})`).join(" | ")}\n`);
  }
  fechar(); process.exit(0);
}
