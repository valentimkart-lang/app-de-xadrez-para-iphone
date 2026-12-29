import { useState } from "preact/hooks";
import { guardar } from "../../dados/banco.ts";
import { novaPartida } from "../../nucleo/partida.ts";
import type { Cor, EstadoPartida } from "../../nucleo/tipos.ts";
import { perfilGenerico, RATING_MAX, RATING_MIN } from "../../bots/registro.ts";
import { botsProntos, config, configurar, emAndamento, ir, perfilAtual, salvarPartida } from "../estado.ts";
import { Chave, EscolherRitmo, Folha, Topo } from "../comum.tsx";
import { Icone } from "../icones.tsx";
import { urlPeca } from "../pecas.ts";

function useComecar() {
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

const nivel = (r: number) => r < 500 ? "Aprendendo as regras" : r < 800 ? "Iniciante" : r < 1200 ? "Casual" : r < 1600 ? "Jogador de clube" : r < 2000 ? "Clube forte" : r < 2300 ? "Especialista" : "Mestre";

export function NovoBot() {
  const c = config.value, { comecar, folha } = useComecar(), bots = botsProntos(), importado = bots.find((b) => b.id === c.bot);
  const jogar = () => {
    const humano: Cor = c.cor === "sorteio" ? (Math.random() < 0.5 ? "w" : "b") : c.cor;
    const b = importado ?? perfilGenerico(c.nivelBot), eu = { nome: perfilAtual.value?.nome ?? "Você", rating: perfilAtual.value?.rating }, ele = { nome: b.nome, rating: b.rating, bot: b.id };
    comecar(novaPartida({ modo: "bot", w: humano === "w" ? eu : ele, b: humano === "w" ? ele : eu, ritmo: c.ritmo, humano }));
  };
  return <main class="tela"><Topo titulo="Contra o bot" voltar={() => ir({ nome: "inicio" })} />
    <div class="rola">
      <div class="bots" role="radiogroup" aria-label="Adversário">
        <button role="radio" aria-checked={!importado} class={`linha${importado ? "" : " ligado"}`} onClick={() => configurar({ bot: "generico" })}><img class="retrato w" src={urlPeca("n", "w")} alt="" /><span><strong>Bot</strong><small>Você escolhe o nível, de {RATING_MIN} a {RATING_MAX}</small></span></button>
        {bots.map((b) => <button key={b.id} role="radio" aria-checked={b === importado} class={`linha${b === importado ? " ligado" : ""}`} onClick={() => configurar({ bot: b.id })}>
          {b.foto ? <img class="retrato foto" src={`./${b.foto}`} alt="" /> : <img class="retrato w" src={urlPeca("k", "w")} alt="" />}<span><strong>{b.nome} <em>{b.rating}</em></strong><small>{b.descricao ?? "Bot importado"}</small></span></button>)}
        {importado?.versoes && <button class="botao secundario ver-perfil" onClick={() => ir({ nome: "perfil-bot", id: importado.id })}>Ver o perfil de {importado.nome}</button>}
      </div>
      {!importado && <section class="nivel"><output>{c.nivelBot}</output><span>{nivel(c.nivelBot)}</span>
        <div class="ajuste"><button aria-label="Mais fácil" onClick={() => configurar({ nivelBot: Math.max(RATING_MIN, c.nivelBot - 50) })}>−</button>
          <input type="range" aria-label="Rating do bot" min={RATING_MIN} max={RATING_MAX} step={50} value={c.nivelBot} onInput={(e) => configurar({ nivelBot: Number(e.currentTarget.value) })} />
          <button aria-label="Mais difícil" onClick={() => configurar({ nivelBot: Math.min(RATING_MAX, c.nivelBot + 50) })}>+</button></div>
        <small>Escala aproximada do chess.com</small></section>}
      <h2>Tempo</h2><EscolherRitmo valor={c.ritmo} aoMudar={(ritmo) => configurar({ ritmo })} />
      <h2>Suas peças</h2><div class="opcoes-grade tres cores">
        {(["w", "sorteio", "b"] as const).map((x) => <button key={x} class={c.cor === x ? "ligado" : ""} onClick={() => configurar({ cor: x })}>
          <span>{x !== "b" && <img src={urlPeca("k", "w")} alt="" />}{x !== "w" && <img src={urlPeca("k", "b")} alt="" />}</span>{x === "w" ? "Brancas" : x === "b" ? "Pretas" : "Sorteio"}</button>)}</div>
    </div>
    <div class="rodape"><button class="botao grande" onClick={jogar}>Jogar</button></div>{folha}</main>;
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
