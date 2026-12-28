import { useRef, useState } from "preact/hooks";
import { apagar, exportarTudo, importarTudo } from "../../dados/banco.ts";
import { ehIphone, instalado } from "../../dados/instalador.ts";
import { novoPerfil, type PerfilJogador } from "../../puzzles/puzzles.ts";
import { tocar } from "../../som/som.ts";
import { Chave, compartilharArquivo, Folha, Topo } from "../comum.tsx";
import { avisar, carregarPerfis, config, configurar, ir, perfilAtual, perfis, salvarPerfil } from "../estado.ts";
import { Icone } from "../icones.tsx";
import { urlPeca } from "../pecas.ts";
import { EstadoOffline, PassosInstalar } from "./Inicio.tsx";

const REPO = import.meta.env.VITE_REPO as string | undefined;

function EditarPerfil({ p, aoFechar }: { p: PerfilJogador | null; aoFechar(): void }) {
  const [nome, setNome] = useState(p?.nome ?? ""), [rating, setRating] = useState(p?.rating ? String(p.rating) : ""), [certeza, setCerteza] = useState(false);
  const salvar = async () => {
    const r = Math.round(Number(rating)), base = p ?? novoPerfil(nome.trim());
    const novo = { ...base, nome: nome.trim(), rating: rating && r >= 100 && r <= 3200 ? r : undefined };
    try { await salvarPerfil(novo); configurar({ perfil: novo.id }); perfilAtual.value = novo; aoFechar(); } catch { avisar("Não foi possível salvar o perfil"); }
  };
  return <Folha titulo={p ? "Editar perfil" : "Novo perfil"} aoFechar={aoFechar}>
    <label class="campo"><Icone n="pessoa" /><input value={nome} maxLength={20} placeholder="Nome" autocomplete="off" onInput={(e) => setNome(e.currentTarget.value)} /></label>
    <label class="campo"><Icone n="lupa" /><input value={rating} inputMode="numeric" maxLength={4} placeholder="Rating (opcional)" onInput={(e) => setRating(e.currentTarget.value.replace(/\D/g, ""))} /></label>
    <p class="miudo">O rating ajusta a revisão das suas partidas. A pontuação dos puzzles é separada e começa em 400.</p>
    <button class="botao" disabled={!nome.trim()} onClick={salvar}>Salvar</button>
    {p && perfis.value.length > 1 && <button class="botao perigo-vazado" onClick={async () => { if (!certeza) return setCerteza(true); await apagar("perfis", p.id); configurar({ perfil: null }); await carregarPerfis(); aoFechar(); }}>{certeza ? "Apagar mesmo, com a pontuação" : "Apagar perfil"}</button>}
    <button class="botao vazado" onClick={aoFechar}>Cancelar</button></Folha>;
}

export function Ajustes() {
  const c = config.value, [edita, setEdita] = useState<PerfilJogador | null | "novo">(null), [guia, setGuia] = useState(false), [avisos, setAvisos] = useState<string | null>(null), arquivo = useRef<HTMLInputElement>(null);
  const restaurar = async (f?: File) => {
    if (!f) return;
    try { const n = await importarTudo(await f.text()); await carregarPerfis(); avisar(`${n} ${n === 1 ? "item restaurado" : "itens restaurados"}`); } catch (e) { avisar((e as Error).message); }
    arquivo.current!.value = "";
  };
  return <main class="tela"><Topo titulo="Ajustes" />
    <div class="rola">
      <h2>Quem está jogando</h2>
      {perfis.value.map((p) => <div key={p.id} class={`linha perfil${p.id === perfilAtual.value?.id ? " ligado" : ""}`}>
        <button class="principal" onClick={() => { perfilAtual.value = p; configurar({ perfil: p.id }); }}><span><strong>{p.nome}</strong><small>Puzzles: {p.puzzles.pontos} · recorde {p.puzzles.recorde}{p.rating ? ` · rating ${p.rating}` : ""}</small></span></button>
        <button class="so-icone" aria-label={`Editar ${p.nome}`} onClick={() => setEdita(p)}><Icone n="ajustes" /></button></div>)}
      <button class="botao vazado" onClick={() => setEdita("novo")}><Icone n="pessoa" />Novo perfil</button>
      <h2>Jogo</h2>
      <button class="linha" onClick={() => ir({ nome: "aparencia", volta: "ajustes" })}><span><strong>Tabuleiro e peças</strong><small>Conjuntos, cores das casas e movimento</small></span><img src={urlPeca("n", "w")} alt="" width={44} height={44} /></button>
      <Chave ligado={c.som} aoMudar={(som) => { configurar({ som }); if (som) tocar("lance"); }} nome="Sons" nota="Também respeita o modo silencioso do iPhone." />
      <Chave ligado={c.marcarLegais} aoMudar={(marcarLegais) => configurar({ marcarLegais })} nome="Mostrar lances possíveis" />
      <h2>Sem internet</h2><EstadoOffline />
      {!instalado() && ehIphone() && <button class="botao vazado" onClick={() => setGuia(true)}>Como instalar no iPhone</button>}
      <h2>Seus dados</h2>
      <p class="miudo">Perfis e partidas ficam só neste aparelho. Apagar o app apaga tudo, então guarde uma cópia de vez em quando.</p>
      <div class="dupla"><button class="botao secundario" onClick={async () => { try { compartilharArquivo(`roque-${new Date().toISOString().slice(0, 10)}.json`, await exportarTudo(), "application/json"); } catch { avisar("Não foi possível ler os dados"); } }}>Guardar cópia</button>
        <button class="botao secundario" onClick={() => arquivo.current!.click()}>Restaurar</button></div>
      <input type="file" hidden ref={arquivo} accept=".json,application/json" onChange={(e) => restaurar(e.currentTarget.files?.[0])} />
      <h2>Sobre</h2>
      <p class="miudo">Roque é software livre (AGPL-3.0){REPO ? <>, com <a href={REPO} target="_blank" rel="noopener">código aberto no GitHub</a></> : null}. Usa Stockfish 19 (GPL-3.0), Maia-3 da Universidade de Toronto (código AGPL-3.0), ONNX Runtime e chess.js. Puzzles e nomes de aberturas são do Lichess (CC0). Sons criados com ElevenLabs. Sem ligação com o chess.com.</p>
      <button class="botao vazado" onClick={async () => { try { setAvisos(await (await fetch("./licencas/avisos.txt")).text()); } catch { avisar("Não foi possível abrir"); } }}>Licenças</button>
    </div>
    {edita && <EditarPerfil p={edita === "novo" ? null : edita} aoFechar={() => setEdita(null)} />}
    {avisos && <Folha titulo="Licenças" aoFechar={() => setAvisos(null)}><pre class="pgn alto">{avisos}</pre><button class="botao vazado" onClick={() => setAvisos(null)}>Fechar</button></Folha>}
    {guia && <Folha titulo="Instalar no iPhone" aoFechar={() => setGuia(false)}><PassosInstalar /><button class="botao" onClick={() => setGuia(false)}>Entendi</button></Folha>}
  </main>;
}
