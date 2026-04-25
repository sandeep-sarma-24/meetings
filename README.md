# Video Chat

Peer-to-peer video chat built with **React 19 + Vite** (client) and **Express + Socket.IO** (server), connected by **WebRTC**. Dockerized for one-command deployment.

## Features

- 1-on-1 video calling with WebRTC (STUN/TURN)
- Room-based flow — create, share link, join
- Mute / camera toggle / screen sharing
- Text chat via `RTCDataChannel` (no server relay)
- Call history and health check endpoints

## Quick Start

```bash
# Install
cd server && npm install && cd ../client && npm install && cd ..

# Run (two terminals)
cd server && npm run dev      # port 3001
cd client && npm run dev      # port 5173 (proxies to 3001)
```

Open **http://localhost:5173** in two browser tabs.

## Docker

```bash
cp server/.env.example server/.env
docker compose up -d --build
```

App runs at **http://localhost** (port 80).

## Project Structure

```
video-chat/
├── server/          # Express + Socket.IO signaling server
│   └── src/
│       ├── index.js       # App entry, graceful shutdown
│       ├── routes.js      # REST API
│       ├── signaling.js   # WebRTC signaling relay
│       ├── rooms.js       # Room store + call history
│       └── logger.js      # Structured logger
├── client/          # React SPA
│   └── src/
│       ├── pages/         # Lobby, Room
│       ├── components/    # VideoPlayer, ChatPanel, Controls
│       ├── hooks/         # useWebRTC
│       └── utils/         # API helpers, socket client
├── deploy/
│   └── ec2-setup.sh       # One-command EC2 deployment
└── docker-compose.yml
```

## Configuration

Copy `server/.env.example` to `server/.env`. Key variables:

| Variable | Default | Description |
|----------|---------|-------------|
| `PORT` | `3001` | Server port |
| `ALLOWED_ORIGINS` | `localhost:5173,localhost:3001` | CORS origins |
| `TURN_URL` | — | TURN relay URL |
| `TURN_USERNAME` | — | TURN username |
| `TURN_CREDENTIAL` | — | TURN credential |

## EC2 Deployment

```bash
ssh -i your-key.pem ec2-user@<public-ip>
git clone <repo-url> video-chat && cd video-chat
chmod +x deploy/ec2-setup.sh && ./deploy/ec2-setup.sh
```

Open `http://<ec2-public-ip>`. For HTTPS, put Caddy or an ALB in front.

## Tech Stack

React 19, Vite, React Router v7, Socket.IO, WebRTC, Express, Helmet, Docker, Nginx
