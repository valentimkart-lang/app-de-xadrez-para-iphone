import type { Cor, EstadoRelogio, Ritmo } from "./tipos.ts";
import { outra } from "./tipos.ts";

/**
 * O relógio nunca conta "tiques": guarda o instante em que começou e calcula
 * a diferença. Por isso continua certo mesmo quando o iOS congela o app.
 */
export function criarRelogio(r: Ritmo): EstadoRelogio | null {
  return r.base == null ? null : { restante: { w: r.base, b: r.base }, ativo: null, desde: null };
}

export function tempoDe(rel: EstadoRelogio, cor: Cor, agora: number): number {
  const gasto = rel.ativo === cor && rel.desde != null ? Math.max(0, agora - rel.desde) : 0;
  return Math.max(0, rel.restante[cor] - gasto);
}

/** Fecha o tempo de quem jogou e passa a vez. `iniciar` = já pode contar para o outro. */
export function passarVez(rel: EstadoRelogio, jogou: Cor, incremento: number, agora: number, iniciar: boolean): EstadoRelogio {
  const contava = rel.ativo === jogou;
  const sobra = tempoDe(rel, jogou, agora) + (contava ? incremento : 0);
  return {
    restante: { ...rel.restante, [jogou]: sobra } as EstadoRelogio["restante"],
    ativo: iniciar ? outra(jogou) : null,
    desde: iniciar ? agora : null,
  };
}

export function parar(rel: EstadoRelogio, agora: number): EstadoRelogio {
  return { restante: { w: tempoDe(rel, "w", agora), b: tempoDe(rel, "b", agora) }, ativo: null, desde: null };
}

export function formatar(ms: number): string {
  if (ms < 20_000) {
    const d = Math.floor(ms / 100);
    return `0:${String(Math.floor(d / 10)).padStart(2, "0")},${d % 10}`;
  }
  const s = Math.ceil(ms / 1000);
  const h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60), r = String(s % 60).padStart(2, "0");
  return h ? `${h}:${String(m).padStart(2, "0")}:${r}` : `${m}:${r}`;
}
