/** Gera public/dados/livro.json a partir das aberturas do Lichess (CC0): posição -> [ECO, nome em português]. */
import { readFileSync, writeFileSync } from "node:fs";
import { Chess } from "chess.js";
import { chavePosicao } from "../src/bots/posicao.ts";

const FIXOS: Record<string, string> = {
  "Sicilian Defense": "Defesa Siciliana", "French Defense": "Defesa Francesa", "Caro-Kann Defense": "Defesa Caro-Kann",
  "Italian Game": "Abertura Italiana", "Ruy Lopez": "Ruy López", "Scotch Game": "Abertura Escocesa", "Vienna Game": "Abertura Vienense",
  "King's Gambit": "Gambito do Rei", "King's Gambit Accepted": "Gambito do Rei Aceito", "King's Gambit Declined": "Gambito do Rei Recusado",
  "Queen's Gambit": "Gambito da Dama", "Queen's Gambit Accepted": "Gambito da Dama Aceito", "Queen's Gambit Declined": "Gambito da Dama Recusado",
  "King's Indian Defense": "Defesa Índia do Rei", "Queen's Indian Defense": "Defesa Índia da Dama", "Nimzo-Indian Defense": "Defesa Nimzoíndia",
  "Bogo-Indian Defense": "Defesa Bogoíndia", "Old Indian Defense": "Defesa Índia Antiga", "Indian Defense": "Defesa Índia",
  "English Opening": "Abertura Inglesa", "Scandinavian Defense": "Defesa Escandinava", "Dutch Defense": "Defesa Holandesa",
  "Four Knights Game": "Abertura dos Quatro Cavalos", "Three Knights Opening": "Abertura dos Três Cavalos", "Bishop's Opening": "Abertura do Bispo",
  "Center Game": "Abertura do Centro", "Center Game Accepted": "Abertura do Centro Aceita", "King's Pawn Game": "Abertura do Peão do Rei",
  "Queen's Pawn Game": "Abertura do Peão da Dama", "King's Knight Opening": "Abertura do Cavalo do Rei", "Russian Game": "Defesa Petrov",
  "Petrov's Defense": "Defesa Petrov", "Polish Opening": "Abertura Polonesa", "Hungarian Opening": "Abertura Húngara",
};
const TERMOS: [RegExp, string][] = [
  [/^(.+) Gambit Accepted$/, "Gambito $1 Aceito"], [/^(.+) Gambit Declined$/, "Gambito $1 Recusado"], [/^(.+) Countergambit$/, "Contragambito $1"],
  [/^(.+) Defense$/, "Defesa $1"], [/^(.+) Opening$/, "Abertura $1"], [/^(.+) Game$/, "Abertura $1"], [/^(.+) Gambit$/, "Gambito $1"],
  [/^(.+) Attack$/, "Ataque $1"], [/^(.+) Variation$/, "Variante $1"], [/^(.+) System$/, "Sistema $1"], [/^(.+) Line$/, "Linha $1"],
];
const MIUDOS: [RegExp, string][] = [
  [/\bOpen\b/g, "Aberta"], [/\bClosed\b/g, "Fechada"], [/\bExchange\b/g, "das Trocas"], [/\bAdvance\b/g, "do Avanço"], [/\bClassical\b/g, "Clássica"],
  [/\bNormal\b/g, "Normal"], [/\bDragon\b/g, "do Dragão"], [/\bTwo Knights\b/g, "dos Dois Cavalos"], [/\bThree Knights\b/g, "dos Três Cavalos"], [/\bFour Knights\b/g, "dos Quatro Cavalos"],
  [/\bFour Pawns\b/g, "dos Quatro Peões"], [/\bThree Pawns\b/g, "dos Três Peões"], [/\bMain\b/g, "Principal"], [/\bModern\b/g, "Moderna"], [/\bEnglish\b/g, "Inglesa"], [/\bSymmetrical\b/g, "Simétrica"],
  [/\bAccelerated\b/g, "Acelerada"], [/\bDelayed\b/g, "Adiada"], [/\bDeclined\b/g, "Recusada"], [/\bAccepted\b/g, "Aceita"], [/\bwith\b/g, "com"], [/\bOld\b/g, "Antiga"], [/\bFianchetto\b/g, "do Fianqueto"],
  [/\bKing's Pawn\b/g, "do Peão do Rei"], [/\bQueen's Pawn\b/g, "do Peão da Dama"], [/\bKing's\b/g, "do Rei"], [/\bQueen's\b/g, "da Dama"], [/\bBishop's\b/g, "do Bispo"], [/\bKnight's\b/g, "do Cavalo"], [/\bPawn\b/g, "Peão"], [/'s\b/g, ""],
];
const LETRAS: Record<string, string> = { N: "C", B: "B", R: "T", Q: "D", K: "R" };
const parte = (s: string) => {
  let t = s.trim();
  if (FIXOS[t]) return FIXOS[t];
  for (const [re, sub] of TERMOS) if (re.test(t)) { t = t.replace(re, sub); break; }
  for (const [re, sub] of MIUDOS) t = t.replace(re, sub);
  return t.replace(/\b([NRQK])(x?[a-h][1-8])/g, (_, p, c) => LETRAS[p] + c);
};
const traduzir = (n: string) => {
  const [fam, resto] = n.split(/: (.*)/s);
  return resto ? `${parte(fam)}: ${resto.split(", ").map(parte).join(", ")}` : parte(fam);
};
const nomes = new Map<string, [string, string]>(), posicoes = new Set<string>();
for (const f of "abcde") for (const l of readFileSync(`data/openings/${f}.tsv`, "utf8").trim().split("\n").slice(1)) {
  const [eco, nome, pgn] = l.split("\t"); const c = new Chess();
  for (const san of pgn.replace(/\d+\.+/g, " ").trim().split(/\s+/)) { c.move(san); posicoes.add(chavePosicao(c.fen())); }
  nomes.set(chavePosicao(c.fen()), [eco, traduzir(nome)]);
}
// Chaves em hash de 53 bits: o arquivo fica com um terço do tamanho.
import { hash53 } from "../src/revisao/hash.ts";
const saida: Record<string, [string, string] | 0> = {};
for (const p of posicoes) saida[hash53(p)] = nomes.get(p) ?? 0;
if (Object.keys(saida).length !== posicoes.size) throw new Error("colisão de hash");
writeFileSync("public/dados/livro.json", JSON.stringify(saida));
console.log(posicoes.size, "posições,", nomes.size, "nomes", [...nomes.values()].filter((_, i) => i % 330 === 0).map((x) => x[1]));
