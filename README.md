# Roque

Abra no iPhone: https://valentimkart-lang.github.io/app-de-xadrez-para-iphone/

Xadrez para iPhone em português, instalado pela Tela de Início e jogável sem internet. Tem bot de 250 a 2600, revisão de partida, jogo local com modo mesa, puzzles e aulas de dez aberturas.

## Rodar

```sh
npm ci
npm run dev      # desenvolvimento
npm run build    # gera dist/
bash scripts/publicar.sh   # build e envio para o GitHub Pages
npm test         # regras (perft), relógio, revisão, puzzles, aberturas e importador
npm run e2e      # partidas completas em WebKit; precisa do pacote playwright disponível
```

`dist/` é um site estático. Funciona em qualquer hospedagem com HTTPS, inclusive em subpasta.

## Como funciona

O bot sorteia lances com as probabilidades da Maia-3, uma rede treinada para prever o que gente de cada rating joga. O Stockfish veta entregas que quase ninguém do nível faria. Acima de 2000, o Stockfish escolhe entre os lances que a Maia propõe.

Os bots da seção Amigos, Valentim e Corradini, jogam como pessoas de verdade: aberturas, erros, estilo e tempo por lance foram treinados com partidas públicas delas, com o consentimento de cada uma.

A revisão usa o Stockfish e as faixas de perda por lance divulgadas pelo chess.com. São estimativas próprias a curva de pontos esperados por rating, a precisão (fórmula pública do Lichess), o rating da partida e os critérios de brilhante, ótimo e chance perdida.

Os conjuntos de peças ficam em `public/pecas/`, um JSON por conjunto com uma imagem para cada peça, e a lista está em `src/ui/pecas.ts`. Os 30 conjuntos de imagens foram recortados de três pranchas enviadas pelo dono do projeto, com os scripts de `scripts/pecas/`.

Os níveis do bot foram espaçados com partidas entre bots, em amostras pequenas. A escala do chess.com é aproximada.

As aberturas ficam em arquivos de texto em `conteudo/aberturas/`. `scripts/aberturas/montar.ts` confere cada linha com o Stockfish e gera o que o app lê. As porcentagens vêm de partidas rápidas da base aberta do Lichess, entre jogadores de até 1500 pontos lá.

Mais em [como adicionar bots](docs/como-adicionar-bots.md) e [como adicionar aberturas](docs/como-adicionar-aberturas.md).

## Licença

AGPL-3.0. Componentes de terceiros em [public/licencas/avisos.txt](public/licencas/avisos.txt).
