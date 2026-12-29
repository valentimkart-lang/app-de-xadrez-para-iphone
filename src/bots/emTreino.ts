/**
 * Bots ainda não aprovados. No app oficial a lista é sempre vazia: eles ficam em .em-treino/, fora do git, e só o
 * build da versão de teste (scripts/publicar-teste.sh) troca este arquivo por um que os inclui.
 */
import type { PerfilBot } from "./tipos.ts";
export const EM_TREINO: PerfilBot[] = [];
