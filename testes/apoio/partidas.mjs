// Partidas inventadas para os testes, no formato da API do chess.com: jogos clássicos com relógio, sem ninguém real.
import { Chess } from "chess.js";
const JOGOS = [
  "e4 e5 Nf3 d6 d4 Bg4 dxe5 Bxf3 Qxf3 dxe5 Bc4 Nf6 Qb3 Qe7 Nc3 c6 Bg5 b5 Nxb5 cxb5 Bxb5+ Nbd7 O-O-O Rd8 Rxd7 Rxd7 Rd1 Qe6 Bxd7+ Nxd7 Qb8+ Nxb8 Rd8#",
  "e4 e5 Nf3 Nc6 Bc4 Nd4 Nxe5 Qg5 Nxf7 Qxg2 Rf1 Qxe4+ Be2 Nf3#",
  "e4 c6 d4 d5 Nc3 dxe4 Nxe4 Nd7 Qe2 Ngf6 Nd6#",
  "e4 e5 f4 exf4 Bc4 Qh4+ Kf1 b5 Bxb5 Nf6 Nf3 Qh6 d3 Nh5 Nh4 Qg5 Nf5 c6 g4 Nf6 Rg1 cxb5 h4 Qg6 h5 Qg5 Qf3 Ng8 Bxf4 Qf6 Nc3 Bc5 Nd5 Qxb2",
];
/** `eu` alterna de cor; quem não termina em mate desiste. */
export function partida(i, fim, eu = "pessoa-teste", ritmo = "600") {
  const c = new Chess(), base = Number(ritmo.split("+")[0]), resta = { w: base, b: base }, cor = i % 2 ? "b" : "w", ele = `rival-${i}`;
  let n = 0; for (const s of JOGOS[i % JOGOS.length].split(" ")) { const m = c.move(s); resta[m.color] -= n < 2 ? 0.1 : 2 + ((n * 7 + i) % 9); const t = resta[m.color]; c.setComment(`[%clk 0:${String(Math.floor(t / 60)).padStart(2, "0")}:${(t % 60).toFixed(1).padStart(4, "0")}]`); n++; }
  const perdeu = c.turn(), mate = c.isCheckmate(), res = (q) => (q === perdeu ? (mate ? "checkmated" : "resigned") : "win"), nome = (q) => (q === cor ? eu : ele), d = new Date(fim * 1000).toISOString();
  const h = { Event: "Live Chess", Site: "Chess.com", Date: d.slice(0, 10).replaceAll("-", "."), Round: "-", White: nome("w"), Black: nome("b"), Result: perdeu === "b" ? "1-0" : "0-1", ECOUrl: "https://www.chess.com/openings/Philidor-Defense-3.d4", WhiteElo: "700", BlackElo: "705", TimeControl: ritmo, Termination: `${nome(perdeu === "w" ? "b" : "w")} won by ${mate ? "checkmate" : "resignation"}`, EndDate: d.slice(0, 10).replaceAll("-", "."), EndTime: d.slice(11, 19), Link: `https://www.chess.com/game/live/teste-${i}-${fim}` };
  for (const [k, v] of Object.entries(h)) c.setHeader(k, v);
  return { url: h.Link, pgn: c.pgn(), end_time: fim, time_class: base < 180 ? "bullet" : base < 600 ? "blitz" : "rapid", rules: "chess", time_control: ritmo, white: { username: h.White, rating: 700, result: res("w") }, black: { username: h.Black, rating: 705, result: res("b") } };
}
