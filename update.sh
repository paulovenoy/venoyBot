#!/usr/bin/env bash
set -euo pipefail

# Venoy Bot - Atualizador VPS
# Uso: bash update.sh

BRANCH="${BRANCH:-main}"
APP_DIR="${APP_DIR:-$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)}"
PROCESS_NAME="${PROCESS_NAME:-venoy-bot}"

echo "==> Venoy Bot Updater"
echo "Dir: $APP_DIR"
echo "Branch: $BRANCH"

cd "$APP_DIR"

if [[ ! -d .git ]]; then
  echo "Este diretório não é um repositório git: $APP_DIR" >&2
  exit 1
fi

echo "==> Salvando alterações locais (stash, se houver)..."
git stash push -m "auto-update-$(date +%Y%m%d-%H%M%S)" >/dev/null || true

echo "==> Baixando atualizações..."
git fetch origin "$BRANCH"
git checkout "$BRANCH"
git pull --ff-only origin "$BRANCH"

echo "==> Instalando dependências..."
npm install --omit=dev

if command -v pm2 >/dev/null 2>&1; then
  echo "==> Reiniciando processo PM2: $PROCESS_NAME"
  pm2 restart "$PROCESS_NAME" --update-env || pm2 start src/index.js --name "$PROCESS_NAME" --time --update-env
  pm2 save
else
  echo "PM2 não encontrado. Inicie manualmente com: npm start"
fi

echo "✅ Atualização concluída."
