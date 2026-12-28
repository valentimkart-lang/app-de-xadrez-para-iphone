import { Chess } from "chess.js";
import { describe, expect, it } from "vitest";
import { capturadas, exportarPgn, FEN_INICIAL, novaPartida, Partida, podeDarMate } from "../src/nucleo/partida.ts";
import { destinosPrelance } from "../src/nucleo/prelance.ts";
import { formatar, tempoDe } from "../src/nucleo/relogio.ts";
import type { Ritmo } from "../src/nucleo/tipos.ts";

const T0 = 1_800_000_000_000;
const criar = (ritmo: Ritmo = { base: null, incremento: 0 }, fen?: string) => {
  const e = novaPartida({ modo: "local", w: { nome: "A" }, b: { nome: "B" }, ritmo, agora: T0 });
  return new Partida(fen ? { ...e, fenInicial: fen } : e);
};
const jogarTudo = (p: Partida, l: string) => l.split(" ").forEach((u) => expect(p.jogar(u, T0), u).not.toBeNull());

describe("perft (contagens de referência da chessprogramming wiki)", () => {
  const casos: [string, string, number[]][] = [
    ["inicial", FEN_INICIAL, [20, 400, 8902, 197281]],
    ["kiwipete", "r3k2r/p1ppqpb1/bn2pnp1/3PN3/1p2P3/2N2Q1p/PPPBBPPP/R3K2R w KQkq - 0 1", [48, 2039, 97862]],
    ["finais e en passant", "8/2p5/3p4/KP5r/1R3p1k/8/4P1P1/8 w - - 0 1", [14, 191, 2812, 43238]],
    ["promoções", "r3k2r/Pppp1ppp/1b3nbN/nP6/BBP1P3/q4N2/Pp1P2PP/R2Q1RK1 w kq - 0 1", [6, 264, 9467]],
    ["roque e promoção", "rnbq1k1r/pp1Pbppp/2p5/8/2B5/8/PPP1NnPP/RNBQK2R w KQ - 1 8", [44, 1486, 62379]],
    ["simétrica", "r4rk1/1pp1qppp/p1np1n2/2b1p1B1/2B1P1b1/P1NP1N2/1PP1QPPP/R4RK1 w - - 0 10", [46, 2079, 89890]],
  ];
  for (const [nome, fen, ns] of casos)
    it.concurrent(nome, () => ns.forEach((n, i) => expect(new Chess(fen).perft(i + 1)).toBe(n)), 120_000);
});

describe("fim de partida", () => {
  it("mate", () => { const p = criar(); jogarTudo(p, "f2f3 e7e5 g2g4 d8h4"); expect(p.estado.resultado).toEqual({ vencedor: "b", motivo: "mate" }); expect(p.jogar("a2a3")).toBeNull(); });
  it("afogamento", () => { const p = criar(undefined, "7k/5Q2/8/6K1/8/8/8/8 w - - 0 1"); jogarTudo(p, "g5g6"); expect(p.estado.resultado?.motivo).toBe("afogamento"); });
  it("tripla repetição", () => { const p = criar(); jogarTudo(p, "g1f3 g8f6 f3g1 f6g8 g1f3 g8f6 f3g1"); expect(p.acabou).toBe(false); jogarTudo(p, "f6g8"); expect(p.estado.resultado?.motivo).toBe("repeticao"); });
  it("repetição continua valendo depois de recarregar o estado salvo", () => {
    const p = criar(); jogarTudo(p, "g1f3 g8f6 f3g1 f6g8 g1f3 g8f6 f3g1");
    const q = new Partida(JSON.parse(JSON.stringify(p.estado))); jogarTudo(q, "f6g8"); expect(q.estado.resultado?.motivo).toBe("repeticao");
  });
  it("50 lances", () => { const p = criar(undefined, "7k/8/8/8/8/8/R7/K7 w - - 99 80"); jogarTudo(p, "a2b2"); expect(p.estado.resultado?.motivo).toBe("50lances"); });
  it("mate no 100º meio-lance vence a regra dos 50", () => { const p = criar(undefined, "7k/8/6K1/8/8/8/R7/8 w - - 99 80"); jogarTudo(p, "a2a8"); expect(p.estado.resultado?.motivo).toBe("mate"); });
  it("material insuficiente", () => { const p = criar(undefined, "7k/8/8/8/8/8/1p6/K1N5 w - - 0 1"); jogarTudo(p, "a1b2"); expect(p.estado.resultado?.motivo).toBe("material"); });
  it("desistência e acordo", () => { const p = criar(); p.desistir("w"); expect(p.estado.resultado).toEqual({ vencedor: "b", motivo: "desistencia" }); const q = criar(); q.empatar(); expect(q.estado.resultado?.vencedor).toBeNull(); });
});

describe("lances especiais", () => {
  it("roque dos dois lados", () => {
    const p = criar(undefined, "r3k2r/8/8/8/8/8/8/R3K2R w KQkq - 0 1");
    expect(p.destinos("e1")).toEqual(expect.arrayContaining(["g1", "c1"])); jogarTudo(p, "e1g1 e8c8");
    expect(p.estado.lances.map((l) => l.san)).toEqual(["O-O", "O-O-O"]);
  });
  it("não roca em xeque nem passando por casa atacada", () => {
    expect(criar(undefined, "4k3/8/8/8/4r3/8/8/R3K2R w KQ - 0 1").destinos("e1")).not.toContain("g1");
    const d = criar(undefined, "4k3/8/8/8/5r2/8/8/R3K2R w KQ - 0 1").destinos("e1"); expect(d).not.toContain("g1"); expect(d).toContain("c1");
  });
  it("en passant só no lance seguinte", () => {
    const p = criar(); jogarTudo(p, "e2e4 a7a6 e4e5 d7d5"); expect(p.destinos("e5")).toContain("d6"); jogarTudo(p, "a2a3 a6a5"); expect(p.destinos("e5")).not.toContain("d6");
  });
  it("promoção exige peça e aceita subpromoção", () => {
    const fen = "8/P6k/8/8/8/8/8/K7 w - - 0 1"; expect(criar(undefined, fen).ehPromocao("a7", "a8")).toBe(true);
    expect(criar(undefined, fen).jogar("a7a8")).toBeNull(); expect(criar(undefined, fen).jogar("a7a8n")?.san).toBe("a8=N");
  });
});

describe("relógio", () => {
  const r: Ritmo = { base: 180_000, incremento: 2000 };
  it("primeiro lance de cada lado é livre; depois desconta e soma o incremento", () => {
    const p = criar(r); p.jogar("e2e4", T0 + 9000); p.jogar("e7e5", T0 + 12_000);
    expect(p.estado.relogio!.restante).toEqual({ w: 180_000, b: 180_000 });
    p.jogar("g1f3", T0 + 22_000); expect(p.estado.relogio!.restante.w).toBe(172_000);
    expect(tempoDe(p.estado.relogio!, "b", T0 + 25_000)).toBe(177_000);
  });
  it("app congelado: na volta o tempo real passou e a seta caiu", () => {
    const p = criar(r); p.jogar("e2e4", T0); p.jogar("e7e5", T0);
    expect(p.verificarTempo(T0 + 179_000)).toBe(false); expect(p.jogar("g1f3", T0 + 200_000)).toBeNull();
    expect(p.estado.resultado).toEqual({ vencedor: "b", motivo: "tempo" });
  });
  it("app fechado: retoma do instante em que parou", () => {
    const p = criar(r); p.jogar("e2e4", T0); p.jogar("e7e5", T0);
    const q = new Partida(JSON.parse(JSON.stringify(p.estado))); q.pausarEm(T0 + 30_000);
    const dia = T0 + 86_400_000; expect(q.verificarTempo(dia)).toBe(false); q.retomar(dia);
    expect(tempoDe(q.estado.relogio!, "w", dia + 1000)).toBe(149_000);
  });
  it("queda de seta contra rei sozinho é empate", () => {
    const p = criar(r, "7k/8/8/8/8/8/1Q6/K7 w - - 0 1"); p.jogar("b2b3", T0); p.jogar("h8h7", T0);
    expect(p.verificarTempo(T0 + 181_000)).toBe(true); expect(p.estado.resultado).toEqual({ vencedor: null, motivo: "tempo-material" });
    expect(podeDarMate(p.chess, "w")).toBe(true);
  });
  it("formato", () => { expect(formatar(600_000)).toBe("10:00"); expect(formatar(61_001)).toBe("1:02"); expect(formatar(9_870)).toBe("0:09,8"); expect(formatar(0)).toBe("0:00,0"); });
});

describe("utilidades", () => {
  it("PGN reabre com os mesmos lances", () => {
    const p = criar({ base: 60_000, incremento: 0 }); jogarTudo(p, "f2f3 e7e5 g2g4 d8h4");
    const c = new Chess(); c.loadPgn(exportarPgn(p.estado)); expect(c.history()).toEqual(["f3", "e5", "g4", "Qh4#"]); expect(c.getHeaders().Result).toBe("0-1");
  });
  it("capturadas desconta promoções", () => {
    const r = capturadas("QQ5k/8/8/8/8/8/PPPPPPP1/K7 w - - 0 1"); expect(r.w.filter((x) => x === "p")).toHaveLength(0); expect(r.w).not.toContain("q"); expect(r.saldo).toBe(25);
  });
  it("pré-lance permite capturar peça própria e respeita a geometria", () => {
    const c = new Chess(); expect(destinosPrelance(c, "e7", "b").sort()).toEqual(["d6", "e5", "e6", "f6"]); expect(destinosPrelance(c, "e8", "b")).toContain("g8"); expect(destinosPrelance(c, "e2", "b")).toEqual([]);
  });
});
