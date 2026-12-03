#!/usr/bin/env bash
set -euo pipefail

# Venoy Bot - Instalador VPS (Debian/Ubuntu)
# Uso:
#   curl -fsSL https://raw.githubusercontent.com/paulovenoy/venoyBot/main/install.sh | bash
#   ou: bash install.sh

REPO_URL="${REPO_URL:-https://github.com/paulovenoy/venoyBot.git}"
BRANCH="${BRANCH:-main}"
INSTALL_DIR="${INSTALL_DIR:-$HOME/venoyBot}"
NODE_MAJOR="${NODE_MAJOR:-22}"

echo "==> Venoy Bot Installer"
echo "Repo: $REPO_URL"
echo "Branch: $BRANCH"
echo "Dir: $INSTALL_DIR"

if [[ "${EUID:-$(id -u)}" -eq 0 ]]; then
  SUDO=""
else
  SUDO="sudo"
fi

export DEBIAN_FRONTEND=noninteractive

echo "==> Atualizando pacotes..."
$SUDO apt-get update -y
$SUDO apt-get install -y git curl ffmpeg build-essential ca-certificates

if ! command -v node >/dev/null 2>&1; then
  echo "==> Instalando Node.js ${NODE_MAJOR}..."
  curl -fsSL "https://deb.nodesource.com/setup_${NODE_MAJOR}.x" | $SUDO bash -
  $SUDO apt-get install -y nodejs
else
  echo "==> Node.js já instalado: $(node -v)"
fi

if ! command -v npm >/dev/null 2>&1; then
  echo "npm não encontrado após instalação do Node.js" >&2
  exit 1
fi

if [[ -d "$INSTALL_DIR/.git" ]]; then
  echo "==> Repositório já existe, atualizando..."
  git -C "$INSTALL_DIR" fetch origin "$BRANCH"
  git -C "$INSTALL_DIR" checkout "$BRANCH"
  git -C "$INSTALL_DIR" pull --ff-only origin "$BRANCH"
else
  echo "==> Clonando repositório..."
  git clone --branch "$BRANCH" "$REPO_URL" "$INSTALL_DIR"
fi

cd "$INSTALL_DIR"

echo "==> Instalando dependências..."
npm install --omit=dev

echo "==> Instalando PM2..."
$SUDO npm install -g pm2

echo "==> Iniciando Venoy Bot com PM2..."
pm2 start src/index.js --name venoy-bot --time --update-env || pm2 restart venoy-bot --update-env
pm2 save

echo ""
echo "✅ Instalação concluída!"
echo "Pasta: $INSTALL_DIR"
echo "Comandos úteis:"
echo "  pm2 logs venoy-bot"
echo "  pm2 restart venoy-bot"
echo "  pm2 stop venoy-bot"
echo "  bash update.sh"
echo ""
echo "Na primeira execução, escaneie o QR Code com: pm2 logs venoy-bot"
