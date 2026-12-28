/** Ajusta os pesos com as partidas de treino. Uso: node treinar.ts <id>. Escreve modelo.json no cache. */
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { chavePosicao } from "../../src/bots/posicao.ts";
import { comHistorico, tracos, type Tracos } from "../../src/bots/pessoal/tracos.ts";
import { type Avaliada, deProva, ELOS, lerJson, type PartidaCrua, pasta } from "./comum.ts";

/** Só as partidas da seleção atual: análises de partidas que saíram da janela ficam guardadas, mas não entram. */
export function carregar(id: string): Avaliada[] {
  const r = new Map<string, Avaliada>(), g = new Map([...lerJson<PartidaCrua[]>(id, "partidas.json")].sort((a, b) => a.end_time - b.end_time).map((x, i) => [x.url, i]));
  for (let k = 0; k < 16; k++) { const f = new URL(`avaliadas-${k}.jsonl`, pasta(id)); if (existsSync(f)) for (const l of readFileSync(f, "utf8").split("\n")) if (l) { const p = JSON.parse(l), n = g.get(p.chave.split("#")[0]); if (n != null) r.set(p.chave, { ...p, g: n }); } }
  return [...r.values()].sort((a, b) => a.g - b.g || a.i - b.i);
}
export interface Ex { g: number; alvo: number; n: number; idx: Int32Array[]; val: Float64Array[]; p: Avaliada }
type Hist = Map<string, Map<number, string[]>>;
export const historico = (ps: Avaliada[]): Hist => { const h: Hist = new Map(); for (const p of ps) { const k = chavePosicao(p.fen), m = h.get(k) ?? new Map<number, string[]>(); h.set(k, m); m.set(p.g, [...(m.get(p.g) ?? []), p.lance]); } return h; };
/** Quantas vezes jogou cada lance na posição, sem contar a própria partida `fora`. */
export const contar = (h: Hist, fen: string, fora = -1) => { const m = h.get(chavePosicao(fen)); if (!m) return undefined; const r: Record<string, number> = {}; for (const [g, us] of m) if (g !== fora) for (const u of us) r[u] = (r[u] ?? 0) + 1; return Object.keys(r).length ? r : undefined; };

export const nomes: string[] = ["maia"], onde = new Map([["maia", 0]]);
const numerar = (t: Tracos[]) => t.map((x) => { const e = Object.entries(x); for (const [k] of e) if (!onde.has(k)) { onde.set(k, nomes.length); nomes.push(k); } return [Int32Array.from(e, ([k]) => onde.get(k)!), Float64Array.from(e, ([, v]) => v)] as const; });
export const montar = (ps: Avaliada[], elo: number, mais: number[] = []): Ex[] => ps.map((p) => { const t = numerar(tracos({ ...p, maia: p.maia[elo] }).map((x, j) => { for (const e of mais) x[`maia-${e}`] = Math.log(Math.max(p.maia[e][j], 1e-4)); return x; })); return { g: p.g, alvo: p.lances.indexOf(p.lance), n: p.lances.length, idx: t.map((x) => x[0]), val: t.map((x) => x[1]), p }; });
export const prever = (x: Ex, w: Float64Array) => { const s = new Float64Array(x.n); let m = -1e9; for (let j = 0; j < x.n; j++) { let a = 0; for (let k = 0; k < x.idx[j].length; k++) a += w[x.idx[j][k]] * x.val[j][k]; s[j] = a; if (a > m) m = a; } let z = 0; for (let j = 0; j < x.n; j++) z += s[j] = Math.exp(s[j] - m); for (let j = 0; j < x.n; j++) s[j] /= z; return s; };
export function ajustar(xs: Ex[], lambda: number, passos = 160): Float64Array {
  const d = nomes.length, w = new Float64Array(d), m = new Float64Array(d), v = new Float64Array(d); w[0] = 1;
  for (let t = 1; t <= passos; t++) {
    const gr = new Float64Array(d); for (let k = 0; k < d; k++) gr[k] = lambda * (w[k] - (k ? 0 : 1));
    for (const x of xs) { const p = prever(x, w); for (let j = 0; j < x.n; j++) { const e = p[j] - (j === x.alvo ? 1 : 0); for (let k = 0; k < x.idx[j].length; k++) gr[x.idx[j][k]] += e * x.val[j][k]; } }
    const taxa = 0.06 * (1 - t / (passos + 1)) + 0.002;
    for (let k = 0; k < d; k++) { m[k] = 0.9 * m[k] + 0.1 * gr[k]; v[k] = 0.99 * v[k] + 0.01 * gr[k] ** 2; w[k] -= taxa * (m[k] / (1 - 0.9 ** t)) / (Math.sqrt(v[k] / (1 - 0.99 ** t)) + 1e-9); }
  }
  return w;
}
const medir = (xs: Ex[], w: Float64Array, h: Hist, k: number, fora: boolean) => { let ll = 0, ac = 0, top = 0; for (const x of xs) { const p = comHistorico([...prever(x, w)], x.p.lances, contar(h, x.p.fen, fora ? x.g : -1), k); ll += Math.log(Math.max(p[x.alvo], 1e-6)); ac += p[x.alvo]; if (p.indexOf(Math.max(...p)) === x.alvo) top++; } return { ll: ll / xs.length, acerto: ac / xs.length, topo: top / xs.length }; };

if (import.meta.main) {
  const id = process.argv[2], todas = carregar(id), treino = todas.filter((p) => !deProva(p.g)), h = historico(treino), f = (x: number) => x.toFixed(4);
  console.log(`${treino.length} posições de treino em ${new Set(treino.map((p) => p.g)).size} partidas`);
  // Validação cruzada por partida, só dentro do treino.
  let melhor = { ll: -9, elo: 0, lambda: 0, k: 0 }; const D = 3, bloco = (g: number) => Math.floor(g / 5) % D;
  for (let elo = 0; elo < ELOS.length; elo++) {
    const xs = montar(treino, elo), base = new Float64Array(400); base[0] = 1; const b = medir(xs, base, new Map(), 1, true);
    console.log(`Maia ${ELOS[elo]} pura: ll ${f(b.ll)} acerto ${f(b.acerto)} topo ${f(b.topo)}`);
    for (const lambda of [3, 12, 40]) {
      const ws = [...Array(D)].map((_, q) => ajustar(xs.filter((x) => bloco(x.g) !== q), lambda));
      for (const k of [2, 4, 8, 16]) {
        const rs = ws.map((w, q) => { const teste = xs.filter((x) => bloco(x.g) === q); return { n: teste.length, ...medir(teste, w, h, k, true) }; }), md = (c: "ll" | "acerto" | "topo") => rs.reduce((a, r) => a + r[c] * r.n, 0) / xs.length;
        if (md("ll") > melhor.ll) { melhor = { ll: md("ll"), elo, lambda, k }; console.log(`  λ${lambda} k${k}: ll ${f(md("ll"))} acerto ${f(md("acerto"))} topo ${f(md("topo"))}`); }
      }
    }
  }
  const w = ajustar(montar(treino, melhor.elo), melhor.lambda, 300), pesos = Object.fromEntries(nomes.map((n, i) => [n, Number(w[i].toFixed(3))]).filter(([, v]) => v));
  console.log("escolhido", melhor, "\n", Object.entries(pesos).sort((a, b) => Math.abs(b[1] as number) - Math.abs(a[1] as number)).map(([k, v]) => `${k} ${v}`).join(" | "));
  writeFileSync(new URL("modelo.json", pasta(id)), JSON.stringify({ elo: ELOS[melhor.elo], k: melhor.k, pesos }));
}
