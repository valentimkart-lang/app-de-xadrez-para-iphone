import { Chess } from "chess.js";
import { chavePosicao } from "../bots/posicao.ts";
import type { EstadoPartida } from "../nucleo/tipos.ts";
import { MATE } from "../motores/uci.ts";
import { interpolar, pontosEsperados } from "./curva.ts";
import { explicar } from "./explicar.ts";
import { hash53 } from "./hash.ts";
import { melhorCaptura, VALOR } from "./tatica.ts";
import type { AnalisePosicao, Categoria, LanceRevisado, ResumoLado, Revisao } from "./tipos.ts";

export const VERSAO_REVISAO = 1;
export const RATING_PADRAO = 1000;
export type Livro = Record<string, [eco: string, nome: string] | 0>;

/** Faixas de perda informadas na documentação do chess.com. */
export function faixa(perda: number): Categoria {
  return perda <= 0.0005 ? "melhor" : perda <= 0.02 ? "excelente" : perda <= 0.05 ? "bom"
    : perda <= 0.1 ? "imprecisao" : perda <= 0.2 ? "erro" : "capivarada";
}

/**
 * Sacrifício de verdade: depois do lance o adversário pode ganhar pelo menos dois pontos líquidos
 * capturando uma peça (peão não conta), já descontado o que o lance capturou.
 */
export function ehSacrificio(fenAntes: string, fenDepois: string, uci: string): boolean {
  const alvo = melhorCaptura(fenDepois);
  if (!alvo || alvo.peca === "p") return false;
  const c = new Chess(fenAntes);
  const m = c.move({ from: uci.slice(0, 2), to: uci.slice(2, 4), promotion: uci[4] });
  return alvo.ganho - (m.captured ? VALOR[m.captured] : 0) >= 2;
}

interface Dados {
  fenAntes: string; fenDepois: string; uci: string; antes: AnalisePosicao; cpDepois: number; rating: number;
  /** perda do lance anterior do adversário */
  perdaAdversario: number;
  /** casa em que o adversário acabou de capturar */
  recaptura: string | null;
  opcoes: number;
}

export function classificar(d: Dados): { categoria: Categoria; perda: number } {
  const ep = (cp: number) => pontosEsperados(cp, d.rating);
  const jogouMelhor = d.uci === d.antes.melhor;
  const epAntes = ep(d.antes.cp), epDepois = jogouMelhor ? Math.max(ep(d.cpDepois), epAntes) : ep(d.cpDepois);
  const perda = jogouMelhor ? 0 : Math.max(0, epAntes - epDepois);
  const epSegundo = d.antes.segundo == null ? null : ep(d.antes.segundo);
  const deuMate = d.cpDepois >= MATE;

  if (d.opcoes > 1 && !deuMate) {
    const jaGanha = epSegundo != null && epSegundo >= 0.93;
    if (perda <= (d.rating < 1000 ? 0.03 : 0.02) && epDepois >= 0.45 && !jaGanha && ehSacrificio(d.fenAntes, d.fenDepois, d.uci))
      return { categoria: "brilhante", perda };
    // Único lance que segura ou decide a partida, fora recapturas óbvias.
    if (jogouMelhor && epSegundo != null && !jaGanha && epAntes >= 0.3 && epAntes - epSegundo >= 0.1 && d.uci.slice(2, 4) !== d.recaptura)
      return { categoria: "otimo", perda };
  }
  // O adversário errou, dava para tomar a dianteira e o lance devolveu a chance.
  if (perda > 0.1 && d.perdaAdversario > 0.1 && epAntes >= 0.6 && epDepois >= 0.3 && epDepois <= 0.62)
    return { categoria: "chance", perda };
  return { categoria: faixa(perda), perda };
}

/** Fórmula pública do Lichess; a do chess.com (CAPS2) não é divulgada. */
export const precisaoDoLance = (perdaPct: number) => Math.min(100, Math.max(0, 103.1668 * Math.exp(-0.04354 * perdaPct) - 3.1669));
const pct = (cp: number) => 100 / (1 + Math.exp(-0.00368208 * Math.max(-1000, Math.min(1000, cp))));

export function precisaoDaPartida(cpsBrancas: number[], cor: "w" | "b"): number {
  const ps = cpsBrancas.map(pct), janela = Math.min(8, Math.max(2, Math.floor((ps.length - 1) / 10)));
  const desvio = (v: number[]) => { const m = v.reduce((a, b) => a + b, 0) / v.length; return Math.sqrt(v.reduce((a, b) => a + (b - m) ** 2, 0) / v.length); };
  let soma = 0, pesos = 0, inversos = 0, n = 0;
  for (let i = 1; i < ps.length; i++) {
    if ((i % 2 === 1) !== (cor === "w")) continue;
    const perda = Math.max(0, cor === "w" ? ps[i - 1] - ps[i] : ps[i] - ps[i - 1]);
    const p = precisaoDoLance(perda), ini = Math.max(0, Math.min(i - 1, ps.length - janela));
    const peso = Math.min(12, Math.max(0.5, desvio(ps.slice(ini, ini + janela))));
    soma += p * peso; pesos += peso; inversos += 1 / Math.max(p, 1); n++;
  }
  return n ? (soma / pesos + n / inversos) / 2 : 100;
}

/** Precisão média por rating, medida em partidas entre os bots deste app (scripts/ajustar-curva.ts). */
export const PRECISAO_RATING: [number, number][] = [
  [50, 100], [72, 250], [77, 600], [81, 1000], [83.5, 1500], [86.5, 2000], [92.5, 2600], [98, 2900],
];
export function ratingEstimado(precisao: number, rating: number | undefined, lances: number): number {
  const bruto = interpolar(PRECISAO_RATING, precisao);
  // Uma partida só diz pouco (a precisão varia uns 7 pontos no mesmo nível), então a
  // estimativa fica entre o que a precisão sugere e o rating conhecido, ou o padrão.
  const confianca = 0.65 * Math.min(1, lances / 25);
  const r = confianca * bruto + (1 - confianca) * (rating ?? RATING_PADRAO);
  return Math.min(3000, Math.max(100, Math.round(r / 50) * 50));
}

export const CATEGORIAS: Categoria[] = ["brilhante", "otimo", "melhor", "excelente", "bom", "livro", "imprecisao", "erro", "chance", "capivarada"];

export function montarRevisao(p: EstadoPartida, posicoes: AnalisePosicao[], livro: Livro): Revisao {
  const fens = [p.fenInicial, ...p.lances.map((l) => l.fen)];
  const r = { w: p.jogadores.w.rating ?? p.jogadores.b.rating ?? RATING_PADRAO, b: p.jogadores.b.rating ?? p.jogadores.w.rating ?? RATING_PADRAO };
  let noLivro = true, abertura: Revisao["abertura"] = null, perdaAnterior = 0;
  const cps = [Math.max(-1000, Math.min(1000, posicoes[0].cp * (fens[0].split(" ")[1] === "w" ? 1 : -1)))];
  const lances: LanceRevisado[] = p.lances.map((l, i) => {
    const antes = posicoes[i], depois = posicoes[i + 1], cpDepois = -depois.cp;
    const c = new Chess(fens[i]), legais = c.moves({ verbose: true });
    const anterior = p.lances[i - 1];
    const recaptura = anterior && /x/.test(anterior.san) ? anterior.uci.slice(2, 4) : null;
    let { categoria, perda } = classificar({
      fenAntes: fens[i], fenDepois: l.fen, uci: l.uci, antes, cpDepois, rating: r[l.cor],
      perdaAdversario: perdaAnterior, recaptura, opcoes: legais.length,
    });
    const verbete = noLivro ? livro[hash53(chavePosicao(l.fen))] : undefined;
    noLivro = verbete !== undefined;
    if (noLivro) { if (verbete) abertura = { eco: verbete[0], nome: verbete[1] }; categoria = "livro"; }
    perdaAnterior = perda;
    const sinal = l.cor === "w" ? 1 : -1;
    cps.push(cpDepois * sinal);
    const textos = explicar({ fenAntes: fens[i], fenDepois: l.fen, uci: l.uci, categoria, antes, depois, rating: r[l.cor], abertura: abertura?.nome });
    return {
      indice: i, cor: l.cor, uci: l.uci, san: l.san, categoria, perda, melhor: antes.melhor,
      cpBrancas: cpDepois * sinal, mateBrancas: depois.mate == null ? (cpDepois >= MATE ? 0 : null) : -depois.mate * sinal,
      texto: textos.texto, castigo: textos.castigo,
    };
  });
  const lado = (cor: "w" | "b"): ResumoLado => {
    const meus = lances.filter((l) => l.cor === cor), precisao = precisaoDaPartida(cps, cor);
    const contagem = Object.fromEntries(CATEGORIAS.map((k) => [k, meus.filter((l) => l.categoria === k).length])) as Record<Categoria, number>;
    return { precisao: Math.round(precisao * 10) / 10, rating: ratingEstimado(precisao, p.jogadores[cor].rating, meus.length), contagem };
  };
  return { partidaId: p.id, versao: VERSAO_REVISAO, abertura, lances, w: lado("w"), b: lado("b") };
}
