/**
 * Lê conteudo/aberturas/*.txt, confere tudo e gera public/aberturas/*.json.
 * Uso: node scripts/aberturas/montar.ts [id ...] [--relatorio]   (sem id: todas as que estão em ordem.txt)
 * Erros impedem a gravação; avisos pedem leitura humana. Formato explicado em docs/como-adicionar-aberturas.md.
 */
import { existsSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { Chess, type Square } from "chess.js";
import type { Abertura, Indice, LanceAula, Linha } from "../../src/aberturas/tipos.ts";
import { ehBom } from "../../src/aberturas/erro.ts";
import { sanPt } from "../../src/nucleo/notacao.ts";
import { fechar, opcoes, san as emSan, valor } from "./avaliar.ts";

const RAIZ = new URL("../../", import.meta.url), FONTE = new URL("conteudo/aberturas/", RAIZ), SAIDA = new URL("public/aberturas/", RAIZ), CACHE = new URL(".aberturas-cache/", RAIZ);
const args = process.argv.slice(2), relatorio = args.includes("--relatorio"), pedidos = args.filter((a) => !a.startsWith("--"));
const LETRA: Record<string, string> = { C: "N", B: "B", T: "R", D: "Q", R: "K" };
const paraIngles = (s: string) => s.replace(/^[CBTDR]/, (l) => LETRA[l]).replace(/=([CBTD])/, (_, l) => `=${LETRA[l]}`);
const NOME: Record<string, string> = { peão: "p", peões: "p", cavalo: "n", bispo: "b", torre: "r", dama: "q", rei: "k" };

// Frequência real de cada desvio, entre jogadores de até 1500 no Lichess (perto de 1200 no chess.com).
let partidas: string[] | null = null;
function frequencia(antes: string[], lance: string): Linha["freq"] {
  if (!partidas) { partidas = []; if (existsSync(CACHE)) for (const f of readdirSync(CACHE).filter((x) => /^20.*\.tsv$/.test(x))) for (const l of readFileSync(new URL(f, CACHE), "utf8").split("\n")) { const p = l.split("\t"); if (p.length === 8 && Math.max(+p[1], +p[2]) <= 1500) partidas.push(p[7] + " "); } }
  const pre = antes.length ? antes.join(" ") + " " : ""; let n = 0, k = 0;
  for (const p of partidas) if (p.startsWith(pre) && p.length > pre.length + 1) { n++; if (p.startsWith(`${pre}${lance} `)) k++; }
  return n >= 100 ? { pct: Math.round(100 * k / n), n } : undefined;
}

async function montar(id: string): Promise<{ a: Abertura; frase: string } | null> {
  const erros: string[] = [], avisos: string[] = [], antiga: Abertura | null = existsSync(new URL(`${id}.json`, SAIDA)) ? JSON.parse(readFileSync(new URL(`${id}.json`, SAIDA), "utf8")) : null;
  const blocos = readFileSync(new URL(`${id}.txt`, FONTE), "utf8").replace(/^#.*\n/gm, "").split(/^== */m), campos = (t: string) => Object.fromEntries([...t.matchAll(/^([a-zç]+): *(.+)$/gm)].map((m) => [m[1], m[2].trim()]));
  const cab = campos(blocos[0]), res = campos(blocos.find((b) => b.startsWith("Resumo"))!), lado = cab.lado === "pretas" ? "b" as const : "w" as const, linhas: Linha[] = [];
  for (const k of ["ideia", "brancas", "pretas", "combina"]) if (!res[k]) erros.push(`falta "${k}" no resumo`);
  const vistos = new Map<string, string>(), textos = new Map<string, string>(), ingles = new Map<string, string[]>();
  for (const b of blocos.slice(1).filter((x) => !x.startsWith("Resumo"))) {
    const [titulo, ...resto] = b.split("\n"), c = campos(resto.join("\n")), principal = titulo.startsWith("Principal"), nome = titulo.replace(/^(Principal|Variação): */, "").trim();
    const l: Linha = { id: c.id ?? (principal ? "principal" : ""), nome, tipo: principal ? "principal" : c.tipo === "erro" ? "erro" : "resposta", desvio: 0, lances: [] }, onde = `[${l.id || nome}]`;
    if (!l.id || linhas.some((x) => x.id === l.id)) erros.push(`${onde} id ausente ou repetido`);
    if (!principal) { l.muda = c.muda; l.de = c.de ?? "principal"; if (!c.muda) erros.push(`${onde} falta "muda"`); else if (c.muda.length > 185) erros.push(`${onde} "muda" tem ${c.muda.length} letras (máximo 185)`); if (!["erro", "resposta"].includes(c.tipo)) erros.push(`${onde} tipo deve ser erro ou resposta`); }
    const base = principal ? null : linhas.find((x) => x.id === l.de); if (!principal && !base) { erros.push(`${onde} linha de origem "${l.de}" não existe`); continue; }
    const ch = new Chess(), sans: string[] = [];
    for (const m of resto.join("\n").matchAll(/^(\d+)(\.{1,3}) *(\S+) *\| *([^|\n]+?) *(?:\| *(.*))?$/gm)) {
      const indice = (Number(m[1]) - 1) * 2 + (m[2] === "." ? 0 : 1);
      if (!l.lances.length && base) { l.desvio = indice; for (const x of base.lances.slice(0, indice)) { sans.push(ch.move({ from: x.u.slice(0, 2), to: x.u.slice(2, 4), promotion: x.u[4] }).san); l.lances.push({ ...x }); } }
      if (indice !== l.lances.length) { erros.push(`${onde} lance ${m[1]}${m[2]}${m[3]} fora de ordem`); break; }
      const antes = ch.fen(); let j; try { j = ch.move(paraIngles(m[3])); } catch { erros.push(`${onde} ${m[1]}${m[2]}${m[3]} é ilegal`); break; }
      if (sanPt(j.san) !== m[3]) avisos.push(`${onde} ${m[3]} deveria estar escrito ${sanPt(j.san)}`);
      sans.push(j.san); const x: LanceAula = { u: j.lan, s: j.san, c: m[4] }, ref = `${onde} ${m[1]}${m[2]}${m[3]}`, depois = ch.fen(), A = new Chess(antes);
      if (indice === l.desvio && base && base.lances[indice]?.u === x.u) erros.push(`${ref} é igual ao da linha de origem`);
      // Texto: até duas frases, sem repetição, e peças citadas têm de estar onde o texto diz.
      const frases = x.c.replace(/\d+\.+|\.{3}/g, "").split(/[.!?](?:\s|$)/).filter((s) => s.trim()).length;
      if (frases > 2) erros.push(`${ref} tem ${frases} frases`); if (x.c.length > 185) erros.push(`${ref} tem ${x.c.length} letras (máximo 185)`);
      if (textos.has(x.c)) erros.push(`${ref} repete o comentário de ${textos.get(x.c)}`); textos.set(x.c, ref);
      for (const q of x.c.matchAll(/(peão|cavalo|bispo|torre|dama|rei) (?:de|em|branc[oa] de|pret[oa] de|branc[oa] em|pret[oa] em) ([a-h][1-8])/gi)) {
        const t = NOME[q[1].toLowerCase()], a = A.get(q[2] as Square)?.type, d = ch.get(q[2] as Square)?.type; if (a !== t && d !== t) erros.push(`${ref} fala em "${q[0]}", mas ali não há essa peça`);
      }
      for (const q of x.c.matchAll(/(?<![\w])([CBTDR]?[a-h]?x?[a-h][1-8][+#]?|O-O(?:-O)?)(?![\w])/g)) if (/^[CBTDR]|x|O-O/.test(q[1])) {
        const pode = (f: string) => { try { new Chess(f).move(paraIngles(q[1].replace(/[+#]/, ""))); return true; } catch { return false; } }, troca = depois.replace(/ ([wb]) /, (_, t) => ` ${t === "w" ? "b" : "w"} `).replace(/ \S+ (\d+ \d+)$/, " - $1");
        if (!pode(depois) && !pode(troca) && !pode(antes)) avisos.push(`${ref} cita ${q[1]}, que não é possível agora`);
      }
      if (/xeque/i.test(x.c) && !/mate/.test(x.c) && !j.san.includes("+") && !A.inCheck()) avisos.push(`${ref} fala em xeque sem xeque no tabuleiro`);
      for (const p of (m[5] ?? "").trim().split(/\s+/).filter(Boolean)) {
        const s = p.match(/^([a-h][1-8])-([a-h][1-8])$/); if (!s) { if (/^[a-h][1-8]$/.test(p)) (x.casas ??= []).push(p); else erros.push(`${ref} marcação "${p}" inválida`); continue; }
        const pe = ch.get(s[1] as Square); (x.setas ??= []).push([s[1], s[2]]); if (!pe) { erros.push(`${ref} seta sai de ${s[1]}, que está vazia`); continue; }
        const dx = Math.abs(s[1].charCodeAt(0) - s[2].charCodeAt(0)), dy = Number(s[2][1]) - Number(s[1][1]), ady = Math.abs(dy), frente = (pe.color === "w" ? 1 : -1) * dy;
        const roque = pe.type === "k" && dx === 2 && !dy, ok = { p: (dx === 1 && frente === 1) || (dx === 0 && (frente === 1 || (frente === 2 && "27".includes(s[1][1])))), n: dx * ady === 2, b: dx === ady, r: !dx || !dy, q: dx === ady || !dx || !dy, k: Math.max(dx, ady) === 1 || roque }[pe.type];
        if (!ok) erros.push(`${ref} seta ${p}: a peça de ${s[1]} não anda assim`);
        else if ("brq".includes(pe.type)) { const px = Math.sign(s[2].charCodeAt(0) - s[1].charCodeAt(0)), py = Math.sign(dy); for (let i = 1; i < Math.max(dx, ady); i++) { const q = String.fromCharCode(s[1].charCodeAt(0) + px * i) + (Number(s[1][1]) + py * i); if (ch.get(q as Square)) { avisos.push(`${ref} seta ${p} passa por ${q}, que está ocupada`); break; } } }
      }
      // Stockfish
      const op = await opcoes(antes), v = await valor(antes, x.u), perda = op[0].cp - v, meu = antes.split(" ")[1] === lado;
      if (meu) {
        const k = antes.split(" ").slice(0, 4).join(" "), outro = vistos.get(k); if (outro && outro !== x.u) erros.push(`${ref} mesma posição pede lances diferentes (${outro} e ${x.u})`); vistos.set(k, x.u);
        const bons = op.filter((o) => o.u !== x.u && ehBom(op[0].cp, o.cp)).map((o) => o.u); if (bons.length) x.bons = bons;
        if (!ehBom(op[0].cp, v)) (perda > 90 ? erros : avisos).push(`${ref} perde ${perda}: melhor ${emSan(antes, op[0].pv, 4)}`);
      }
      if (relatorio) { const sv = antes.split(" ")[1] === "w" ? 1 : -1; console.log(`${indice === l.desvio ? `\n${"-".repeat(8)} ${l.nome} (${l.tipo}) ${l.muda ?? ""}\n` : ""}${m[1]}${m[2]}${m[3]} [${(v * sv / 100).toFixed(1)}${perda >= 30 ? `; perde ${perda}, melhor ${emSan(antes, op[0].pv, 3)}` : ""}] ${x.c}  {${m[5] ?? ""}}`); }
      l.lances.push(x);
    }
    if (l.lances.length <= l.desvio) { erros.push(`${onde} sem lances`); continue; }
    const fim = ch.isGameOver() ? null : await opcoes(ch.fen()), nota = fim ? (ch.turn() === lado ? fim[0].cp : -fim[0].cp) : 100_000;
    if (relatorio) console.log(`   fim: ${(nota / 100).toFixed(1)} para quem estuda${fim ? `; segue ${emSan(ch.fen(), fim[0].pv, 6)}` : ""}`);
    if (nota < -60) avisos.push(`${onde} termina em ${(nota / 100).toFixed(1)} para o lado estudado`);
    if (l.tipo === "erro") { if (nota < 60) avisos.push(`${onde} é "erro", mas termina só em ${(nota / 100).toFixed(1)}`); }
    // Com deslize no roteiro, o último lance da linha deve ser de quem estuda.
    if ((l.lances.length % 2 === 1) !== (lado === "w")) avisos.push(`${onde} termina com lance do adversário`);
    if (!principal) l.freq = frequencia(sans.slice(0, l.desvio), sans[l.desvio]) ?? antiga?.linhas.find((x) => x.id === l.id)?.freq;
    ingles.set(l.id, sans); linhas.push(l);
  }
  const nv = linhas.length - 1; if (nv < 3 || nv > 5) erros.push(`tem ${nv} variações; o combinado é de 3 a 5`);
  const c = new Chess(); for (const t of cab.lances.replace(/\d+\.+/g, " ").trim().split(/\s+/)) try { c.move(paraIngles(t)); } catch { erros.push(`lances do cartão: ${t} é ilegal`); }
  console.log(`\n### ${cab.nome}: ${linhas.length} linhas, ${linhas.reduce((s, l) => s + l.lances.length - l.desvio, 0)} comentários, ${erros.length} erros, ${avisos.length} avisos`);
  for (const l of linhas) if (l.freq) console.log(`  ${l.id}: ${l.freq.pct}% de ${l.freq.n}`);
  erros.forEach((e) => console.log("  ERRO  ", e)); avisos.forEach((e) => console.log("  aviso ", e));
  if (erros.length) return null;
  const a: Abertura = { id, nome: cab.nome, lado, lances: cab.lances, fen: c.fen(), resumo: { ideia: res.ideia, brancas: res.brancas, pretas: res.pretas, combina: res.combina }, linhas };
  writeFileSync(new URL(`${id}.json`, SAIDA), JSON.stringify(a)); return { a, frase: cab.frase ?? "" };
}

const ordem: Record<"w" | "b", string[]> = { w: [], b: [] }; let k: "w" | "b" = "w";
for (const l of readFileSync(new URL("ordem.txt", FONTE), "utf8").split("\n").map((x) => x.replace(/#.*/, "").trim()).filter(Boolean)) if (l === "brancas:") k = "w"; else if (l === "pretas:") k = "b"; else ordem[k].push(l);
let ruim = false; for (const id of pedidos.length ? pedidos : [...ordem.w, ...ordem.b]) if (!(await montar(id))) ruim = true;
const indice: Indice = { w: [], b: [] };
for (const c of ["w", "b"] as const) for (const id of ordem[c]) {
  const f = new URL(`${id}.json`, SAIDA), z = new URL(`${id}.puzzles.txt`, SAIDA); if (!existsSync(f)) { console.log(`(${id} ainda não montada, fica fora da trilha)`); continue; }
  const a: Abertura = JSON.parse(readFileSync(f, "utf8")), frase = readFileSync(new URL(`${id}.txt`, FONTE), "utf8").match(/^frase: *(.+)$/m)?.[1] ?? "";
  if (a.lado !== c) { console.log(`ERRO ${id} está na trilha errada`); ruim = true; }
  const n = existsSync(z) ? readFileSync(z, "utf8").split("\n").filter(Boolean).length : 0; if (n < 40) console.log(`aviso ${id}: ${n} puzzles`);
  indice[c].push({ id, nome: a.nome, lances: a.lances, fen: a.fen, frase, linhas: a.linhas.map((l) => l.id), puzzles: n });
}
writeFileSync(new URL("indice.json", SAIDA), JSON.stringify(indice)); fechar(); process.exit(ruim ? 1 : 0);
