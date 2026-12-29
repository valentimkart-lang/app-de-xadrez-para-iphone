import type { Ritmo } from "../../nucleo/tipos.ts";
import type { Fase } from "./tracos.ts";

export type Situacao = "retoma" | "poucos" | "normal";
/** Tempos reais da pessoa, em segundos, do menor ao maior, por fase e situação; `sobra` é a fração do relógio que costuma restar a cada 5 lances. */
export interface ModeloTempo { base: number; /** com `clareza`, a chave também diz se o lance era óbvio e se a posição era conhecida */ quantis: Record<string, number[]>; sobra: number[] }

export const situacaoDoTempo = (veio: string | null, lance: string, legais: number): Situacao => (veio && veio.slice(2, 4) === lance.slice(2, 4) ? "retoma" : legais <= 4 ? "poucos" : "normal");

/** Lance óbvio, claro ou difícil, pela chance do lance mais comum no nível; posição já conhecida sai mais rápido. */
export const clarezaDe = (maisComum: number, conhecida: boolean) => `${maisComum > 0.6 ? "obvio" : maisComum > 0.35 ? "claro" : "dificil"}${conhecida ? " conhecida" : ""}`;
/** Soma do repertório a partir da qual a posição conta como conhecida. */
export const CONHECIDA = 0.5;

export function tempoPessoal(m: ModeloTempo, o: { fase: Fase; situacao: Situacao; clareza?: string; numero: number; ritmo: Ritmo; resta: number | null; aleatorio: () => number }): number {
  const q = m.quantis[`${o.fase} ${o.situacao} ${o.clareza}`] ?? m.quantis[`${o.fase} ${o.situacao}`] ?? m.quantis[`${o.fase} normal`], x = o.aleatorio() * (q.length - 1), i = Math.min(q.length - 2, Math.floor(x));
  const t = (q[i] + (q[i + 1] - q[i]) * (x - i)) * 1000;
  if (o.ritmo.base == null || o.resta == null) return Math.min(t, 20_000);
  // Em outro ritmo, encolhe ou estica na proporção; se gastou mais que o costume, acelera.
  const escala = (o.ritmo.base + 40 * o.ritmo.incremento) / m.base, costume = m.sobra[Math.min(m.sobra.length - 1, Math.floor(o.numero / 5))];
  const pressa = Math.min(1, o.resta / o.ritmo.base / costume);
  return Math.max(0, Math.min(t * escala * pressa, o.resta * 0.2, o.resta / 12 + o.ritmo.incremento * 0.8 + t * escala * 0.3));
}
