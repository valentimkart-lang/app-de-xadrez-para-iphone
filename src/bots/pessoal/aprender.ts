/**
 * Aprende o jeito de jogar de uma pessoa a partir dos lances dela. O mesmo código serve ao treino completo, no
 * computador (scripts/pessoal), e à soma de partidas novas, no próprio iPhone.
 */
import { pontosEsperados } from "../../revisao/curva.ts";
import { chavePosicao } from "../posicao.ts";
import type { PerfilBot, Repertorio } from "../tipos.ts";
import { classificar, ERRO, GRAVE, type TipoErro, TIPOS } from "./erros.ts";
import type { Lance } from "./partidas.ts";
import { clarezaDaPosicao, preverLances } from "./pessoal.ts";
import { escalaDoRitmo, type Passo, situacaoDoTempo, tempoPessoal } from "./tempo.ts";
import { chances, comHistorico, type Fase, faseDe, nomesDeHabito, tracos, type Tracos } from "./tracos.ts";

/** Um lance da pessoa com a opinião dos motores sobre todos os lances possíveis. */
export interface Dado extends Lance { lances: string[]; cp: number[]; maia: number[] }
export type Jogador = { modelo: NonNullable<PerfilBot["modelo"]>; repertorio: Repertorio };

export const ELO = 960, NOS = 40_000, LAMBDA = 40;
/** Os tempos por lance são guardados como se toda partida fosse de 10 minutos. */
const BASE = 600_000;
/** Ajustes do sorteio, escolhidos por validação cruzada (scripts/pessoal/validar.ts). `inclina`: quanto dos erros que faltam é devolvido. */
export interface Receita { k: number; temperatura: number; inclina: number; habitos: boolean; /** uma partida vale metade a cada tantos dias */ meia: { lances: number; abertura: number }; /** nível da Maia com que os lances foram analisados */ elo?: number;
  /** Concentrar o sorteio exagera o que já é comum, como capturar. Os traços que começam assim voltam à frequência da pessoa. */ marcas?: string[]; passo?: Passo; /** freios do ajuste e da tabela de hábitos: maiores deixam o bot mais perto do nível médio */ lambda?: number; freio?: number }
export const RECEITA: Receita = { k: 3, temperatura: 0.68, inclina: 0.3, habitos: true, meia: { lances: 15, abertura: 15 } };
/** Um lote novo nunca pesa mais que isto no total, por maior que seja o dia. */
export const TETO_DO_LOTE = 0.25;
const FASES: Fase[] = ["abertura", "meio", "final"], DIA = 86_400;
const cai = (dias: number, meia: number) => 0.5 ** (Math.max(0, dias) / meia), soma = (v: number[]) => v.reduce((a, b) => a + b, 0), red = (x: number, n = 4) => Number(x.toFixed(n));

/** Resumo do que já foi aprendido: a curvatura do ajuste faz o papel das partidas antigas. */
export interface Memoria {
  /** fim da última partida usada (segundos) */
  ate: number; partidas: number;
  nomes: string[]; pesos: number[]; curvatura: number[];
  /** quantos lances o ajuste vale e a soma dos pesos por recência em `ate` */
  n: number; bruto: number;
  /** peso acumulado em cada grupo de tempo, e vezes que a posição apareceu e a pessoa desistiu */
  tempo: Record<string, number>;
  /** por lance do hábito: quantas vezes jogou e quantas o nível dela faria esperar */
  habitos: Record<string, [jogou: number, esperado: number]>;
  desiste: [ate: number, vezes: number, desistiu: number][];
}

const vistos = new WeakMap<Dado, Tracos[]>();
/** Os traços custam caro e não mudam: guarda enquanto o lance estiver na memória. */
const tracosDe = (d: Dado) => vistos.get(d) ?? (vistos.set(d, tracos(entrada(d))), vistos.get(d)!);

// ---------- pesos dos lances
interface Ex { alvo: number; n: number; idx: Int32Array[]; val: Float64Array[]; peso: number }
const entrada = (d: Dado) => ({ fen: d.fen, lances: d.lances, maia: d.maia, cp: d.cp, veio: d.veio, meu: d.meu });
const numerar = (t: Tracos[], nomes: string[], onde: Map<string, number>) => t.map((x) => {
  const e = Object.entries(x); for (const [k] of e) if (!onde.has(k)) { onde.set(k, nomes.length); nomes.push(k); }
  return [Int32Array.from(e, ([k]) => onde.get(k)!), Float64Array.from(e, ([, v]) => v)] as const;
});
function montar(ds: Dado[], ts: Tracos[][], peso: (d: Dado) => number, nomes: string[]): Ex[] {
  const onde = new Map(nomes.map((n, i) => [n, i]));
  return ds.map((d, i) => { const t = numerar(ts[i], nomes, onde); return { alvo: d.lances.indexOf(d.lance), n: d.lances.length, idx: t.map((x) => x[0]), val: t.map((x) => x[1]), peso: peso(d) }; });
}
/** Resolve A x = b para A simétrica positiva (Cholesky). */
function resolver(A: Float64Array, b: Float64Array): Float64Array {
  const n = b.length, L = A.slice(), x = b.slice();
  for (let j = 0; j < n; j++) {
    for (let k = 0; k < j; k++) { const l = L[j * n + k]; if (l) for (let i = j; i < n; i++) L[i * n + j] -= L[i * n + k] * l; }
    const r = Math.sqrt(L[j * n + j]); for (let i = j; i < n; i++) L[i * n + j] /= r;
  }
  for (let i = 0; i < n; i++) { for (let k = 0; k < i; k++) x[i] -= L[i * n + k] * x[k]; x[i] /= L[i * n + i]; }
  for (let i = n - 1; i >= 0; i--) { for (let k = i + 1; k < n; k++) x[i] -= L[k * n + i] * x[k]; x[i] /= L[i * n + i]; }
  return x;
}
interface Passado { centro: Float64Array; curva: Float64Array; peso: number }
/** Máxima verossimilhança com freio (λ puxa para "exatamente como a Maia"), por Newton. Devolve também a curvatura dos dados. */
function ajustar(xs: Ex[], d: number, passado?: Passado, lambda = LAMBDA): { w: Float64Array; curva: Float64Array } {
  let w = passado?.centro.slice() ?? new Float64Array(d); if (!passado) w[0] = 1;
  const base = new Float64Array(d); base[0] = 1;
  const olhar = (w: Float64Array, derivadas: boolean) => {
    let f = 0; const g = new Float64Array(d), H = new Float64Array(d * d), mu = new Float64Array(d);
    for (const x of xs) {
      const s = new Float64Array(x.n); let m = -Infinity; for (let j = 0; j < x.n; j++) { const ix = x.idx[j], v = x.val[j]; let a = 0; for (let k = 0; k < ix.length; k++) a += w[ix[k]] * v[k]; s[j] = a; if (a > m) m = a; }
      let z = 0; for (let j = 0; j < x.n; j++) z += s[j] = Math.exp(s[j] - m);
      f -= x.peso * Math.log(Math.max(s[x.alvo] / z, 1e-300)); if (!derivadas) continue;
      mu.fill(0);
      for (let j = 0; j < x.n; j++) { const p = s[j] / z, ix = x.idx[j], v = x.val[j]; for (let k = 0; k < ix.length; k++) { mu[ix[k]] += p * v[k]; g[ix[k]] += x.peso * (p - (j === x.alvo ? 1 : 0)) * v[k]; for (let l = 0; l < ix.length; l++) H[ix[k] * d + ix[l]] += x.peso * p * v[k] * v[l]; } }
      for (let a = 0; a < d; a++) if (mu[a]) for (let b = 0; b < d; b++) H[a * d + b] -= x.peso * mu[a] * mu[b];
    }
    if (passado) {
      // As partidas antigas entram pela parábola em volta do ajuste que elas deram.
      const dif = w.map((v, i) => v - passado.centro[i]);
      for (let a = 0; a < d; a++) { let h = 0; for (let b = 0; b < d; b++) { const c = passado.curva[a * d + b] * passado.peso; h += c * dif[b]; H[a * d + b] += c; } const g0 = -LAMBDA * (passado.centro[a] - base[a]) * passado.peso; f += dif[a] * (g0 + h / 2); g[a] += g0 + h; }
    }
    const curva = H.slice(); for (let a = 0; a < d; a++) { const e = w[a] - base[a]; f += (lambda / 2) * e * e; g[a] += lambda * e; H[a * d + a] += lambda; }
    return { f, g, H, curva };
  };
  for (let passo = 0; ; passo++) {
    const o = olhar(w, true), dir = resolver(o.H, o.g), queda = o.g.reduce((a, x, i) => a + x * dir[i], 0);
    if (queda < 1e-6 || passo >= 25) return { w, curva: o.curva };
    let t = 1; for (; t > 1e-4; t /= 2) { const w2 = w.map((v, i) => v - t * dir[i]); if (olhar(w2, false).f <= o.f - 1e-4 * t * queda) { w = w2; break; } }
    if (t <= 1e-4) return { w, curva: o.curva };
  }
}
const triangulo = (H: Float64Array, d: number) => { const r: number[] = []; for (let a = 0; a < d; a++) for (let b = 0; b <= a; b++) r.push(red(H[a * d + b], 2)); return r; };

// ---------- hábitos
/** Vezes imaginárias que seguram a tabela: um lance visto duas ou três vezes quase não muda nada. */
const FREIO_HABITO = 10;
function contarHabitos(m: Memoria["habitos"], vs: Visto[], pesos: Record<string, number>, k: number): Memoria["habitos"] {
  const r = Object.fromEntries(Object.entries(m).map(([n, x]) => [n, [...x] as [number, number]]));
  for (const v of vs) { const p = comHistorico(chances(v.t, pesos), v.d.lances, v.jogados, k); nomesDeHabito(v.d.fen, v.d.lances).forEach((n, i) => { const x = (r[n] ??= [0, 0]); x[1] += v.peso * p[i]; if (v.d.lances[i] === v.d.lance) x[0] += v.peso; }); }
  return Object.fromEntries(Object.entries(r).filter(([, [a, b]]) => a + b > 0.3).map(([n, [a, b]]) => [n, [red(a, 2), red(b, 2)]]));
}
const tabelaHabitos = (m: Memoria["habitos"], freio = FREIO_HABITO) => Object.fromEntries(Object.entries(m).map(([n, [a, b]]) => [n, red(Math.log((a + freio) / (b + freio)), 3)]).filter(([, v]) => Math.abs(v as number) >= 0.02)) as Record<string, number>;
const comHabitos = (vs: Visto[], h: Record<string, number>) => vs.map((v) => ({ ...v, h: nomesDeHabito(v.d.fen, v.d.lances).map((n) => h[n] ?? 0) }));

// ---------- quantidade de erro
const perdasDe = (d: Dado) => { const topo = pontosEsperados(Math.max(...d.cp), 1500); return d.cp.map((c) => Math.max(0, topo - pontosEsperados(c, 1500))); };
const leve = (x: number) => Math.min(x, 0.1), pesada = (x: number) => Math.max(0, x - 0.1);
interface Visto { d: Dado; h?: number[]; t: Tracos[]; perdas: number[]; fase: Fase; peso: number; jogados?: Record<string, number> }
/** Procura, em cada fase, a inclinação que deixa a perda leve e a pesada do sorteio iguais ao alvo. */
function calibrar(vs: Visto[], c: Receita, pesos: Record<string, number>, alvo: (f: Fase, bot: (i: Record<string, number>) => [number, number], eu: [number, number]) => [number, number], inicio: Record<string, number> = {}): Record<string, number> {
  const r = { ...inicio };
  for (const f of FASES) {
    const v = vs.filter((x) => x.fase === f), W = soma(v.map((x) => x.peso)); if (v.length < 20) continue;
    const media = (g: (x: Visto) => [number, number]) => { let a = 0, b = 0; for (const x of v) { const [p, q] = g(x); a += x.peso * p; b += x.peso * q; } return [a / W, b / W] as [number, number]; };
    const eu = media((x) => { const p = x.perdas[x.d.lances.indexOf(x.d.lance)]; return [leve(p), pesada(p)]; });
    const bot = (i: Record<string, number>) => media((x) => { const p = comHistorico(chances(x.t, pesos, c.temperatura, i, x.h), x.d.lances, x.jogados, c.k); return [soma(p.map((y, j) => y * leve(x.perdas[j]))), soma(p.map((y, j) => y * pesada(x.perdas[j])))]; });
    const [al, ag] = alvo(f, bot, eu), kl = `perda-leve ${f}`, kg = `perda-grave ${f}`, i = { ...r, [kl]: r[kl] ?? 0, [kg]: r[kg] ?? 0 };
    for (let n = 0; n < 12; n++) { const [l, g] = bot(i); i[kl] += Math.log(Math.max(al, 1e-4) / Math.max(l, 1e-4)); i[kg] += Math.log(Math.max(ag, 1e-4) / Math.max(g, 1e-4)); }
    r[kl] = red(Math.max(-2, Math.min(2, i[kl])) * c.inclina, 3); r[kg] = red(Math.max(-2, Math.min(2, i[kg])) * c.inclina, 3);
  }
  return r;
}

/** Acerta a frequência de cada traço de `marcas` no sorteio com a da pessoa, de uma vez só, partindo da inclinação já calibrada. */
function calibrarMarcas(vs: Visto[], c: Receita, pesos: Record<string, number>, inicio: Record<string, number>): Record<string, number> {
  const marca = (k: string) => c.marcas!.some((m) => k.startsWith(m)), nomes = [...new Set(vs.flatMap((v) => v.t.flatMap((x) => Object.keys(x))))].filter(marca), eu: Record<string, number> = {}, r = { ...inicio };
  for (const v of vs) { const t = v.t[v.d.lances.indexOf(v.d.lance)]; for (const k in t) if (marca(k)) eu[k] = (eu[k] ?? 0) + v.peso * t[k]; }
  const freio = 0.002 * soma(vs.map((v) => v.peso));
  for (let n = 0; n < 8; n++) {
    const bot: Record<string, number> = {};
    for (const v of vs) { const p = comHistorico(chances(v.t, pesos, c.temperatura, r, v.h), v.d.lances, v.jogados, c.k); v.t.forEach((t, i) => { for (const k in t) if (marca(k)) bot[k] = (bot[k] ?? 0) + v.peso * p[i] * t[k]; }); }
    // Traços andam juntos (capturar, retomar, trocar): meio passo de cada vez para não oscilar.
    for (const k of nomes) r[k] = Math.max(-1, Math.min(1, (r[k] ?? 0) + 0.5 * Math.log(((eu[k] ?? 0) + freio) / ((bot[k] ?? 0) + freio))));
  }
  for (const k of nomes) r[k] = red(r[k], 3);
  return r;
}

// ---------- tempo e desistência
const NIVEIS = 21;
/** Quantis de amostras com peso, do menor ao maior. */
export function quantis(v: [valor: number, peso: number][]): number[] {
  v.sort((a, b) => a[0] - b[0]); const W = soma(v.map((x) => x[1])), r: number[] = []; let i = 0, a = v[0][1] / 2;
  for (let q = 0; q < NIVEIS; q++) { const alvo = (q / (NIVEIS - 1)) * 0.995 * W; while (i < v.length - 1 && a < alvo) { a += (v[i][1] + v[i + 1][1]) / 2; i++; } r.push(red(v[i][0], 1)); }
  return r;
}
/** Desfaz uma tabela de quantis em amostras de mesmo peso. Usar os próprios quantis contaria demais os dois extremos. */
const amostras = (q: number[], peso: number, n = 80): [number, number][] => Array.from({ length: n }, (_, i) => { const x = ((i + 0.5) / n) * (q.length - 1), a = Math.floor(x); return [q[a] + (q[a + 1] - q[a]) * (x - a), peso / n]; });
const grupos = (rep: Repertorio, d: Dado) => { const g = `${faseDe(d.fen)} ${situacaoDoTempo(d.veio, d.lance, d.lances.length)}`; return [g, `${g} ${clarezaDaPosicao({ repertorio: rep }, d.fen, d.maia)}`]; };
// O primeiro lance fica fora: no chess.com ele mede a espera pela conexão.
const temTempo = (d: Dado) => d.i > 1 && Number.isFinite(d.gastou);
export const DEGRAUS = [-90_000, -1200, -800, -500];
const degrau = (cp: number) => DEGRAUS.find((x) => cp <= x);
/** Partida que a pessoa largou, com a avaliação da posição final para ela. */
export interface Desistencia { jogo: string; cp: number }
const tabelaDesiste = (m: Memoria["desiste"]): [number, number][] => m.map(([ate, vezes, n]) => [ate, red(n / Math.max(1, vezes + n), 4)]);
function contarDesistencias(m: Memoria["desiste"], ds: Dado[], fins: Desistencia[]): Memoria["desiste"] {
  const r = m.map((x) => [...x] as [number, number, number]);
  for (const d of ds) { const g = degrau(Math.max(...d.cp)); if (g != null) r.find((x) => x[0] === g)![1]++; }
  for (const f of fins) { const g = degrau(f.cp); if (g != null) r.find((x) => x[0] === g)![2]++; }
  return r;
}

const objeto = (nomes: string[], w: ArrayLike<number>) => Object.fromEntries(nomes.map((n, i) => [n, red(w[i])]));
const somarRepertorio = (rep: Repertorio, ds: Dado[], peso: (d: Dado) => number) => { for (const d of ds) { const p = (rep[chavePosicao(d.fen)] ??= {}); p[d.lance] = (p[d.lance] ?? 0) + peso(d); } return rep; };
const arrumar = (rep: Repertorio) => Object.fromEntries(Object.entries(rep).map(([k, v]) => [k, Object.fromEntries(Object.entries(v).map(([u, n]) => [u, red(n, 3)]).filter(([, n]) => (n as number) >= 0.01))]).filter(([, v]) => Object.keys(v as object).length)) as Repertorio;

/** Treino completo, com todos os lances em mãos. `naAbertura` limita o repertório às posições que vale a pena guardar. */
export function treinar(ds: Dado[], fins: Desistencia[], c = RECEITA): Jogador {
  const MEIA_VIDA = c.meia;
  const ate = Math.max(...ds.map((d) => d.quando)), dias = (d: Dado) => (ate - d.quando) / DIA, bruto = soma(ds.map((d) => cai(dias(d), MEIA_VIDA.lances)));
  const ts = ds.map(tracosDe), nomes = ["maia"], peso = (d: Dado) => (cai(dias(d), MEIA_VIDA.lances) * ds.length) / bruto;
  const { w, curva } = ajustar(montar(ds, ts, peso, nomes), nomes.length, undefined, c.lambda), pesos = objeto(nomes, w);
  const cheio = somarRepertorio({}, ds, (d) => cai(dias(d), MEIA_VIDA.abertura)), jogos = new Map<string, Set<string>>(), cedo = new Set<string>();
  for (const d of ds) { const k = chavePosicao(d.fen); (jogos.get(k) ?? jogos.set(k, new Set()).get(k)!).add(d.jogo); if (d.i < 24) cedo.add(k); }
  // Ao calibrar, a posição não pode contar com o lance da própria partida: seria colar a resposta.
  const vs = ds.map((d, i): Visto => { const j = { ...cheio[chavePosicao(d.fen)] }; j[d.lance] -= cai(dias(d), MEIA_VIDA.abertura); if (j[d.lance] < 1e-9) delete j[d.lance]; return { d, t: ts[i], perdas: perdasDe(d), fase: faseDe(d.fen), peso: peso(d), jogados: Object.keys(j).length ? j : undefined }; });
  const contagem = c.habitos ? contarHabitos({}, vs, pesos, c.k) : {}, habitos = tabelaHabitos(contagem, c.freio);
  const vh = comHabitos(vs, habitos);
  let inclina = c.inclina ? calibrar(vh, c, pesos, (_f, _b, eu) => eu) : {};
  if (c.marcas) inclina = calibrarMarcas(vh, c, pesos, inclina);
  const baldes = new Map<string, [number, number][]>();
  ds.forEach((d, i) => { if (temTempo(d)) for (const g of grupos({ [chavePosicao(d.fen)]: vs[i].jogados ?? {} }, d)) (baldes.get(g) ?? baldes.set(g, []).get(g)!).push([d.gastou / 1000 / escalaDoRitmo(d.base, BASE, c.passo?.ritmo), cai(dias(d), MEIA_VIDA.lances)]); });
  const uteis = [...baldes].filter(([, v]) => v.length >= 30), sobra: number[] = [];
  for (let n = 0; n < 16; n++) { const v = ds.filter((d) => Math.floor(Number(d.fen.split(" ")[5]) / 5) === n).map((d) => d.resta / d.base).sort((a, b) => a - b); if (v.length < 20) break; sobra.push(red(v[v.length >> 1], 3)); }
  const desiste = contarDesistencias(DEGRAUS.map((x) => [x, 0, 0]), ds, fins), dia = (t: number) => new Date(t * 1000).toISOString().slice(0, 10), partidas = new Set(ds.map((d) => d.jogo)).size;
  return {
    repertorio: arrumar(Object.fromEntries(Object.entries(cheio).filter(([k]) => cedo.has(k) || jogos.get(k)!.size > 1))),
    modelo: {
      elo: c.elo ?? ELO, nos: NOS, meia: c.meia, k: c.k, temperatura: c.temperatura, pesos, inclina, habitos, desiste: tabelaDesiste(desiste),
      tempo: { base: BASE, quantis: Object.fromEntries(uteis.map(([k, v]) => [k, quantis(v)])), sobra, passo: c.passo },
      feitoCom: { partidas, de: dia(Math.min(...ds.map((d) => d.quando))), ate: dia(ate) },
      memoria: { ate, partidas, nomes, pesos: [...w].map((x) => red(x)), curvatura: triangulo(curva, nomes.length), n: ds.length, bruto: red(bruto, 1), tempo: Object.fromEntries(uteis.map(([k, v]) => [k, red(soma(v.map((x) => x[1])), 1)])), habitos: contagem, desiste },
    },
  };
}

/** Soma partidas novas a um bot já treinado, sem precisar das antigas. As antigas perdem peso com o tempo; as novas têm teto. */
export function somar(j: Jogador, novos: Dado[], fins: Desistencia[]): Jogador {
  const m = j.modelo.memoria, MEIA_VIDA = j.modelo.meia ?? RECEITA.meia; if (!m) throw new Error("esta versão do bot não aceita partidas novas");
  const ate = Math.max(m.ate, ...novos.map((d) => d.quando)), passou = (ate - m.ate) / DIA, dias = (d: Dado) => (ate - d.quando) / DIA;
  const velho = m.bruto * cai(passou, MEIA_VIDA.lances), novoBruto = soma(novos.map((d) => cai(dias(d), MEIA_VIDA.lances))), teto = Math.min(1, (TETO_DO_LOTE / (1 - TETO_DO_LOTE)) * (velho / novoBruto));
  const bruto = velho + novoBruto * teto, n = m.n + novos.length, nomes = [...m.nomes], ts = novos.map(tracosDe);
  const peso = (d: Dado) => (cai(dias(d), MEIA_VIDA.lances) * teto * n) / bruto, xs = montar(novos, ts, peso, nomes), D = nomes.length;
  const centro = new Float64Array(D), curva = new Float64Array(D * D); m.pesos.forEach((v, i) => { centro[i] = v; });
  for (let a = 0, i = 0; a < m.nomes.length; a++) for (let b = 0; b <= a; b++, i++) curva[a * D + b] = curva[b * D + a] = m.curvatura[i];
  const r = ajustar(xs, D, { centro, curva, peso: (velho * n) / bruto / m.n }), pesos = objeto(nomes, r.w);
  const vs = novos.map((d, i): Visto => ({ d, t: ts[i], perdas: perdasDe(d), fase: faseDe(d.fen), peso: peso(d), jogados: j.repertorio[chavePosicao(d.fen)] }));
  const mais = n / m.n, contagem = contarHabitos(Object.fromEntries(Object.entries(m.habitos).map(([x, [a, b]]) => [x, [(a * velho * mais) / bruto, (b * velho * mais) / bruto]])), vs, pesos, j.modelo.k), habitos = tabelaHabitos(contagem);
  // O alvo mistura o que o bot já erra com o que a pessoa errou agora, na proporção do peso de cada lado.
  const parte = (novoBruto * teto) / bruto, antes = j.modelo.inclina ?? {};
  const inclina = calibrar(comHabitos(vs, habitos), { ...RECEITA, k: j.modelo.k, temperatura: j.modelo.temperatura ?? 1, inclina: 1 }, pesos, (_f, bot, eu) => { const b = bot(antes); return [0, 1].map((i) => b[i] * (1 - parte + parte * Math.min(3, eu[i] / Math.max(b[i], 1e-4)))) as [number, number]; }, antes);
  const repertorio = arrumar(somarRepertorio(Object.fromEntries(Object.entries(j.repertorio).map(([k, v]) => [k, Object.fromEntries(Object.entries(v).map(([u, x]) => [u, x * cai(passou, MEIA_VIDA.abertura)]))])), novos.filter((d) => d.i < 24 || j.repertorio[chavePosicao(d.fen)]), (d) => cai(dias(d), MEIA_VIDA.abertura)));
  const q = { ...j.modelo.tempo.quantis }, tempo = { ...m.tempo };
  for (const g of Object.keys(q)) {
    const v = novos.filter((d) => temTempo(d) && grupos(j.repertorio, d).includes(g)).map((d): [number, number] => [d.gastou / 1000 / escalaDoRitmo(d.base, j.modelo.tempo.base, j.modelo.tempo.passo?.ritmo), cai(dias(d), MEIA_VIDA.lances) * teto]), w = (tempo[g] ?? 30) * cai(passou, MEIA_VIDA.lances);
    if (v.length) q[g] = quantis([...amostras(q[g], w), ...v]); tempo[g] = red(w + soma(v.map((x) => x[1])), 1);
  }
  const desiste = contarDesistencias(m.desiste, novos, fins), partidas = m.partidas + new Set(novos.map((d) => d.jogo)).size;
  return { repertorio, modelo: { ...j.modelo, pesos, inclina, habitos, tempo: { ...j.modelo.tempo, quantis: q }, desiste: tabelaDesiste(desiste),
    feitoCom: { ...j.modelo.feitoCom!, partidas, ate: new Date(ate * 1000).toISOString().slice(0, 10) },
    memoria: { ate, partidas, nomes, pesos: [...r.w].map((x) => red(x)), curvatura: triangulo(r.curva, D), n, bruto: red(bruto, 1), tempo, habitos: contagem, desiste } } };
}

// ---------- prova
export interface Medida {
  lances: number; partidas: number;
  /** chance média que o bot dá ao lance que a pessoa jogou, e a mesma conta em logaritmo */
  igual: number; ll: number;
  perda: [pessoa: number, bot: number]; graves: [number, number];
  /** erros por 100 lances, por tipo */
  tipos: Record<TipoErro, [number, number]>;
  /** segundos por lance e o quanto a previsão de tempo erra (menor é melhor) */
  tempo: [number, number]; erroTempo: number;
}
/** Compara o bot com a pessoa nas mesmas posições. A chance de cada lance é exata, sem sorteio. */
export function medir(j: Jogador, ds: Dado[], comTipos = true): Medida {
  const s = { igual: 0, ll: 0, pe: 0, pb: 0, ge: 0, gb: 0, te: 0, tb: 0, et: 0, nt: 0 }, tipos = Object.fromEntries(Object.keys(TIPOS).map((k) => [k, [0, 0]])) as Record<TipoErro, [number, number]>;
  for (const d of ds) {
    const p = d.lances.length === 1 ? [1] : preverLances(j, entrada(d), tracosDe(d)), perdas = perdasDe(d), eu = d.lances.indexOf(d.lance), topo = d.cp.indexOf(Math.max(...d.cp));
    s.igual += p[eu]; s.ll += Math.log(Math.max(p[eu], 1e-6)); s.pe += perdas[eu]; s.ge += Number(perdas[eu] > GRAVE);
    p.forEach((q, i) => { s.pb += q * perdas[i]; if (perdas[i] > GRAVE) s.gb += q; if (comTipos && perdas[i] > ERRO && (q > 0.002 || i === eu)) { const t = tipos[classificar(d.fen, d.lances[i], d.cp[i], d.lances[topo], d.cp[topo])]; t[1] += q; if (i === eu) t[0]++; } });
    if (temTempo(d)) {
      const sit = { fase: faseDe(d.fen), situacao: situacaoDoTempo(d.veio, d.lance, d.lances.length), clareza: clarezaDaPosicao(j, d.fen, d.maia), numero: Number(d.fen.split(" ")[5]), ritmo: { base: d.base, incremento: 0 }, resta: d.resta };
      const v = [...Array(NIVEIS)].map((_, i) => tempoPessoal(j.modelo.tempo, { ...sit, aleatorio: () => (i + 0.5) / NIVEIS }) / 1000), y = d.gastou / 1000;
      let a = 0, b = 0; for (const x of v) { a += Math.abs(x - y); for (const z of v) b += Math.abs(x - z); }
      s.te += y; s.tb += soma(v) / NIVEIS; s.et += a / NIVEIS - b / NIVEIS / NIVEIS / 2; s.nt++;
    }
  }
  const n = ds.length || 1, nt = s.nt || 1; for (const t of Object.values(tipos)) { t[0] *= 100 / n; t[1] *= 100 / n; }
  return { lances: ds.length, partidas: new Set(ds.map((d) => d.jogo)).size, igual: s.igual / n, ll: s.ll / n, perda: [s.pe / n, s.pb / n], graves: [s.ge / n, s.gb / n], tipos, tempo: [s.te / nt, s.tb / nt], erroTempo: s.et / nt };
}
export const distanciaTipos = (m: Medida) => soma(Object.values(m.tipos).map(([a, b]) => Math.abs(a - b)));

/** Em quantas de cada 100 provas sorteadas a nova ganha: mede quanto da vantagem pode ser sorte de quais partidas caíram na prova. */
function certeza(ds: Dado[], ganho: (m: Dado[]) => number): number {
  const jogos = new Map<string, Dado[]>(); for (const d of ds) (jogos.get(d.jogo) ?? jogos.set(d.jogo, []).get(d.jogo)!).push(d);
  const v = [...jogos.values()].map((x) => x.length * ganho(x)); let s = 7, ok = 0; const sorte = () => (s = (s * 1103515245 + 12345) % 2147483648) / 2147483648;
  for (let i = 0; i < 1000; i++) { let t = 0; for (let k = 0; k < v.length; k++) t += v[Math.floor(sorte() * v.length)]; if (t > 0) ok++; }
  return ok / 1000;
}
/** Poucas partidas provam pouco: abaixo de 6 não decide; até 40 pede vantagem em 90% dos sorteios; daí em diante, 97,5%. */
export const PROVA_MINIMA = 6;
const exigencia = (partidas: number) => (partidas < 40 ? 0.9 : 0.975);

export interface Escolha { muda: "tudo" | "ritmo" | "nada"; motivo: string; jogador: Jogador; antes: Medida; depois: Medida }
/** Só o que não mexe na escolha dos lances: tempo por lance e desistência. */
export const comRitmoDe = (a: Jogador, b: Jogador): Jogador => ({ repertorio: a.repertorio, modelo: { ...a.modelo, tempo: b.modelo.tempo, desiste: b.modelo.desiste, memoria: undefined } });
/**
 * Compara a versão em uso com a que aprendeu mais, em partidas que nenhuma das duas usou. Os lances só trocam se a nova
 * explicar melhor os da pessoa, sem perder lances iguais (folga de meio ponto) nem piorar a qualidade. O ritmo é julgado à parte.
 */
export function escolher(atual: Jogador, nova: Jogador, prova: Dado[]): Escolha {
  const antes = medir(atual, prova), toda = medir(nova, prova), longe = (m: Medida) => Math.abs(m.perda[0] - m.perda[1]), nada = (motivo: string): Escolha => ({ muda: "nada", motivo, jogador: atual, antes, depois: toda });
  if (antes.partidas < PROVA_MINIMA) return nada(`ainda há poucas partidas reservadas para a prova: ${antes.partidas} de ${PROVA_MINIMA}`);
  const pede = exigencia(antes.partidas), ll = (j: Jogador, v: Dado[]) => medir(j, v, false).ll, et = (j: Jogador, v: Dado[]) => medir(j, v, false).erroTempo;
  const semMemoria = { repertorio: nova.repertorio, modelo: { ...nova.modelo, memoria: undefined } };
  let porque = "";
  if (toda.igual < antes.igual - 0.005) porque = "a versão nova joga menos lances iguais aos da pessoa";
  else if (longe(toda) > longe(antes) + 0.003) porque = "a qualidade dos lances ficou mais longe";
  else if (certeza(prova, (v) => ll(nova, v) - ll(atual, v)) < pede) porque = "a vantagem nos lances cabe na margem de sorte";
  else if (toda.erroTempo <= antes.erroTempo * 1.02) return { muda: "tudo", motivo: "a versão nova joga mais parecido", jogador: semMemoria, antes, depois: toda };
  const ritmo = comRitmoDe(atual, nova);
  if (certeza(prova.filter(temTempo), (v) => et(atual, v) - et(ritmo, v)) >= pede) return { muda: "ritmo", motivo: porque || "só o tempo por lance melhorou com certeza", jogador: ritmo, antes, depois: medir(ritmo, prova) };
  return nada(porque || "o tempo por lance ficou mais longe");
}

export interface Diferenca { jogo: string; fen: string; lance: string; chance: number; prefere: string; chancePrefere: number; perda: number }
/** Os lances da pessoa que o bot menos esperava, no máximo dois por partida. */
export function diferencas(j: Jogador, ds: Dado[], quantas = 5): Diferenca[] {
  const por = new Map<string, number>();
  return ds.filter((d) => d.lances.length > 1).map((d) => { const p = preverLances(j, entrada(d), tracosDe(d)), i = d.lances.indexOf(d.lance), t = p.indexOf(Math.max(...p)); return { jogo: d.jogo, fen: d.fen, lance: d.lance, chance: p[i], prefere: d.lances[t], chancePrefere: p[t], perda: perdasDe(d)[i] }; })
    .filter((x) => x.prefere !== x.lance).sort((a, b) => (b.chancePrefere - b.chance) - (a.chancePrefere - a.chance)).filter((x) => { const n = (por.get(x.jogo) ?? 0) + 1; por.set(x.jogo, n); return n <= 2; }).slice(0, quantas);
}
