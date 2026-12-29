/**
 * Teste final: o bot novo, o genérico de mesmo rating e outros bots de pessoas nas mesmas posições das partidas reservadas.
 * Só rode com o bot pronto: ajustar depois de ver o resultado estraga o teste.
 * Uso: node comparar.ts <id> <parte> <partes> (prepara) | node comparar.ts <id> resumo
 */
import { appendFileSync, existsSync, readFileSync } from "node:fs";
import { type Dado, distanciaTipos, type Jogador, type Medida, medir } from "../../src/bots/pessoal/aprender.ts";
import { classificar, TIPOS, type TipoErro } from "../../src/bots/pessoal/erros.ts";
import { preverLances } from "../../src/bots/pessoal/pessoal.ts";
import { BOTS_DO_APP } from "../../src/bots/doApp.ts";
import { BotGenerico, PARA_LICHESS } from "../../src/bots/generico.ts";
import { perfilGenerico } from "../../src/bots/registro.ts";
import { interpolar, pontosEsperados } from "../../src/revisao/curva.ts";
import { maiaNode } from "../motores-node.ts";
import { dados, gravar, lerJson, linhas, pasta, perfilDe, reserva } from "./comum.ts";

const [id, parte, partes] = process.argv.slice(2), fora = reserva(id), prova = dados(id).filter((d) => fora.has(d.jogo)), perfil = perfilDe(id), rating = perfil.rating;
const outros = BOTS_DO_APP.filter((b) => b.modelo && b.id !== id), niveis = [interpolar(PARA_LICHESS, rating), ...outros.map((b) => b.modelo!.elo)], chave = (d: Dado) => `${d.jogo}#${d.i}`;
if (parte !== "resumo") {
  const f = new URL(`comparar-${parte}.jsonl`, pasta(id)), tem = new Set(existsSync(f) ? readFileSync(f, "utf8").split("\n").filter(Boolean).map((l) => JSON.parse(l).chave) : []), m = maiaNode(); await m.carregar();
  for (const d of prova.filter((_, k) => k % Number(partes) === Number(parte)).filter((d) => !tem.has(chave(d)))) {
    const maia: [string, number][][] = []; for (const elo of niveis) maia.push((await m.prever({ fen: d.fen, anteriores: d.anteriores, elo, eloAdversario: elo })).lances);
    appendFileSync(f, JSON.stringify({ chave: chave(d), maia }) + "\n");
  }
  process.exit(0);
}
const maias = new Map(linhas(id, "comparar").map((l) => [l.chave, l.maia as [string, number][][]])), alinhar = (d: Dado, k: number) => { const m = new Map(maias.get(chave(d))![k]); return d.lances.map((u) => m.get(u) ?? 0); };
let s = 7; const sorte = () => (s = (s * 1103515245 + 12345) % 2147483648) / 2147483648, VEZES = 40;
/** O bot genérico de verdade, com as respostas dos motores já calculadas, jogando cada posição várias vezes. */
async function generico(d: Dado): Promise<number[]> {
  const cp = new Map(d.lances.map((u, i) => [u, d.cp[i]])), ordem = [...cp].sort((a, b) => b[1] - a[1]), prev = maias.get(chave(d))![0], conta = d.lances.map(() => 0);
  const m = { aleatorio: sorte, maia: () => ({ prever: async () => ({ lances: prev }) }), stockfish: () => ({ analisar: async (o: { somente?: string[] }) => ({ linhas: (o.somente ? o.somente.map((u) => [u, cp.get(u)!] as const) : ordem).map(([u, c]) => ({ pv: [u], cp: c })) }) }) };
  for (let i = 0; i < VEZES; i++) conta[d.lances.indexOf(await new BotGenerico(perfilGenerico(rating), m as any).escolherLance({ fen: d.fen, anteriores: d.anteriores } as any))]++;
  return conta.map((x) => x / VEZES);
}
type P = Map<string, number[]>;
const pessoal = (j: Jogador, k?: number): P => new Map(prova.map((d) => [chave(d), d.lances.length === 1 ? [1] : preverLances(j, { ...d, maia: k == null ? d.maia : alinhar(d, k) })]));
const gen: P = new Map(); for (const d of prova) gen.set(chave(d), await generico(d));
const novo = { modelo: perfil.modelo!, repertorio: perfil.repertorio! }, bots: [string, P][] = [[perfil.nome, pessoal(novo)], [`Genérico ${rating}`, gen], ...outros.map((b, i): [string, P] => [b.nome, pessoal(b as unknown as Jogador, i + 1)])];
const GR = 0.2, ER = 0.1, tab = new Map(prova.map((d) => { const t = pontosEsperados(Math.max(...d.cp), 1500); return [chave(d), d.cp.map((c) => Math.max(0, t - pontosEsperados(c, 1500)))]; })), pc = (x: number) => (100 * x).toFixed(1) + "%";
const tipoDe = new Map<string, TipoErro>(), tipo = (d: Dado, i: number) => { const k = `${chave(d)} ${i}`, t = d.cp.indexOf(Math.max(...d.cp)); if (!tipoDe.has(k)) tipoDe.set(k, classificar(d.fen, d.lances[i], d.cp[i], d.lances[t], d.cp[t])); return tipoDe.get(k)!; };
const conta = (ds: Dado[], f: (d: Dado) => number[]) => { const r = { igual: 0, perda: 0, graves: 0, tipos: Object.fromEntries(Object.keys(TIPOS).map((k) => [k, 0])) as Record<TipoErro, number> }; for (const d of ds) { const p = f(d), q = tab.get(chave(d))!; r.igual += p[d.lances.indexOf(d.lance)]; p.forEach((x, i) => { r.perda += x * q[i]; if (q[i] > GR) r.graves += x; if (q[i] > ER && x > 0.002) r.tipos[tipo(d, i)] += x; }); } const n = ds.length; return { igual: r.igual / n, perda: r.perda / n, graves: r.graves / n, tipos: Object.fromEntries(Object.entries(r.tipos).map(([k, v]) => [k, (100 * v) / n])) }; };
const ele = (d: Dado) => d.lances.map((u) => Number(u === d.lance)), corte = Math.max(...prova.map((d) => d.quando)) - 120 * 86_400, saida: Record<string, unknown> = {};
for (const [nome, ds] of [["todas as reservadas", prova], ["últimos 120 dias", prova.filter((d) => d.quando > corte)]] as const) {
  const jogos = new Set(ds.map((d) => d.jogo)).size, real = conta(ds, ele); console.log(`\n${nome}: ${jogos} partidas, ${ds.length} lances`); console.log(`  pessoa          perda ${pc(real.perda)} graves ${pc(real.graves)} | ${Object.values(real.tipos).map((x) => x.toFixed(1)).join(" ")}`);
  for (const [n, p] of bots) { const r = conta(ds, (d) => p.get(chave(d))!); console.log(`  ${n.padEnd(15)} iguais ${pc(r.igual)} perda ${pc(r.perda)} graves ${pc(r.graves)} | ${Object.values(r.tipos).map((x) => x.toFixed(1)).join(" ")} | distância dos tipos ${Object.keys(TIPOS).reduce((a, k) => a + Math.abs(real.tipos[k] - r.tipos[k]), 0).toFixed(2)}`); (saida[nome] ??= {} as any)[n] = r; }
  // Quanto da vantagem pode ser sorte das partidas que caíram na prova.
  for (const [n, p] of bots.slice(1)) { const g = new Map<string, number>(); for (const d of ds) { const i = d.lances.indexOf(d.lance); g.set(d.jogo, (g.get(d.jogo) ?? 0) + bots[0][1].get(chave(d))![i] - p.get(chave(d))![i]); } const v = [...g.values()], t = Array.from({ length: 2000 }, () => { let a = 0; for (let k = 0; k < v.length; k++) a += v[Math.floor(sorte() * v.length)]; return a / ds.length; }).sort((a, b) => a - b); console.log(`  vantagem sobre ${n}: ${(100 * v.reduce((a, b) => a + b, 0) / ds.length).toFixed(1)} pontos (95%: ${(100 * t[50]).toFixed(1)} a ${(100 * t[1949]).toFixed(1)})`); }
  for (const f of ["abertura", "meio", "final"]) { const { faseDe } = await import("../../src/bots/pessoal/tracos.ts"), v = ds.filter((d) => faseDe(d.fen) === f); console.log(`  ${f}: ${bots.map(([n, p]) => `${n} ${pc(conta(v, (d) => p.get(chave(d))!).igual)}`).join(", ")}`); }
}
const m: Medida = medir(novo, prova); console.log(`\ntempo por lance: pessoa ${m.tempo[0].toFixed(1)} s, bot ${m.tempo[1].toFixed(1)} s; erro ${m.erroTempo.toFixed(2)}; outros: ${outros.map((b) => { const x = medir(b as unknown as Jogador, prova, false); return `${b.nome} ${x.tempo[1].toFixed(1)} s, erro ${x.erroTempo.toFixed(2)}`; }).join("; ")}; distância dos tipos ${distanciaTipos(m).toFixed(2)}`);
console.log("\naberturas, frequência: pessoa | " + bots.map(([n]) => n).join(" | "));
for (const [t, f] of [["1º lance de brancas", (d: Dado) => d.i === 0], ["contra 1.e4", (d: Dado) => d.i === 1 && d.veio === "e2e4"], ["contra 1.d4", (d: Dado) => d.i === 1 && d.veio === "d2d4"], ["2º de brancas", (d: Dado) => d.i === 2], ["2º de pretas", (d: Dado) => d.i === 3], ["3º de brancas", (d: Dado) => d.i === 4], ["3º de pretas", (d: Dado) => d.i === 5]] as const) {
  const v = prova.filter(f), q = (g: (d: Dado) => number[]) => { const r: Record<string, number> = {}; for (const d of v) g(d).forEach((x, i) => { r[d.lances[i]] = (r[d.lances[i]] ?? 0) + x / v.length; }); return r; }, a = q(ele), b = bots.map(([, p]) => q((d) => p.get(chave(d))!)), dif = b.map((x) => [...new Set([...Object.keys(a), ...Object.keys(x)])].reduce((z, u) => z + Math.abs((a[u] ?? 0) - (x[u] ?? 0)), 0) / 2);
  console.log(`  ${t} (${v.length}): ` + Object.entries(a).sort((x, y) => y[1] - x[1]).slice(0, 4).map(([u, x]) => `${u} ${pc(x)} | ${b.map((y) => pc(y[u] ?? 0)).join(" | ")}`).join("; ") + ` ; diferença total ${dif.map(pc).join(" | ")}`);
}
gravar(id, "comparado.json", { saida, tempo: m.tempo });
