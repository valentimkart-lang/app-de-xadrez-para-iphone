import { Chess, type Square } from "chess.js";
import { pontosEsperados } from "../../revisao/curva.ts";

/** O que se sabe de uma posição antes de escolher. `maia` e `cp` seguem a ordem de `lances`. */
export interface Entrada {
  fen: string; lances: string[]; maia: number[]; cp: number[];
  /** último lance do adversário e o anterior da própria pessoa */
  veio: string | null; meu: string | null;
}
export type Fase = "abertura" | "meio" | "final";
export type Tracos = Record<string, number>;

const VALOR: Record<string, number> = { p: 1, n: 3, b: 3, r: 5, q: 9, k: 0 };
export function faseDe(fen: string): Fase {
  const [pecas, , , , , n] = fen.split(" ");
  const material = [...pecas.toLowerCase()].reduce((s, x) => s + (x === "p" ? 0 : VALOR[x] ?? 0), 0);
  return material <= 26 ? "final" : Number(n) <= 10 ? "abertura" : "meio";
}
const dist = (a: string, b: string) => Math.max(Math.abs(a.charCodeAt(0) - b.charCodeAt(0)), Math.abs(a.charCodeAt(1) - b.charCodeAt(1)));

/** Descreve cada lance possível com traços que o treino pesa: erro por fase, trocas, ataque, roque, tipo de peça. */
export function tracos(e: Entrada): Tracos[] {
  const c = new Chess(e.fen), eu = c.turn(), ele = eu === "w" ? "b" : "w", fase = faseDe(e.fen), numero = Number(e.fen.split(" ")[5]);
  const lances = new Map(c.moves({ verbose: true }).map((m) => [m.lan, m])), topo = pontosEsperados(Math.max(...e.cp), 1500);
  const rei = c.findPiece({ type: "k", color: ele })[0], frente = (sq: string) => (eu === "w" ? Number(sq[1]) : 9 - Number(sq[1]));
  return e.lances.map((u, i) => {
    const m = lances.get(u)!, t: Tracos = { maia: Math.log(Math.max(e.maia[i], 1e-4)) }, por = (n: string, v = 1) => { t[n] = (t[n] ?? 0) + v; };
    const perda = Math.max(0, topo - pontosEsperados(e.cp[i], 1500));
    por(`perda-leve ${fase}`, Math.min(perda, 0.1) * 10); if (perda > 0.1) por(`perda-grave ${fase}`, (perda - 0.1) * 5); if (perda < 0.01) por(`melhor ${fase}`);
    if (m.piece !== "p") por(`peca-${m.piece} ${fase}`);
    if (m.captured) {
      const defendida = c.isAttacked(m.to as Square, ele), saldo = VALOR[m.captured] - (defendida ? VALOR[m.piece] : 0);
      por(`captura ${fase}`); if (defendida && VALOR[m.captured] >= 3 && saldo === 0) por("troca-igual"); if (m.captured === "q" && m.piece === "q") por("troca-damas");
      if (saldo > 0) por("captura-ganha"); if (saldo < 0) por("captura-arrisca"); if (e.veio?.slice(2, 4) === m.to) por("retoma");
    }
    if (/[+#]/.test(m.san)) por(`xeque ${fase}`);
    if (m.san.startsWith("O-O")) por(numero <= 6 ? "roque-cedo" : numero <= 10 ? "roque-medio" : "roque-tarde");
    if (m.promotion) por(m.promotion === "q" ? "promove" : "subpromove");
    if (m.piece === "p") { if (/[abgh]/.test(m.from[0])) por(`peao-lado ${fase}`); if (rei && Math.abs(m.from.charCodeAt(0) - rei.charCodeAt(0)) <= 1 && fase !== "final") por("peao-no-rei"); if (Math.abs(Number(m.to[1]) - Number(m.from[1])) === 2) por("peao-duas"); }
    else {
      const d = frente(m.to) - frente(m.from); if (d < 0) por("recua"); if (frente(m.to) >= 5) por(`invade ${fase}`);
      if (rei) por("ao-rei", (dist(m.from, rei) - dist(m.to, rei)) / 4);
      if (!m.captured && c.isAttacked(m.to as Square, ele) && !c.attackers(m.to as Square, eu).some((s) => s !== m.from)) por("deixa-solta");
    }
    if (m.piece !== "k" && c.isAttacked(m.from as Square, ele)) por("foge");
    if (e.meu?.slice(2, 4) === m.from) por(`mesma-peca ${fase}`);
    if (e.meu && e.meu.slice(0, 2) === m.to && e.meu.slice(2, 4) === m.from) por("desfaz");
    return t;
  });
}

/**
 * Chance de cada lance com os pesos treinados. A temperatura abaixo de 1 concentra o sorteio nos lances mais
 * prováveis, e isso sozinho tira erros que a pessoa comete; `inclina` devolve esses erros, fase por fase.
 */
export function chances(t: Tracos[], pesos: Record<string, number>, temperatura = 1, inclina: Record<string, number> = {}, habito?: number[]): number[] {
  const s = t.map((x, i) => (habito?.[i] ?? 0) + Object.entries(x).reduce((a, [k, v]) => a + v * (pesos[k] ?? 0) + v * temperatura * (inclina[k] ?? 0), 0)), m = Math.max(...s), z = s.map((x) => Math.exp((x - m) / temperatura)), soma = z.reduce((a, b) => a + b, 0);
  return z.map((x) => x / soma);
}
/** Nome de cada lance para a tabela de hábitos: cor, peça, de onde e para onde ("bbc8g4"). */
export function nomesDeHabito(fen: string, lances: string[]): string[] {
  const c = new Chess(fen), cor = c.turn(); return lances.map((u) => cor + c.get(u.slice(0, 2) as Square)!.type + u.slice(0, 4));
}
/** Junta o que a pessoa já jogou nesta posição com o previsto: quanto mais vezes jogou, mais o histórico manda. */
export function comHistorico(p: number[], lances: string[], jogados: Record<string, number> | undefined, k: number): number[] {
  if (!jogados) return p;
  const n = lances.reduce((a, u) => a + (jogados[u] ?? 0), 0);
  return p.map((x, i) => ((jogados[lances[i]] ?? 0) + k * x) / (n + k));
}
