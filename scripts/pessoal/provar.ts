/**
 * Compara a versão do app com a candidata nas partidas reservadas e diz o que troca. Uso: node provar.ts <id> [aplicar]
 * SO=arquivo.json limita a prova às partidas da lista. `aplicar` publica a escolha, guarda a versão anterior e o aprendizado.
 */
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { distanciaTipos, escolher, type Jogador, medir, type Medida } from "../../src/bots/pessoal/aprender.ts";
import { TIPOS } from "../../src/bots/pessoal/erros.ts";
import type { VersaoBot } from "../../src/bots/tipos.ts";
import { casaDe, dados, gravar, lerJson, partidas, reserva } from "./comum.ts";

const id = process.argv[2], raiz = (c: string) => new URL(`../../${c}`, import.meta.url), ler = (c: string) => JSON.parse(readFileSync(raiz(c), "utf8")), casa = casaDe(id), MODELO = `${casa.perfil}/${id}.modelo.json`, VERSOES = `${casa.perfil}/${id}.versoes.json`;
const nova = lerJson<Jogador>(id, "candidato.json"), fora = process.env.SO ? new Set(lerJson<string[]>(id, process.env.SO)) : reserva(id), prova = dados(id).filter((d) => fora.has(d.jogo));
const pc = (x: number) => (100 * x).toFixed(1) + "%", mostrar = (nome: string, m: Medida) => console.log(`${nome.padEnd(8)} iguais ${pc(m.igual)} | log ${m.ll.toFixed(4)} | perda pessoa ${m.perda[0].toFixed(4)} bot ${m.perda[1].toFixed(4)} | graves pessoa ${pc(m.graves[0])} bot ${pc(m.graves[1])} | tipos, distância ${distanciaTipos(m).toFixed(2)} | segundos pessoa ${m.tempo[0].toFixed(1)} bot ${m.tempo[1].toFixed(1)}, erro ${m.erroTempo.toFixed(3)}`);
const publicar = (j: Jogador) => { writeFileSync(raiz(MODELO), JSON.stringify({ repertorio: j.repertorio, modelo: { ...j.modelo, memoria: undefined } })); writeFileSync(raiz(`${casa.publico}/bots/${id}-aprendizado.json`), JSON.stringify({ visto: partidas(id).at(-1)!.end_time, ...nova })); };
console.log(`${new Set(prova.map((d) => d.jogo)).size} partidas de prova, ${prova.length} lances`);
if (!existsSync(raiz(MODELO))) { if (process.argv[3] === "aplicar") { const f = nova.modelo.feitoCom!; publicar(nova); writeFileSync(raiz(VERSOES), JSON.stringify([{ id: f.ate, nome: `Versão de ${f.ate.slice(8, 10)}/${f.ate.slice(5, 7)}`, nota: `Aprendeu com ${f.partidas} partidas` }], null, 2) + "\n"); console.log("primeira versão gravada; o teste final é o comparar.ts"); } process.exit(0); }

const atual = ler(MODELO) as Jogador, e = escolher(atual, nova, prova);
mostrar("atual", e.antes); mostrar("nova", medir(nova, prova)); if (e.muda === "ritmo") mostrar("escolhida", e.depois);
for (const k of Object.keys(TIPOS) as (keyof typeof TIPOS)[]) console.log(`  ${TIPOS[k].padEnd(38)} a cada 100 lances: pessoa ${e.depois.tipos[k][0].toFixed(1)} atual ${e.antes.tipos[k][1].toFixed(1)} escolhida ${e.depois.tipos[k][1].toFixed(1)}`);
console.log({ tudo: "TROCA TUDO", ritmo: "TROCA SÓ O RITMO (tempo e desistência)", nada: "MANTÉM A ATUAL" }[e.muda], "-", e.motivo);
if (process.argv[3] !== "aplicar" || e.muda === "nada") process.exit(0);

const dia = (iso: string) => iso.slice(8, 10) + "/" + iso.slice(5, 7), hoje = new Date(Date.now() - 3 * 3_600_000).toISOString().slice(0, 10), versoes: VersaoBot[] = existsSync(raiz(VERSOES)) ? ler(VERSOES) : [{ id: atual.modelo.feitoCom!.ate, nome: `Versão de ${dia(atual.modelo.feitoCom!.ate)}`, nota: `Aprendeu com ${atual.modelo.feitoCom!.partidas} partidas` }];
versoes[0].arquivo = `bots/${id}-${versoes[0].id}.json`; writeFileSync(raiz(`${casa.publico}/${versoes[0].arquivo}`), JSON.stringify(atual));
const n = nova.modelo.feitoCom!.partidas, vez = versoes.filter((v) => v.id.startsWith(hoje)).length;
versoes.unshift({ id: hoje + (vez ? `-${vez + 1}` : ""), nome: `Versão de ${dia(hoje)}${vez ? ` (${vez + 1}ª)` : ""}`, nota: e.muda === "tudo" ? `Aprendeu com ${n} partidas` : `Lances de ${atual.modelo.feitoCom!.partidas} partidas; tempo e desistências de ${n}` });
publicar(e.jogador); writeFileSync(raiz(VERSOES), JSON.stringify(versoes, null, 2) + "\n"); gravar(id, "aplicado.json", { hoje, muda: e.muda, antes: e.antes, depois: e.depois });
console.log("aplicado:", versoes.map((v) => v.nome).join(", "));
