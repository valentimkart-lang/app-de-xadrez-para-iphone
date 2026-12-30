/** Bots que já vêm no app, na ordem em que aparecem depois do genérico. O texto fica em <id>.json; o modelo é gerado por scripts/pessoal/atualizar.sh. */
import generico from "./perfis/generico.json" with { type: "json" };
import valentim from "./perfis/valentim.json" with { type: "json" };
import modeloValentim from "./perfis/valentim.modelo.json" with { type: "json" };
import versoesValentim from "./perfis/valentim.versoes.json" with { type: "json" };
import corradini from "./perfis/corradini.json" with { type: "json" };
import modeloCorradini from "./perfis/corradini.modelo.json" with { type: "json" };
import versoesCorradini from "./perfis/corradini.versoes.json" with { type: "json" };
import type { PerfilBot } from "./tipos.ts";

export const GENERICO = generico as unknown as PerfilBot;
const dePessoa = (perfil: { id: string }, modelo: object, versoes: object[]) => ({ ...perfil, ...modelo, tipo: "pessoal", origem: "app", versoes, aprendizado: `bots/${perfil.id}-aprendizado.json` }) as unknown as PerfilBot;
export const BOTS_DO_APP: PerfilBot[] = [dePessoa(valentim, modeloValentim, versoesValentim), dePessoa(corradini, modeloCorradini, versoesCorradini)];
