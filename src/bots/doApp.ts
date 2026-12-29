/** Bots que já vêm no app, na ordem em que aparecem depois do genérico. O texto fica em <id>.json; o modelo é gerado por scripts/pessoal/atualizar.sh. */
import generico from "./perfis/generico.json" with { type: "json" };
import valentim from "./perfis/valentim.json" with { type: "json" };
import modeloValentim from "./perfis/valentim.modelo.json" with { type: "json" };
import versoesValentim from "./perfis/valentim.versoes.json" with { type: "json" };
import type { PerfilBot } from "./tipos.ts";

export const GENERICO = generico as unknown as PerfilBot;
export const BOTS_DO_APP: PerfilBot[] = [{ ...valentim, ...modeloValentim, tipo: "pessoal", origem: "app", versoes: versoesValentim, aprendizado: "bots/valentim-aprendizado.json" } as unknown as PerfilBot];
