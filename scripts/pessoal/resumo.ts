/**
 * Como a pessoa joga, só com as partidas de treino. "nível" é o que a Maia espera de gente do mesmo nível nas mesmas posições.
 * Uso: node resumo.ts <id> <usuario> [dias]
 */
import { classificar, TIPOS, type TipoErro } from "../../src/bots/pessoal/erros.ts";
import { corDe, type PartidaCrua } from "../../src/bots/pessoal/partidas.ts";
import { faseDe, tracos } from "../../src/bots/pessoal/tracos.ts";
import { aberturaDe } from "../../src/bots/pessoal/novas.ts";
import { pontosEsperados } from "../../src/revisao/curva.ts";
import { Chess } from "chess.js";
import type { Dado } from "../../src/bots/pessoal/aprender.ts";
import { dados, desistencias, partidas, reserva } from "./comum.ts";

const [id, usuario, dias = "9999"] = process.argv.slice(2), fora = reserva(id), xs = partidas(id).filter((x) => !fora.has(x.url)), fim = xs.at(-1)!.end_time, jogos = new Map(xs.filter((x) => fim - x.end_time < Number(dias) * 86_400).map((x) => [x.url, x]));
const ds = dados(id).filter((d) => jogos.has(d.jogo)), pc = (x: number) => (100 * x).toFixed(1) + "%", med = (v: number[]) => v.reduce((a, b) => a + b, 0) / (v.length || 1), meio = (v: number[]) => [...v].sort((a, b) => a - b)[v.length >> 1];
const lado = (x: PartidaCrua) => corDe(x, usuario) === "w" ? x.white : x.black, outro = (x: PartidaCrua) => corDe(x, usuario) === "w" ? x.black : x.white, ponto = (x: PartidaCrua) => lado(x).result === "win" ? 1 : outro(x).result === "win" ? 0 : 0.5;
const exemplo = (d: Dado, u = d.lance) => { const x = jogos.get(d.jogo)!, c = new Chess(d.fen), n = d.fen.split(" "); return `${n[5]}${n[1] === "w" ? "." : "..."}${c.move(u).san} (${new Date(x.end_time * 1000).toLocaleDateString("pt-BR", { timeZone: "America/Sao_Paulo" })}, ${n[1] === "w" ? "brancas" : "pretas"} contra ${outro(x).username})`; };
console.log(`${jogos.size} partidas, ${ds.length} lances; pontos ${pc(med([...jogos.values()].map(ponto)))}`);
for (const [nome, f] of [["brancas", (x: PartidaCrua) => corDe(x, usuario) === "w"], ["pretas", (x: PartidaCrua) => corDe(x, usuario) === "b"]] as const) {
  const v = [...jogos.values()].filter(f), m = new Map<string, number[]>(); for (const x of v) { const a = aberturaDe(x); m.set(a, [...(m.get(a) ?? []), ponto(x)]); }
  console.log(`\n${nome}: ${v.length} partidas, ${pc(med(v.map(ponto)))} dos pontos | ` + [...m].sort((a, b) => b[1].length - a[1].length).slice(0, 7).map(([n, r]) => `${n} ${r.length} (${pc(med(r))})`).join(", "));
}
const jogados = (t: string, f: (d: Dado) => boolean) => { const m: Record<string, number> = {}, v = ds.filter(f); for (const d of v) m[d.lance] = (m[d.lance] ?? 0) + 1; console.log(`  ${t} (${v.length}): ` + Object.entries(m).sort((a, b) => b[1] - a[1]).slice(0, 5).map(([u, n]) => `${u} ${pc(n / v.length)}`).join(", ")); };
jogados("1º lance de brancas", (d) => d.i === 0); jogados("contra 1.e4", (d) => d.i === 1 && d.veio === "e2e4"); jogados("contra 1.d4", (d) => d.i === 1 && d.veio === "d2d4"); jogados("2º lance de brancas", (d) => d.i === 2); jogados("3º lance de brancas", (d) => d.i === 4);

interface L { d: Dado; perda: number; fase: string; t: Record<string, number>; esp: (k: string) => number; tipo?: TipoErro; topo: number; seg: number; perdas: number[] }
const ls: L[] = ds.filter((d) => d.lances.length > 1).map((d) => {
  const ts = tracos(d), eu = d.lances.indexOf(d.lance), melhor = d.cp.indexOf(Math.max(...d.cp)), topo = pontosEsperados(d.cp[melhor], 1500), perdas = d.cp.map((c) => Math.max(0, topo - pontosEsperados(c, 1500))), z = d.maia.reduce((a, b) => a + b, 0);
  return { d, perda: perdas[eu], perdas, fase: faseDe(d.fen), t: ts[eu], esp: (k) => ts.reduce((a, t, i) => a + (d.maia[i] / z) * (t[k] ?? 0), 0), topo: d.cp[melhor], seg: d.gastou / 1000, tipo: perdas[eu] > 0.1 ? classificar(d.fen, d.lance, d.cp[eu], d.lances[melhor], d.cp[melhor]) : undefined };
});
const espPerda = (l: L, f: (p: number) => number) => { const z = l.d.maia.reduce((a, b) => a + b, 0); return l.perdas.reduce((a, p, i) => a + (l.d.maia[i] / z) * f(p), 0); };
const linha = (t: string, v: L[]) => v.length && console.log(`  ${t.padEnd(24)} ${String(v.length).padStart(5)} lances | perda ${pc(med(v.map((l) => l.perda)))} (nível ${pc(med(v.map((l) => espPerda(l, (p) => p))))}) | graves ${pc(med(v.map((l) => Number(l.perda > 0.2))))} (nível ${pc(med(v.map((l) => espPerda(l, (p) => Number(p > 0.2)))))}) | ${med(v.filter((l) => l.d.i > 1).map((l) => l.seg)).toFixed(1)} s, mediana ${meio(v.filter((l) => l.d.i > 1).map((l) => l.seg))?.toFixed(1)}`);
console.log("\nfases"); for (const f of ["abertura", "meio", "final"]) linha(f, ls.filter((l) => l.fase === f));
console.log("situação"); linha("ganhando (+3 ou mais)", ls.filter((l) => l.topo >= 300)); linha("equilibrada", ls.filter((l) => Math.abs(l.topo) < 300)); linha("perdendo (-3 ou menos)", ls.filter((l) => l.topo <= -300));
console.log("relógio"); linha("mais de metade", ls.filter((l) => l.d.resta / l.d.base > 0.5)); linha("entre 10% e metade", ls.filter((l) => l.d.resta / l.d.base <= 0.5 && l.d.resta / l.d.base > 0.1)); linha("menos de 10%", ls.filter((l) => l.d.resta / l.d.base <= 0.1));
console.log("\ntipos de erro por 100 lances"); for (const k of Object.keys(TIPOS) as TipoErro[]) { const v = ls.filter((l) => l.tipo === k); console.log(`  ${TIPOS[k].padEnd(38)} ${((100 * v.length) / ls.length).toFixed(2)} | ` + ["abertura", "meio", "final"].map((f) => `${f} ${((100 * v.filter((l) => l.fase === f).length) / ls.filter((l) => l.fase === f).length).toFixed(1)}`).join(" ") + ` | ex.: ${v.sort((a, b) => b.d.quando - a.d.quando).filter((l) => Math.abs(l.topo) < 400).slice(0, 2).map((l) => `${exemplo(l.d)} em vez de ${exemplo(l.d, l.d.lances[l.d.cp.indexOf(Math.max(...l.d.cp))]).split(" ")[0]}`).join("; ")}`); }
// Tática: só um lance ganha muito mais que todos os outros, e não é só retomar uma peça.
const unicas = ls.filter((l) => { const o = [...l.perdas].sort((a, b) => a - b); const u = l.d.lances[l.d.cp.indexOf(Math.max(...l.d.cp))]; return o[1] >= 0.2 && u.slice(2, 4) !== l.d.veio?.slice(2, 4) && l.topo > -300; }), acha = (l: L) => l.d.lance === l.d.lances[l.d.cp.indexOf(Math.max(...l.d.cp))];
const tat = (t: string, v: L[]) => v.length && console.log(`  ${t.padEnd(28)} ${v.length} chances | achou ${pc(med(v.map((l) => Number(acha(l)))))} (nível ${pc(med(v.map((l) => l.d.maia[l.d.cp.indexOf(Math.max(...l.d.cp))] / l.d.maia.reduce((a, b) => a + b, 0))))}) | gastou ${meio(v.map((l) => l.seg)).toFixed(1)} s`);
console.log("\nlance único que decide"); tat("todas", unicas); for (const f of ["abertura", "meio", "final"]) tat(f, unicas.filter((l) => l.fase === f)); for (const [n, p] of [["cavalo", "n"], ["bispo", "b"], ["torre", "r"], ["dama", "q"], ["peão", "p"], ["rei", "k"]]) tat(`com ${n}`, unicas.filter((l) => new Chess(l.d.fen).get(l.d.lances[l.d.cp.indexOf(Math.max(...l.d.cp))].slice(0, 2) as any)?.type === p));
console.log("  achou:", unicas.filter(acha).filter((l) => l.seg > 5 && l.topo > 100 && l.topo < 900).slice(-3).map((l) => exemplo(l.d)).join("; "));
console.log("\nhábitos por 100 lances: ele / nível"); const chaves = new Set(ls.flatMap((l) => Object.keys(l.t))), h = [...chaves].filter((k) => !/^(maia|perda|melhor)/.test(k)).map((k) => { const a = med(ls.map((l) => l.t[k] ?? 0)), b = med(ls.map((l) => l.esp(k))); return { k, a, b, z: (a - b) / Math.sqrt((Math.abs(b) + 1e-4) / ls.length) }; }).sort((x, y) => Math.abs(y.z) - Math.abs(x.z)); console.log("  " + h.slice(0, 22).map((x) => `${x.k} ${(100 * x.a).toFixed(1)}/${(100 * x.b).toFixed(1)}`).join(" | "));
const roques = [...jogos.values()].map((x) => { const v = ds.filter((d) => d.jogo === x.url), r = v.find((d) => /^e[18][gc][18]$/.test(d.lance) && new Chess(d.fen).get(d.lance.slice(0, 2) as any)?.type === "k"); return r && { n: Number(r.fen.split(" ")[5]), curto: r.lance[2] === "g" }; }), rr = roques.filter(Boolean) as { n: number; curto: boolean }[];
console.log(`\nroque: ${pc(rr.length / roques.length)} das partidas, ${pc(med(rr.map((r) => Number(r.curto))))} curto, mediana no lance ${meio(rr.map((r) => r.n))}`);
const vira = (sinal: number) => [...jogos.values()].filter((x) => ds.some((d) => d.jogo === x.url && sinal * Math.max(...d.cp) >= 500 && d.i > 10)), g = vira(1), p = vira(-1), des = desistencias(id).filter((x) => jogos.has(x.jogo));
console.log(`esteve +5: ${g.length} partidas, fez ${pc(med(g.map(ponto)))} dos pontos | esteve -5: ${p.length}, fez ${pc(med(p.map(ponto)))} | desistiu em ${des.length} (${pc(des.length / jogos.size)}), avaliação mediana ${meio(des.map((x) => x.cp))}`);
const r = new Map<string, number>(); for (const x of jogos.values()) if (ponto(x) === 0) r.set(lado(x).result, (r.get(lado(x).result) ?? 0) + 1); console.log("como perde:", [...r].map(([k, v]) => `${k} ${v}`).join(", "));
