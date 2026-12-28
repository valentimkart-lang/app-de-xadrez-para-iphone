import { readFileSync } from "node:fs";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { novaPartida, Partida, FEN_INICIAL } from "../src/nucleo/partida.ts";
import { analisarPartida } from "../src/revisao/analisar.ts";
import { classificar, ehSacrificio, faixa, montarRevisao, precisaoDaPartida, ratingEstimado } from "../src/revisao/classificar.ts";
import { pontosEsperados } from "../src/revisao/curva.ts";
import { ganhoNaCasa, melhorCaptura } from "../src/revisao/tatica.ts";
import { MATE, type MotorUci } from "../src/motores/uci.ts";
import { stockfishNode } from "../scripts/motores-node.ts";
import { Chess } from "chess.js";

const livro = JSON.parse(readFileSync("public/dados/livro.json", "utf8"));
let motor: MotorUci;
beforeAll(() => { motor = stockfishNode(); });
afterAll(() => motor.encerrar());

async function revisar(sans: string, w = 700, b = 700, fen = FEN_INICIAL) {
  const p = new Partida({ ...novaPartida({ modo: "local", w: { nome: "A", rating: w }, b: { nome: "B", rating: b }, ritmo: { base: null, incremento: 0 } }), fenInicial: fen });
  const c = new Chess(fen);
  for (const s of sans.split(" ")) expect(p.jogar(c.move(s).lan), s).not.toBeNull();
  let n = 0;
  const a = await analisarPartida(p.estado, motor, { nos: 60_000, aoProgredir: () => n++ });
  expect(n).toBe(p.estado.lances.length + 1);
  return montarRevisao(p.estado, a, livro);
}

describe("faixas e curva", () => {
  it("limites", () => expect([0, 0.02, 0.021, 0.05, 0.051, 0.1, 0.11, 0.2, 0.21].map(faixa)).toEqual(["melhor", "excelente", "bom", "bom", "imprecisao", "imprecisao", "erro", "erro", "capivarada"]));
  it("a mesma vantagem vale menos para iniciantes", () => { expect(pontosEsperados(300, 600)).toBeLessThan(pontosEsperados(300, 2000)); expect(pontosEsperados(0, 600)).toBe(0.5); expect(pontosEsperados(MATE - 3, 600)).toBe(1); });
  it("precisão: perfeita é 100, com capivarada cai", () => { expect(precisaoDaPartida([20, 20, 20, 20, 20], "w")).toBeCloseTo(100, 0); expect(precisaoDaPartida([20, 20, 20, -600, -600, -600], "w")).toBeLessThan(75); });
  it("rating estimado sobe com a precisão", () => expect(ratingEstimado(90, 700, 40)).toBeGreaterThan(ratingEstimado(60, 700, 40)));
});

describe("tática", () => {
  it("trocas são contadas até o fim", () => {
    expect(melhorCaptura("4k3/8/8/3p4/4P3/8/8/4K3 w - - 0 1")).toEqual({ casa: "d5", peca: "p", ganho: 1 });
    expect(ganhoNaCasa(new Chess("3rk3/8/8/3p4/8/8/8/3QK3 w - - 0 1"), "d5")).toBe(1 - 9);
  });
  it("sacrifício", () => {
    const f = "r1bqkbnr/ppp2ppp/2np4/4p3/2B1P3/2N2N2/PPPP1PPP/R1BQK2R w KQkq - 0 4", c = new Chess(f); c.move("Bxf7+");
    expect(ehSacrificio(f, c.fen(), "c4f7")).toBe(true);
  });
});

describe("partidas conhecidas", () => {
  it("mate do pastor: livro, capivarada e mate", async () => {
    const r = await revisar("e4 e5 Qh5 Nc6 Bc4 Nf6 Qxf7#");
    expect(r.lances[0].categoria).toBe("livro"); expect(r.lances[5].categoria).toBe("capivarada"); expect(r.lances[5].texto).toMatch(/mate em 1/);
    expect(r.lances[6].texto).toBe("Xeque-mate."); expect(["melhor", "otimo"]).toContain(r.lances[6].categoria); expect(r.w.precisao).toBeGreaterThan(r.b.precisao);
  }, 30_000);
  it("mate de Légal: entrega a dama e é brilhante", async () => {
    const r = await revisar("e4 e5 Nf3 d6 Bc4 Bg4 Nc3 g6 Nxe5 Bxd1 Bxf7+ Ke7 Nd5#");
    expect(r.lances[8].categoria).toBe("brilhante"); expect(r.lances[8].texto).toMatch(/dama/); expect(r.lances[9].categoria).toBe("capivarada"); expect(r.abertura?.nome).toMatch(/[A-Z]/);
  }, 30_000);
  it("chance perdida: não captura a dama entregue", async () => {
    const r = await revisar("e4 e5 Nf3 Qg5 a3", 700, 700); expect(r.lances[3].categoria).toBe("capivarada"); expect(r.lances[4].categoria).toBe("chance"); expect(r.lances[4].texto).toMatch(/Cxg5 ganhava a dama/);
  }, 30_000);
  it("chance não esconde capivarada que perde a partida", () => {
    const antes = { cp: 700, mate: null, melhor: "a2a3", pv: ["a2a3"], segundo: 600 };
    expect(classificar({ fenAntes: FEN_INICIAL, fenDepois: FEN_INICIAL, uci: "h2h3", antes, cpDepois: -900, rating: 1500, perdaAdversario: 0.4, recaptura: null, opcoes: 20 }).categoria).toBe("capivarada");
  });
});
