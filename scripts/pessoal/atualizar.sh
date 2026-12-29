#!/usr/bin/env bash
# Refaz um bot pessoal com as partidas mais novas: baixa, analisa, treina e prova. Só troca o que for melhor.
# Uso: bash scripts/pessoal/atualizar.sh valentim <usuario do chess.com>
# O nome de usuário e as partidas ficam em .bots-cache/, fora do git.
set -euo pipefail
cd "$(dirname "$0")/../.."
id=$1 usuario=$2 n=4 dir=scripts/pessoal
paralelo() { local ps=() k p; for k in $(seq 0 $((n - 1))); do node "$@" "$k" "$n" & ps+=($!); done; for p in "${ps[@]}"; do wait "$p"; done; }
node $dir/baixar.ts "$id" "$usuario"
paralelo $dir/avaliar.ts "$id" "$usuario"
node $dir/treinar.ts "$id"
node $dir/provar.ts "$id" aplicar
# Força e estilo em partidas inteiras contra o genérico de mesmo rating.
rm -f ".bots-cache/$id"/estilo*.jsonl
export LIMITE=${LIMITE:-60}; paralelo $dir/estilo.ts "$id"
node $dir/estilo.ts "$id" resumo "$usuario"
echo "Confira o resultado acima e publique com: bash scripts/publicar.sh"
