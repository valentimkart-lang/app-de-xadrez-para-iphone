import { useState } from "preact/hooks";
import { guardar } from "../../dados/banco.ts";
import { novaPartida } from "../../nucleo/partida.ts";
import type { Cor, EstadoPartida } from "../../nucleo/tipos.ts";
import { config, configurar, emAndamento, ir, perfilAtual, salvarPartida } from "../estado.ts";
import { Chave, EscolherRitmo, Folha, Topo } from "../comum.tsx";
import { Icone } from "../icones.tsx";
import { urlPeca } from "../pecas.ts";

export function useComecar() {
  const [pendente, setPendente] = useState<EstadoPartida | null>(null);
  const abrir = (e: EstadoPartida) => { salvarPartida(e); ir({ nome: "jogo" }); };
  const comecar = (e: EstadoPartida) => (emAndamento.value?.lances.length ? setPendente(e) : abrir(e));
  const folha = pendente && <Folha titulo="Já existe uma partida aberta" aoFechar={() => setPendente(null)}>
    <p>Ela vai para o histórico como interrompida.</p>
    <button class="botao" onClick={async () => { await guardar("partidas", emAndamento.value!).catch(() => {}); abrir(pendente); }}>Começar a nova</button>
    <button class="botao secundario" onClick={() => ir({ nome: "jogo" })}>Voltar para a partida aberta</button>
    <button class="botao vazado" onClick={() => setPendente(null)}>Cancelar</button>
  </Folha>;
  return { comecar, folha };
}

export function NovoLocal() {
  const c = config.value, { comecar, folha } = useComecar(), [n, setN] = useState<[string, string]>([c.nomesLocal[0] || perfilAtual.value?.nome || "", c.nomesLocal[1]]);
  const jogar = () => { configurar({ nomesLocal: n }); comecar(novaPartida({ modo: "local", w: { nome: n[0].trim() || "Brancas" }, b: { nome: n[1].trim() || "Pretas" }, ritmo: c.ritmoLocal, mesa: c.mesa })); };
  const campo = (i: 0 | 1, cor: Cor) => <label class="campo"><img src={urlPeca("k", cor)} alt="" /><input value={n[i]} maxLength={20} placeholder={i ? "Quem joga de pretas" : "Quem joga de brancas"} enterKeyHint="done" autocomplete="off" autocorrect="off"
    onInput={(e) => { const m = [...n] as [string, string]; m[i] = e.currentTarget.value; setN(m); }} onKeyDown={(e) => { if (e.key === "Enter") e.currentTarget.blur(); }} /></label>;
  return <main class="tela"><Topo titulo="Dois jogadores" voltar={() => ir({ nome: "inicio" })} />
    <div class="rola"><h2>Jogadores</h2>{campo(0, "w")}{campo(1, "b")}
      <button class="botao vazado" onClick={() => setN([n[1], n[0]])}><Icone n="girar" />Trocar as cores</button>
      <h2>Tempo</h2><EscolherRitmo valor={c.ritmoLocal} aoMudar={(ritmoLocal) => configurar({ ritmoLocal })} />
      <h2>Posição do aparelho</h2><Chave ligado={c.mesa} aoMudar={(mesa) => configurar({ mesa })} nome="Modo mesa" nota="O iPhone fica entre os dois, com as peças de cada lado viradas para quem joga com elas." />
    </div><div class="rodape"><button class="botao grande" onClick={jogar}>Jogar</button></div>{folha}</main>;
}
