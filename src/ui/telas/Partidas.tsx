import { useEffect, useState } from "preact/hooks";
import { apagar, listar } from "../../dados/banco.ts";
import { motivoPorExtenso, ritmoPorExtenso } from "../../nucleo/partida.ts";
import type { EstadoPartida } from "../../nucleo/tipos.ts";
import { Folha, FolhaPgn, Topo } from "../comum.tsx";
import { ir } from "../estado.ts";
import { Icone } from "../icones.tsx";

const desfecho = (p: EstadoPartida): [string, string] => {
  const r = p.resultado;
  if (!r) return ["Interrompida", "neutro"];
  if (!r.vencedor) return ["Empate", "neutro"];
  if (p.modo === "bot") return r.vencedor === p.humano ? ["Vitória", "bom"] : ["Derrota", "ruim"];
  return [`${p.jogadores[r.vencedor].nome} venceu`, "neutro"];
};

export function Partidas() {
  const [ps, setPs] = useState<EstadoPartida[] | null>(null), [sel, setSel] = useState<EstadoPartida | null>(null), [pgn, setPgn] = useState(false), [certeza, setCerteza] = useState(false);
  const carregar = () => listar<EstadoPartida>("partidas").then((l) => setPs(l.sort((a, b) => b.criadaEm - a.criadaEm)), () => setPs([]));
  useEffect(() => { carregar(); }, []);
  const fechar = () => { setSel(null); setPgn(false); setCerteza(false); };
  return <main class="tela"><Topo titulo="Partidas" />
    <div class="rola">
      {ps?.length === 0 && <div class="vazio-grande"><p>Nenhuma partida terminada ainda.</p><button class="botao" onClick={() => ir({ nome: "novo-bot" })}>Jogar contra o bot</button></div>}
      {ps?.map((p) => { const [d, c] = desfecho(p); return <button key={p.id} class="linha" onClick={() => setSel(p)}>
        <span><strong>{p.jogadores.w.nome} × {p.jogadores.b.nome}</strong><small>{new Date(p.criadaEm).toLocaleDateString("pt-BR", { day: "2-digit", month: "short" })} · {ritmoPorExtenso(p.ritmo)} · {Math.ceil(p.lances.length / 2)} lances</small></span>
        <em class={c}>{d}</em></button>; })}
    </div>
    {sel && !pgn && !certeza && <Folha titulo={`${sel.jogadores.w.nome} × ${sel.jogadores.b.nome}`} aoFechar={fechar}>
      <p class="motivo">{desfecho(sel)[0]}{sel.resultado ? `, por ${motivoPorExtenso(sel.resultado)}` : ""}</p>
      <button class="botao" disabled={sel.lances.length < 2} onClick={() => ir({ nome: "revisao", partida: sel, volta: "partidas" })}><Icone n="lupa" />Revisar</button>
      <button class="botao secundario" onClick={() => setPgn(true)}><Icone n="enviar" />Exportar PGN</button>
      <div class="dupla"><button class="botao vazado" onClick={() => setCerteza(true)}><Icone n="lixo" />Apagar</button><button class="botao vazado" onClick={fechar}>Fechar</button></div>
    </Folha>}
    {sel && certeza && <Folha titulo="Apagar esta partida?" aoFechar={fechar}><p>Não dá para desfazer.</p>
      <button class="botao perigo" onClick={async () => { await apagar("partidas", sel.id); await apagar("revisoes", sel.id); fechar(); carregar(); }}>Apagar</button><button class="botao vazado" onClick={fechar}>Cancelar</button></Folha>}
    {sel && pgn && <FolhaPgn partida={sel} aoFechar={fechar} />}
  </main>;
}
