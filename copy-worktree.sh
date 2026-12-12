#!/usr/bin/env bash
# Copia para uma worktree os arquivos ignorados pelo git que existem na main:
# .env de web e server, builds (dist/), cache do turbo (.turbo/), *.tsbuildinfo etc.
# node_modules não é copiado: é recriado com `pnpm install` (rápido, usa o store).
#
# Uso:
#   ./copy-worktree.sh <caminho-da-worktree>   # rodando da main
#   ../cowrite-fullstack/copy-worktree.sh      # rodando de dentro da nova worktree
#
# Opções:
#   --no-install   não roda `pnpm install` na worktree
set -euo pipefail

install=true
target=""
for arg in "$@"; do
  case "$arg" in
    --no-install) install=false ;;
    -h|--help) sed -n '2,11p' "$0"; exit 0 ;;
    *) target="$arg" ;;
  esac
done

# A main é sempre a primeira entrada de `git worktree list`.
source_dir="$(git -C "$(dirname "$0")" worktree list --porcelain | awk '/^worktree /{print substr($0, 10); exit}')"
target_dir="$(cd "${target:-.}" && git rev-parse --show-toplevel)"

if [[ "$source_dir" == "$target_dir" ]]; then
  echo "Erro: o destino é a própria main. Passe o caminho da worktree ou rode de dentro dela." >&2
  exit 1
fi

echo "Origem:  $source_dir"
echo "Destino: $target_dir"

# Arquivos/pastas ignorados pelo git na main, sem node_modules e pastas de ferramentas locais.
mapfile -t paths < <(
  git -C "$source_dir" ls-files --others --ignored --exclude-standard --directory \
    | grep -Ev '(^|/)node_modules/' \
    | grep -Ev '^\.claude/'
)

if [[ ${#paths[@]} -eq 0 ]]; then
  echo "Nada para copiar."
else
  for p in "${paths[@]}"; do
    p="${p%/}"
    mkdir -p "$target_dir/$(dirname "$p")"
    rsync -a --delete "$source_dir/$p" "$target_dir/$(dirname "$p")/"
    echo "  copiado: $p"
  done
fi

if $install; then
  echo "Rodando pnpm install..."
  (cd "$target_dir" && pnpm install --frozen-lockfile)
fi

echo "Pronto: a worktree está igual à main."
