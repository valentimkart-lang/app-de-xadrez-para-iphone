import { describe, expect, test } from "vitest";
import { Falador, type Guarda, INTERVALO, momentoDoLance } from "../src/bots/falas.ts";
import { tempoPessoal } from "../src/bots/pessoal/tempo.ts";
import { chances, comHistorico, tracos } from "../src/bots/pessoal/tracos.ts";
import { novaPartida, Partida } from "../src/nucleo/partida.ts";
import valentim from "../src/bots/perfis/valentim.json";

const memoria = (): Guarda & { v: string | null } => ({ v: null, ler() { return this.v; }, gravar(s) { this.v = s; } });
describe("falas", () => {
  test("nunca repete em partidas seguidas, em nenhum momento", () => {
    const g = memoria(), antes: Record<string, string | null> = {};
    for (let n = 0; n < 300; n++) { const f = new Falador(valentim.falas, `p${n}`, g); for (const [q, l] of [["inicio", 0], ["captura", 8], ["xeque", 16], ["perda", 24], ["boa", 32], ["tempo", 40], ["vitoria", 41]] as const) { const x = f.falar(q, l); expect(x).toBeTruthy(); expect(x).not.toBe(antes[q]); antes[q] = x; } }
  });
  test("no máximo uma a cada 8 lances durante a partida, e a do fim sempre sai", () => {
    const f = new Falador(valentim.falas, "p", memoria()); expect(f.falar("inicio", 0)).toBeTruthy(); expect(f.falar("captura", 5)).toBeNull(); expect(f.falar("captura", INTERVALO)).toBeTruthy(); expect(f.falar("xeque", 15)).toBeNull(); expect(f.falar("xeque", 16)).toBeTruthy(); expect(f.falar("derrota", 17)).toBeTruthy();
  });
  test("reabrir a mesma partida não repete o início nem zera a contagem", () => { const g = memoria(); new Falador(valentim.falas, "p", g).falar("inicio", 0); const f = new Falador(valentim.falas, "p", g); expect(f.falar("inicio", 0)).toBeNull(); expect(f.falar("captura", 3)).toBeNull(); });
  const jogar = (...us: string[]) => { const p = new Partida(novaPartida({ modo: "bot", w: { nome: "a" }, b: { nome: "b" }, ritmo: { base: null, incremento: 0 }, humano: "w" })); us.forEach((u) => { if (!p.jogar(u)) throw new Error(u); }); return p.estado; };
  test("peça ganha, peça perdida, troca e xeque", () => {
    expect(momentoDoLance(jogar("e2e4", "e7e5", "d1g4", "d7d5", "a2a3", "c8g4"), "b")).toBe("captura");
    expect(momentoDoLance(jogar("e2e4", "e7e5", "d1g4", "d7d5", "a2a3", "c8g4"), "w")).toBe("perda");
    expect(momentoDoLance(jogar("e2e4", "e7e5", "g1f3", "b8c6", "f1b5", "a7a6", "b5c6"), "w")).toBeNull();
    expect(momentoDoLance(jogar("e2e4", "e7e5", "g1f3", "b8c6", "f1b5", "a7a6", "b5c6", "d7c6"), "b")).toBeNull();
    expect(momentoDoLance(jogar("e2e4", "e7e5", "g1f3", "f8b4", "a2a3", "b4d2"), "b")).toBe("xeque");
  });
});
describe("bot pessoal", () => {
  test("chances somam 1 e o histórico pesa conforme as vezes", () => {
    const fen = "rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1", l = ["e2e4", "d2d4"], t = tracos({ fen, lances: l, maia: [0.5, 0.5], cp: [30, 30], veio: null, meu: null }), p = chances(t, { maia: 1 });
    expect(p[0] + p[1]).toBeCloseTo(1); const h = comHistorico(p, l, { e2e4: 98 }, 2); expect(h[0]).toBeCloseTo(0.99); expect(h[0] + h[1]).toBeCloseTo(1);
  });
  test("o tempo nunca passa de um quinto do que resta, em nenhum ritmo", () => {
    const m = { base: 600_000, quantis: { "meio normal": [1, 8, 60] }, sobra: [1, 0.9, 0.8] };
    for (const [base, incremento] of [[60_000, 0], [180_000, 2000], [600_000, 0]]) for (const f of [1, 0.3, 0.05, 0.005]) for (const x of [0, 0.5, 1]) expect(tempoPessoal(m, { fase: "meio", situacao: "normal", numero: 20, ritmo: { base, incremento }, resta: base * f, aleatorio: () => x })).toBeLessThanOrEqual(base * f * 0.2);
  });
});
