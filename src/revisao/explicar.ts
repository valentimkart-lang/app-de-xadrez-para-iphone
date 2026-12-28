import { Chess, type Square } from "chess.js";
import { PECA, sanDe, sanPt } from "../nucleo/notacao.ts";
import { pontosEsperados } from "./curva.ts";
import { alvosDoGarfo, materialNaVariante, melhorCaptura } from "./tatica.ts";
import type { AnalisePosicao, Categoria } from "./tipos.ts";

interface Entrada {
  fenAntes: string; fenDepois: string; uci: string; categoria: Categoria;
  antes: AnalisePosicao; depois: AnalisePosicao; rating: number; abertura?: string;
}

const situacao = (ep: number) => ep >= 0.85 ? "ganha" : ep >= 0.62 ? "melhor" : ep > 0.38 ? "equilibrada" : ep > 0.15 ? "pior" : "perdida";
const lista = (t: string[]) => t.map((x) => PECA[x]).map((p) => p.nome).join(" e ");
const material = (v: number) => v >= 8 ? "a dama" : v >= 5 ? "uma torre" : v >= 3 ? "uma peça" : v >= 2 ? "a qualidade ou dois peões" : "um peão";

/** Diz o que o melhor lance fazia, em uma frase curta. */
function meritoDoMelhor(e: Entrada): string | null {
  const m = e.antes.melhor; if (!m) return null;
  const san = sanDe(e.fenAntes, m), c = new Chess(e.fenAntes);
  if (e.antes.mate != null && e.antes.mate > 0) return e.antes.mate === 1 ? `${san} era mate.` : `Havia mate em ${e.antes.mate}, começando por ${san}.`;
  const cap = melhorCaptura(e.fenAntes);
  if (cap && cap.ganho >= 2 && m.slice(2, 4) === cap.casa) return `${san} ganhava ${PECA[cap.peca].artigo} ${PECA[cap.peca].nome} de ${cap.casa}.`;
  const ameaca = c.move({ from: m.slice(0, 2), to: m.slice(2, 4), promotion: m[4] });
  const garfo = alvosDoGarfo(c.fen(), ameaca.to), ganho = materialNaVariante(e.fenAntes, e.antes.pv);
  if (garfo.length >= 2 && ganho >= 2) return `${san} atacava ${lista(garfo.slice(0, 2))} ao mesmo tempo.`;
  if (ganho >= 2) return `${san} ganhava ${material(ganho)} em poucos lances.`;
  return `O melhor era ${san}.`;
}

export function explicar(e: Entrada): { texto: string | null; castigo: string | null } {
  const ep = (cp: number) => pontosEsperados(cp, e.rating);
  const de = situacao(ep(e.antes.cp)), para = situacao(ep(-e.depois.cp));
  const c = new Chess(e.fenDepois);
  if (c.isCheckmate()) return { texto: "Xeque-mate.", castigo: null };
  const jogado = sanDe(e.fenAntes, e.uci);

  switch (e.categoria) {
    case "livro": return { texto: e.abertura ? `Lance de livro. ${e.abertura}.` : "Lance de livro.", castigo: null };
    case "brilhante": {
      const alvo = melhorCaptura(e.fenDepois)!;
      const p = PECA[alvo.peca];
      const segue = e.depois.mate != null && e.depois.mate < 0 ? `leva a mate em ${-e.depois.mate}` : para === "ganha" ? "deixa a posição ganha" : "a compensação existe";
      return { texto: `Entrega ${p.artigo} ${p.nome} de ${alvo.casa}, e ${segue}.`, castigo: null };
    }
    case "otimo":
      return { texto: de === "equilibrada" || de === "pior" ? `Era o único lance que segurava a posição. Os outros pioravam bastante.`
        : `O único lance que mantém a vantagem. ${e.antes.mate ? `Leva a mate em ${e.antes.mate}.` : materialNaVariante(e.fenAntes, e.antes.pv) >= 2 ? `Ganha ${material(materialNaVariante(e.fenAntes, e.antes.pv))}.` : "O segundo melhor era bem inferior."}`, castigo: null };
    case "melhor": case "excelente": case "bom": return { texto: null, castigo: null };
  }

  // Imprecisão, erro, chance perdida e capivarada: o que deu errado e o que era melhor.
  const partes: string[] = [];
  const castigo = e.depois.melhor, cap = melhorCaptura(e.fenDepois);
  const merito = meritoDoMelhor(e);
  if (e.depois.mate != null && e.depois.mate > 0) partes.push(`${jogado} permite mate em ${e.depois.mate}${castigo ? `, começando por ${sanDe(e.fenDepois, castigo)}` : ""}.`);
  else if (e.categoria === "chance") partes.push("O adversário tinha errado, e a chance passou.");
  else if (cap && cap.ganho >= 2 && castigo?.slice(2, 4) === cap.casa) {
    const p = PECA[cap.peca], dono = c.get(cap.casa as Square);
    partes.push(e.uci.slice(2, 4) === cap.casa ? `${p.artigo.toUpperCase()} ${p.nome} pode ser capturad${p.artigo} em ${cap.casa}.`
      : dono ? `Deixa ${p.artigo} ${p.nome} de ${cap.casa} à disposição do adversário.` : "Perde material.");
  } else {
    const perde = materialNaVariante(e.fenDepois, e.depois.pv);
    if (perde >= 2 && castigo) partes.push(`Depois de ${sanDe(e.fenDepois, castigo)}, você perde ${material(perde)}.`);
    else if (de !== para) partes.push(`A posição era ${de} e ficou ${para}.`);
    else partes.push(e.categoria === "imprecisao" ? "Dava para fazer um pouco melhor." : "O lance entrega parte da vantagem.");
  }
  if (merito) partes.push(merito);
  return { texto: partes.join(" "), castigo: castigo && e.categoria !== "imprecisao" ? castigo : null };
}

export const nomeLance = (san: string) => sanPt(san);
