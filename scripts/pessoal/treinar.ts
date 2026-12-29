/** Treina com tudo que não está reservado para a prova e grava a versão candidata no cache. Uso: node treinar.ts <id> */
import { treinar } from "../../src/bots/pessoal/aprender.ts";
import { dados, desistencias, gravar, receitaDe, reserva } from "./comum.ts";

const id = process.argv[2], fora = reserva(id), ds = dados(id).filter((d) => !fora.has(d.jogo)), t0 = Date.now();
const j = treinar(ds, desistencias(id).filter((x) => !fora.has(x.jogo)), receitaDe(id));
gravar(id, "candidato.json", j);
const m = j.modelo; console.log(`${ds.length} lances de ${m.feitoCom!.partidas} partidas em ${((Date.now() - t0) / 1000).toFixed(0)} s; ${Object.keys(j.repertorio).length} posições no repertório; ${(JSON.stringify(j).length / 1024).toFixed(0)} KB`);
console.log("inclinação", m.inclina, "desiste", m.desiste, "tempo", Object.keys(m.tempo.quantis).length, "grupos");
console.log(Object.entries(m.pesos).sort((a, b) => Math.abs(b[1]) - Math.abs(a[1])).slice(0, 25).map(([k, v]) => `${k} ${v}`).join(" | "));
