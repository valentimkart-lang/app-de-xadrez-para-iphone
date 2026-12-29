/** Prefixo de tudo que o app guarda no aparelho. A versão de teste mora no mesmo endereço e não pode mexer nos dados da oficial. */
export const CASA = (import.meta as { env?: Record<string, unknown> }).env?.VITE_TESTE === "1" ? "roque-teste" : "roque";
