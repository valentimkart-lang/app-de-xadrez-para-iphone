#!/usr/bin/env bash
# Refaz um bot pessoal com as partidas mais novas: baixa, analisa, treina, monta e prova.
# Uso: bash scripts/pessoal/atualizar.sh valentim <usuario do chess.com> [dias=20] [ritmo=rapid]
# O nome de usuário e as partidas ficam em .bots-cache/, fora do git.
set -euo pipefail
cd "$(dirname "$0")/../.."
id=$1 usuario=$2 dias=${3:-20} ritmo=${4:-rapid} n=4 dir=scripts/pessoal
paralelo() { local ps=() k p; for k in $(seq 0 $((n - 1))); do node "$@" "$k" "$n" & ps+=($!); done; for p in "${ps[@]}"; do wait "$p"; done; }
node $dir/baixar.ts "$id" "$usuario" "$dias" "$ritmo"
paralelo $dir/avaliar.ts "$id" "$usuario"
node $dir/treinar.ts "$id"
node $dir/montar.ts "$id"
paralelo $dir/provar.ts "$id"
node $dir/provar.ts "$id" resumo
# Força e estilo em partidas inteiras contra o genérico de mesmo rating: deve ficar perto de 50%.
rm -f ".bots-cache/$id"/estilo*.jsonl
export LIMITE=${LIMITE:-180}; paralelo $dir/estilo.ts "$id"
node $dir/estilo.ts "$id" resumo "$usuario"
echo "Confira o resultado acima e publique com: bash scripts/publicar.sh"
