import { CASA } from "./casa.ts";
/** IndexedDB com o mínimo necessário: uma tabela por tipo de registro, chave `id`. */
export type Tabela = "partidas" | "revisoes" | "perfis" | "bots";
const TABELAS: Tabela[] = ["partidas", "revisoes", "perfis", "bots"];
let aberto: Promise<IDBDatabase> | null = null;

function abrir(): Promise<IDBDatabase> {
  return (aberto ??= new Promise<IDBDatabase>((ok, nao) => {
    const r = indexedDB.open(CASA, 1);
    r.onupgradeneeded = () => TABELAS.forEach((t) => r.result.createObjectStore(t, { keyPath: "id" }));
    r.onsuccess = () => {
      // O iOS às vezes derruba a conexão com o app em segundo plano: reabre na próxima operação.
      r.result.onclose = () => { aberto = null; };
      r.result.onversionchange = () => { r.result.close(); aberto = null; };
      ok(r.result);
    };
    r.onerror = () => { aberto = null; nao(r.error); };
  }));
}

async function com<T>(t: Tabela, modo: IDBTransactionMode, f: (s: IDBObjectStore) => IDBRequest<T>, tentar = true): Promise<T> {
  try {
    const db = await abrir();
    return await new Promise<T>((ok, nao) => {
      const tx = db.transaction(t, modo), r = f(tx.objectStore(t));
      tx.oncomplete = () => ok(r.result);
      tx.onerror = tx.onabort = () => nao(tx.error ?? r.error);
    });
  } catch (e) {
    if (tentar) { aberto = null; return com(t, modo, f, false); }
    throw e;
  }
}
export const guardar = (t: Tabela, v: { id: string }) => com(t, "readwrite", (s) => s.put(v)).then(() => {});
export const ler = <T,>(t: Tabela, id: string) => com<T | undefined>(t, "readonly", (s) => s.get(id));
export const listar = <T,>(t: Tabela) => com<T[]>(t, "readonly", (s) => s.getAll());
export const apagar = (t: Tabela, id: string) => com(t, "readwrite", (s) => s.delete(id)).then(() => {});

export async function exportarTudo(): Promise<string> {
  const d = Object.fromEntries(await Promise.all(TABELAS.map(async (t) => [t, await listar(t)])));
  return JSON.stringify({ app: "roque", versao: 1, em: new Date().toISOString(), ...d });
}
export async function importarTudo(texto: string): Promise<number> {
  let d; try { d = JSON.parse(texto); } catch { throw new Error("Este arquivo não é uma cópia do Roque."); }
  if (d?.app !== "roque") throw new Error("Este arquivo não é uma cópia do Roque.");
  let n = 0;
  for (const t of TABELAS) for (const v of Array.isArray(d[t]) ? d[t] : []) if (typeof v?.id === "string") { await guardar(t, v); n++; }
  return n;
}
