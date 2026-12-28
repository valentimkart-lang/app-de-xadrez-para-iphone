/** Por que um lance não serve, sem entregar a resposta. */
import { Chess, type Square } from "chess.js";
import type { MotorUci } from "../motores/uci.ts";
import { deUci } from "../nucleo/partida.ts";
import { PECA, sanDe } from "../nucleo/notacao.ts";
import { pontosEsperados } from "../revisao/curva.ts";
import { materialNaVariante, melhorCaptura } from "../revisao/tatica.ts";

const NOS = 60_000;
const quanto = (v: number) => v >= 8 ? "a dama" : v >= 5 ? "uma torre" : v >= 3 ? "uma peça" : v >= 2 ? "material" : "um peão";
/** Mesmo critério da montagem: até 40 centipeões, ou quase nada em pontos esperados. */
export const ehBom = (melhor: number, meu: number) => melhor - meu <= 40 || pontosEsperados(melhor, 1500) - pontosEsperados(meu, 1500) <= 0.02;

function pista(fen: string, certo: string): string {
  const c = new Chess(fen), m = c.move(deUci(certo));
  if (c.isCheckmate()) return "Existe um xeque-mate aqui.";
  return m.san.includes("+") ? "Procure um xeque." : m.captured ? "Procure uma captura." : "Procure um lance que crie uma ameaça.";
}

export async function julgar(motor: MotorUci, fen: string, uci: string, certo: string, tatico: boolean, sinal?: AbortSignal): Promise<{ bom: boolean; texto: string }> {
  const c = new Chess(fen); c.move(deUci(uci)); const depois = c.fen(), eu = sanDe(fen, uci), dica = tatico ? ` ${pista(fen, certo)}` : "";
  if (c.isStalemate()) return { bom: false, texto: `${eu} afoga o rei adversário: sem lance legal, a partida empata.${dica}` };
  if (c.isDraw()) return { bom: false, texto: `${eu} deixa a partida empatada.${dica}` };
  const antes = (await motor.analisar({ fen, nos: NOS, sinal })).linhas[0], d = (await motor.analisar({ fen: depois, nos: NOS, sinal })).linhas[0], meu = -d.cp;
  if (ehBom(antes.cp, meu)) return { bom: true, texto: "" };
  const r = d.pv[0], san = sanDe(depois, r);
  if (d.mate != null && d.mate > 0) return { bom: false, texto: d.mate === 1 ? `${eu} permite ${san}, que é xeque-mate.` : `${eu} permite um mate em ${d.mate}, começando por ${san}.` };
  const cap = melhorCaptura(depois), perde = materialNaVariante(depois, d.pv), alvo = r.slice(2, 4);
  if (cap && cap.ganho >= 1 && cap.casa === alvo && perde >= 1) {
    const p = PECA[c.get(alvo as Square)!.type];
    return { bom: false, texto: uci.slice(2, 4) === alvo ? `Em ${alvo}, ${p.artigo} ${p.nome} pode ser capturad${p.artigo} com ${san}.${dica}` : `${eu} deixa ${p.artigo} ${p.nome} de ${alvo} sem defesa suficiente: vem ${san}.${dica}` };
  }
  if (perde >= 1) return { bom: false, texto: `Depois de ${san}, você perde ${quanto(perde)}.${dica}` };
  if (tatico) return { bom: false, texto: `${eu} não perde nada na hora, mas deixa a chance passar.${dica}` };
  return { bom: false, texto: meu < -60 ? `Depois de ${san}, o adversário fica melhor.` : `${eu} não perde material, mas solta parte da vantagem. O adversário responde ${san} e se acomoda.` };
}
