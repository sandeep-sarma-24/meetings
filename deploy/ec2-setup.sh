#!/usr/bin/env bash
# ─────────────────────────────────────────────────────────────
# EC2 one-shot setup script for Video Chat
# Tested on: Amazon Linux 2023, Ubuntu 22.04/24.04
#
# Usage:
#   1. SSH into your EC2 instance
#   2. Clone the repo:  git clone <your-repo-url> video-chat && cd video-chat
#   3. Run:  chmod +x deploy/ec2-setup.sh && ./deploy/ec2-setup.sh
# ─────────────────────────────────────────────────────────────
set -euo pipefail

GREEN='\033[0;32m'
YELLOW='\033[1;33m'
NC='\033[0m'

log()  { echo -e "${GREEN}[setup]${NC} $*"; }
warn() { echo -e "${YELLOW}[warn]${NC} $*"; }

# ── 1. Install Docker if missing ────────────────────────────
if ! command -v docker &>/dev/null; then
  log "Installing Docker..."
  if [ -f /etc/os-release ]; then
    . /etc/os-release
    case "$ID" in
      amzn)
        sudo yum update -y
        sudo yum install -y docker
        sudo systemctl enable --now docker
        ;;
      ubuntu|debian)
        sudo apt-get update -y
        sudo apt-get install -y ca-certificates curl gnupg
        sudo install -m 0755 -d /etc/apt/keyrings
        curl -fsSL https://download.docker.com/linux/$ID/gpg | sudo gpg --dearmor -o /etc/apt/keyrings/docker.gpg
        sudo chmod a+r /etc/apt/keyrings/docker.gpg
        echo "deb [arch=$(dpkg --print-architecture) signed-by=/etc/apt/keyrings/docker.gpg] https://download.docker.com/linux/$ID $(lsb_release -cs) stable" | sudo tee /etc/apt/sources.list.d/docker.list > /dev/null
        sudo apt-get update -y
        sudo apt-get install -y docker-ce docker-ce-cli containerd.io docker-compose-plugin
        sudo systemctl enable --now docker
        ;;
      *)
        warn "Unsupported distro ($ID). Install Docker manually."
        exit 1
        ;;
    esac
  fi
  sudo usermod -aG docker "$USER"
  log "Docker installed. You may need to re-login for group changes."
else
  log "Docker already installed."
fi

# ── 2. Install Docker Compose plugin if missing ─────────────
if ! docker compose version &>/dev/null; then
  log "Installing Docker Compose plugin..."
  COMPOSE_VERSION=$(curl -s https://api.github.com/repos/docker/compose/releases/latest | grep tag_name | cut -d '"' -f 4)
  sudo mkdir -p /usr/local/lib/docker/cli-plugins
  sudo curl -SL "https://github.com/docker/compose/releases/download/${COMPOSE_VERSION}/docker-compose-$(uname -s)-$(uname -m)" \
    -o /usr/local/lib/docker/cli-plugins/docker-compose
  sudo chmod +x /usr/local/lib/docker/cli-plugins/docker-compose
  log "Docker Compose ${COMPOSE_VERSION} installed."
else
  log "Docker Compose already installed."
fi

# ── 3. Create server .env if missing ────────────────────────
if [ ! -f server/.env ]; then
  log "Creating server/.env from template..."
  cp server/.env.example server/.env
  warn "Edit server/.env to set TURN credentials and ALLOWED_ORIGINS."
fi

# ── 4. Build & Start ────────────────────────────────────────
log "Building and starting containers..."
sudo docker compose up -d --build

log ""
log "──────────────────────────────────────────"
log "  Video Chat is running!"
log "  Open http://<your-ec2-public-ip> in your browser"
log ""
log "  Useful commands:"
log "    docker compose logs -f          # follow logs"
log "    docker compose down             # stop"
log "    docker compose up -d --build    # rebuild & restart"
log "    docker compose ps               # container status"
log "──────────────────────────────────────────"
