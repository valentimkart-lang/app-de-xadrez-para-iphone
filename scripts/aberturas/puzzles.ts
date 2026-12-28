/**
 * Confere os puzzles separados por puzzles.py e grava public/aberturas/<id>.puzzles.txt.
 * Sai quem repete a aba Puzzles, quem tem lance ilegal e quem tem um segundo lance quase tão bom (resposta ambígua).
 * Uso: node scripts/aberturas/puzzles.ts <id ...>
 */
import { readFileSync, writeFileSync } from "node:fs";
import { Chess } from "chess.js";
import { stockfishNode } from "../motores-node.ts";
import { deUci } from "../../src/nucleo/partida.ts";
import { pontosEsperados } from "../../src/revisao/curva.ts";

const RAIZ = new URL("../../", import.meta.url), sf = stockfishNode();
const jaUsados = new Set(readFileSync(new URL("public/dados/puzzles.txt", RAIZ), "utf8").split("\n").map((l) => l.split("|")[0]));
for (const id of process.argv.slice(2)) {
  const fora: Record<string, number> = { repetido: 0, ilegal: 0, ambiguo: 0, fraco: 0 }, ok: string[] = [], linhas = readFileSync(new URL(`.aberturas-cache/${id}.puzzles.tsv`, RAIZ), "utf8").split("\n").filter(Boolean);
  for (const l of linhas) {
    const [pid, fen, lances, rating, temas] = l.split("\t"); if (jaUsados.has(pid)) { fora.repetido++; continue; }
    const c = new Chess(fen), us = lances.split(" "); let motivo = "";
    for (let i = 0; i < us.length && !motivo; i++) {
      if (i % 2) {
        const a = await sf.analisar({ fen: c.fen(), nos: 150_000, multipv: 2 }), [x, y] = a.linhas;
        if (x.pv[0] !== us[i]) { const d = new Chess(c.fen()); d.move(deUci(us[i])); if (!d.isCheckmate() && !(y?.pv[0] === us[i] && x.cp - y.cp < 60)) motivo = "fraco"; }
        else if (y && pontosEsperados(x.cp, 1500) - pontosEsperados(y.cp, 1500) < 0.06 && !(x.mate === 1)) motivo = "ambiguo";
      }
      try { c.move(deUci(us[i])); } catch { motivo = "ilegal"; }
    }
    if (motivo) fora[motivo]++; else ok.push([pid, fen, lances, rating, temas].join("|"));
  }
  writeFileSync(new URL(`public/aberturas/${id}.puzzles.txt`, RAIZ), ok.join("\n") + "\n");
  console.log(`${id}: ${ok.length} de ${linhas.length} aprovados; fora: ${JSON.stringify(fora)}; ratings ${ok[0]?.split("|")[3]} a ${ok.at(-1)?.split("|")[3]}`);
}
sf.encerrar(); process.exit(0);
