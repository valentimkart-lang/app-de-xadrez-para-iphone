import { offline, baixarPesados, ehIphone, instalado } from "../../dados/instalador.ts";
import { ritmoPorExtenso } from "../../nucleo/partida.ts";
import { config, configurar, emAndamento, ir, perfilAtual } from "../estado.ts";
import { Icone } from "../icones.tsx";
import { urlPeca } from "../pecas.ts";

const mb = (b: number) => Math.round(b / 1e6);

export function PassosInstalar() {
  return <ol class="passos">
    <li>Abra este link no <b>Safari</b>.</li>
    <li>Toque em <b>Compartilhar</b> <span class="mini"><Icone n="enviar" t={18} /></span>. Se ele não aparecer, toque antes em <b>•••</b>.</li>
    <li>Role a lista e toque em <b>Adicionar à Tela de Início</b>.</li>
    <li>Deixe <b>Abrir como app</b> ligado, se a opção aparecer, e toque em <b>Adicionar</b>.</li>
    <li>Abra o <b>Roque</b> pelo ícone e espere o download terminar. Depois disso, ele funciona sem internet.</li>
  </ol>;
}

export function EstadoOffline() {
  const o = offline.value;
  if (o.fase === "pronto") return <p class="offline ok"><Icone n="certo" t={18} />Pronto para jogar sem internet</p>;
  if (o.fase === "sem-suporte") return <p class="offline">Este navegador não guarda o app para uso sem internet.</p>;
  if (o.fase === "baixando") return <div class="offline"><span>Baixando o bot: {mb(o.feito)} de {mb(o.total)} MB</span><progress max={o.total} value={o.feito} /></div>;
  return <div class="offline"><span>{o.fase === "erro" ? "O download parou." : `Falta baixar o bot (${mb(o.total - o.feito) || 37} MB) para jogar sem internet.`}</span>
    <button class="botao curto" onClick={() => baixarPesados()}><Icone n="baixar" t={20} />{o.fase === "erro" ? "Tentar de novo" : "Baixar"}</button></div>;
}

export function Inicio() {
  const p = emAndamento.value, perfil = perfilAtual.value;
  const convite = ehIphone() && !instalado() && !config.value.pulouInstalar;
  return <main class="tela inicio">
    <header class="marca-app"><img src="./icones/icone-180.png" alt="" /><h1>Roque</h1></header>
    <div class="rola">
      {convite ? <section class="convite"><h2>Instale na Tela de Início</h2><PassosInstalar /><button class="botao vazado" onClick={() => configurar({ pulouInstalar: true })}>Usar no navegador mesmo</button></section> : <>
        {p && p.lances.length > 0 && <button class="cartao continuar" onClick={() => ir({ nome: "jogo" })}>
          <span><small>Partida aberta</small><strong>{p.jogadores.w.nome} × {p.jogadores.b.nome}</strong><small>{Math.ceil(p.lances.length / 2)} lances · {ritmoPorExtenso(p.ritmo)}</small></span><b>Continuar</b></button>}
        <button class="cartao bot" onClick={() => ir({ nome: "novo-bot" })}><span><strong>Contra o bot</strong><small>De 250 a 2600, com erros de gente</small></span><img src={urlPeca("n", "w")} alt="" /></button>
        <button class="cartao local" onClick={() => ir({ nome: "novo-local" })}><span><strong>Dois no mesmo iPhone</strong><small>Lado a lado ou no modo mesa</small></span><i><img src={urlPeca("p", "w")} alt="" /><img src={urlPeca("p", "b")} alt="" /></i></button>
        <button class="cartao puz" onClick={() => ir({ nome: "puzzles" })}><span><strong>Puzzles</strong><small>{perfil ? `${perfil.nome}: ${perfil.puzzles.pontos} pontos` : ""}</small></span><img src={urlPeca("q", "b")} alt="" /></button>
        <EstadoOffline /></>}
    </div>
  </main>;
}
