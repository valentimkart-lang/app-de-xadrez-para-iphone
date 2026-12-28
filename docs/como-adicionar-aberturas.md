# Como adicionar aberturas

Cada abertura é um arquivo de texto em `conteudo/aberturas/`. O app não muda: ele lê o que a montagem gera em `public/aberturas/`.

1. Copie `conteudo/aberturas/italiana.txt`, troque o nome do arquivo e escreva o conteúdo.
2. Acrescente o nome do arquivo, sem `.txt`, em `conteudo/aberturas/ordem.txt`, na trilha das brancas ou das pretas. A posição na lista é a ordem de desbloqueio.
3. Rode a montagem com o relatório, leia cada comentário ao lado da avaliação e corrija o que ela apontar:

```sh
node scripts/aberturas/montar.ts minha-abertura --relatorio
```

4. Separe os puzzles e confira com o Stockfish:

```sh
curl -o .aberturas-cache/puzzles.csv.zst https://database.lichess.org/lichess_db_puzzle.csv.zst
python3 scripts/aberturas/puzzles.py .aberturas-cache/puzzles.csv.zst .aberturas-cache minha-abertura
node scripts/aberturas/puzzles.ts minha-abertura
node scripts/aberturas/montar.ts
```

`puzzles.py` precisa saber a etiqueta que o Lichess dá à abertura: a lista fica no começo do arquivo.

## O arquivo

```
nome: Italiana
lado: brancas
lances: 1.e4 e5 2.Cf3 Cc6 3.Bc4
frase: Mira f7 desde o terceiro lance

== Resumo
ideia: ...
brancas: ...
pretas: ...
combina: ...

== Principal: Jogo calmo
1.e4 | Comentário de até duas frases. | d5 f5 c4-f7

== Variação: Dois Cavalos
id: dois-cavalos
tipo: resposta
muda: O que muda no plano.
3...Cf6 | A variação começa no lance diferente. | f6-e4
```

Na terceira coluna, `d5` destaca uma casa e `c4-f7` desenha uma seta. `tipo` é `resposta` ou `erro`. Uma variação que sai de outra variação leva a linha `de: id-da-outra`.

## O que a montagem recusa

Lance ilegal, comentário longo ou repetido, seta que não corresponde a um movimento, peça citada numa casa onde ela não está, dois lances certos para a mesma posição e lance do lado estudado que o Stockfish reprova. Se os arquivos de partidas não estiverem em `.aberturas-cache/`, rode antes `scripts/aberturas/baixar_partidas.py`: é deles que saem as porcentagens.
