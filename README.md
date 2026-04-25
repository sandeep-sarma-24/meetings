# Video Chat

Peer-to-peer video chat built with **React 19** + **Vite** (client) and **Express** + **Socket.IO** (server), connected by **WebRTC**. Fully **Dockerized** for one-command deployment.

---

## Features

- **1-on-1 Video Calling** — WebRTC peer connection with STUN/TURN for NAT traversal
- **Room Flow** — Create a room, share the link/ID, peer joins with one click
- **Mute / Camera Toggle** — Toggle audio/video tracks mid-call
- **Screen Sharing** — Share your screen with seamless track replacement
- **Text Chat** — Peer-to-peer messaging via `RTCDataChannel` (no server relay)
- **Call History** — Server tracks call duration (`GET /api/call-history`)
- **Health Checks** — `/health` endpoint for monitoring and Docker health probes
- **Graceful Shutdown** — SIGTERM/SIGINT handling with connection draining

### Security

- **Helmet** — HTTP security headers (XSS, clickjacking, MIME sniffing)
- **CORS** — Strict origin allowlist (configurable)
- **Rate Limiting** — Per-IP rate limits on all HTTP endpoints
- **Input Validation** — UUID format checks, payload size limits (`16kb`)
- **Room Expiry** — Empty rooms auto-purge after 30 min (configurable)
- **ICE Config Endpoint** — TURN credentials served from server, not hardcoded in client

---

## Architecture

```
┌──────────────────────────────────────────────────────────────────┐
│                        Browser (Client)                          │
│  React SPA  ──  useWebRTC hook  ──  RTCPeerConnection            │
│       │              │                     │                     │
│       │         Socket.IO             P2P media/data             │
│       │           client                  streams                │
└───────┼──────────────┼─────────────────────┼─────────────────────┘
        │              │                     │
   HTTP REST      WebSocket             STUN/TURN
        │              │                     │
┌───────┼──────────────┼─────────────────────┼─────────────────────┐
│       ▼              ▼                     ▼                     │
│  Express API    Socket.IO            External ICE                │
│  (routes.js)    (signaling.js)        Servers                    │
│       │              │                                           │
│       └──────┬───────┘                                           │
│              ▼                                                   │
│         rooms.js (in-memory store)                               │
│              │                                                   │
│         logger.js (structured logging)                           │
│                        Server                                    │
└──────────────────────────────────────────────────────────────────┘
```

### WebRTC Implementation

The WebRTC flow follows the standard offer/answer model:

1. **User A** creates a room and waits
2. **User B** joins the room → server emits `other-user` to A, `user-joined` to B
3. **User A** (caller) creates an `RTCPeerConnection`, creates a `DataChannel`, generates an SDP offer, and sends it via Socket.IO
4. **User B** (callee) receives the offer, sets it as remote description, creates an answer, and sends it back
5. Both peers exchange ICE candidates via the signaling server
6. Once ICE negotiation completes, the peer-to-peer media stream is established
7. The `DataChannel` enables text chat without server relay

**Key implementation details:**
- ICE candidates received before `setRemoteDescription` are queued and drained afterward
- `restartIce()` is called on ICE failure for automatic recovery
- All `RTCPeerConnection` event handlers are nullified on cleanup to prevent leaks
- Screen sharing uses `replaceTrack()` on the video sender for seamless switching
- The `onended` handler on screen share tracks auto-restores the camera

### Socket Handling

**Server-side (`signaling.js`):**
- Connection/disconnection lifecycle with structured logging
- Room membership tracking via `socket.data.roomId`
- Automatic cleanup on disconnect — peer removal, room deletion if empty, call history recording
- Input validation on all socket events
- Error events forwarded to clients via `error-msg`

**Client-side (`useWebRTC.js`):**
- Socket connects only when joining a room, disconnects on leave
- All event listeners registered in a `useEffect` with proper cleanup on unmount
- `server-shutdown` event handling for graceful server restarts

### Backend Architecture

```
server/
├── config.js          # Centralized configuration (env-driven)
├── .env.example       # Environment variable template
├── Dockerfile         # Production container
├── .dockerignore
├── package.json
└── src/
    ├── index.js       # Express app, Socket.IO init, graceful shutdown
    ├── routes.js      # REST API routes with validation
    ├── signaling.js   # Socket.IO event handlers (offer/answer/ICE relay)
    ├── rooms.js       # In-memory room store, cleanup timer, call history
    └── logger.js      # Structured timestamped logger with log levels
```

- **Separation of concerns** — routes, signaling, rooms, and logging are independent modules
- **Graceful shutdown** — SIGTERM/SIGINT → drain sockets → close HTTP server → exit
- **Health endpoint** — `GET /health` returns uptime + timestamp for load balancers / Docker
- **Stats endpoint** — `GET /api/stats` returns room count, active calls, uptime
- **Error handling** — global Express error middleware, uncaughtException/unhandledRejection handlers
- **Call history cap** — bounded to 1000 entries to prevent unbounded memory growth

---

## Project Structure

```
video-chat/
├── package.json                 # Root scripts (dev, build, docker)
├── docker-compose.yml           # Multi-container orchestration
├── .env.example                 # Root env template (APP_PORT)
├── .gitignore
├── README.md
│
├── server/
│   ├── Dockerfile               # Node.js 20 Alpine
│   ├── .dockerignore
│   ├── package.json
│   ├── config.js                # All tunables (port, CORS, rate limits, ICE)
│   ├── .env.example             # Server env template
│   └── src/
│       ├── index.js             # Express + Socket.IO + graceful shutdown
│       ├── routes.js            # REST API (/api/*)
│       ├── signaling.js         # WebRTC signaling relay
│       ├── rooms.js             # Room store + cleanup + call history
│       └── logger.js            # Structured logger
│
├── client/
│   ├── Dockerfile               # Multi-stage: Node build → Nginx serve
│   ├── .dockerignore
│   ├── nginx.conf               # Nginx config (reverse proxy + SPA fallback)
│   ├── package.json
│   ├── vite.config.js           # Dev proxy to server
│   ├── index.html
│   └── src/
│       ├── main.jsx             # React entrypoint
│       ├── App.jsx              # Router (Lobby → Room)
│       ├── styles.css           # Global styles (dark theme, responsive)
│       ├── pages/
│       │   ├── Lobby.jsx        # Create / Join room screen
│       │   └── Room.jsx         # Video call screen
│       ├── components/
│       │   ├── VideoPlayer.jsx  # Video element wrapper
│       │   ├── ChatPanel.jsx    # Text chat UI
│       │   └── Controls.jsx     # Mute / Camera / Screen / End call
│       ├── hooks/
│       │   └── useWebRTC.js     # WebRTC + DataChannel hook
│       └── utils/
│           ├── api.js           # REST API helpers
│           └── socket.js        # Socket.IO client singleton
│
└── deploy/
    └── ec2-setup.sh             # One-command EC2 deployment script
```

---

## Quick Start (Development)

```bash
# 1. Install everything
cd server && npm install
cd ../client && npm install
cd ..

# 2. Start both in parallel
#    Terminal 1 — server (port 3001)
cd server && npm run dev

#    Terminal 2 — client (port 5173, proxies API to 3001)
cd client && npm run dev
```

Open **http://localhost:5173** in two browser tabs.

---

## Docker Deployment (Recommended)

### Prerequisites

- Docker & Docker Compose installed

### Run

```bash
# 1. Configure environment
cp server/.env.example server/.env
# Edit server/.env — set TURN credentials if needed

# 2. Build and start
docker compose up -d --build

# 3. Check status
docker compose ps
docker compose logs -f
```

The app is now at **http://localhost** (port 80).

### Convenience Scripts

```bash
npm run docker:up        # Build and start containers
npm run docker:down      # Stop containers
npm run docker:logs      # Follow logs
npm run docker:restart   # Rebuild and restart
```

### Container Architecture

| Container | Image | Port | Description |
|-----------|-------|------|-------------|
| `videochat-server` | Node.js 20 Alpine | 3001 (internal) | Express API + Socket.IO signaling |
| `videochat-client` | Nginx 1.27 Alpine | 80 (exposed) | Static React SPA + reverse proxy |

The Nginx container reverse-proxies `/api/*` and `/socket.io/*` to the server container. All traffic flows through port 80.

---

## Deploy to EC2

### 1. Launch EC2 Instance

- **AMI**: Amazon Linux 2023 or Ubuntu 22.04/24.04
- **Instance type**: `t3.micro` (sufficient for demo/testing)
- **Security Group** — open these ports:
  | Port | Protocol | Source | Purpose |
  |------|----------|--------|---------|
  | 22 | TCP | Your IP | SSH |
  | 80 | TCP | 0.0.0.0/0 | HTTP (app) |
  | 443 | TCP | 0.0.0.0/0 | HTTPS (optional, with reverse proxy) |

### 2. SSH in and Deploy

```bash
ssh -i your-key.pem ec2-user@<public-ip>

# Clone the repo
git clone <your-repo-url> video-chat
cd video-chat

# One-command setup (installs Docker, builds, starts)
chmod +x deploy/ec2-setup.sh
./deploy/ec2-setup.sh
```

The script automatically:
1. Installs Docker and Docker Compose (if not present)
2. Creates `server/.env` from the template
3. Builds both containers
4. Starts the app on port 80

### 3. Access the App

Open `http://<your-ec2-public-ip>` in your browser.

### 4. Adding HTTPS (Optional but Recommended)

For production, use a reverse proxy with SSL. The simplest approach on EC2:

```bash
# Option A: Caddy (automatic HTTPS with Let's Encrypt)
sudo yum install -y caddy  # or apt install caddy
# Caddyfile:
#   yourdomain.com {
#     reverse_proxy localhost:80
#   }

# Option B: Use an AWS ALB with ACM certificate
# Point the ALB to your EC2 instance on port 80
```

### 5. TURN Server for Production

WebRTC needs a TURN relay for peers behind symmetric NATs. Options:

1. **[Metered.ca](https://www.metered.ca/)** — Free tier, set creds in `server/.env`
2. **Self-hosted coturn** — Run on a separate EC2 instance
3. **Cloudflare TURN** — If using Cloudflare

Set these in `server/.env`:
```
TURN_URL=turn:relay.metered.ca:443
TURN_USERNAME=your_username
TURN_CREDENTIAL=your_credential
```

Then restart: `docker compose down && docker compose up -d --build`

---

## Configuration

All server settings live in `server/config.js` and can be overridden via environment variables.

Copy `.env.example` to `.env`:

```bash
cp server/.env.example server/.env
```

| Variable | Default | Description |
|----------|---------|-------------|
| `PORT` | `3001` | Server listening port |
| `ALLOWED_ORIGINS` | `localhost:5173,localhost:3001` | Comma-separated CORS origins |
| `ROOM_EXPIRY_MS` | `1800000` (30 min) | Empty room auto-cleanup interval |
| `RATE_LIMIT_MAX` | `100` | Max requests per 15-minute window per IP |
| `LOG_LEVEL` | `info` | Logging verbosity (`error`, `warn`, `info`, `debug`) |
| `TURN_URL` | _(none)_ | TURN relay URL |
| `TURN_USERNAME` | _(none)_ | TURN username |
| `TURN_CREDENTIAL` | _(none)_ | TURN credential |

---

## REST API

All routes are prefixed with `/api`.

| Method | Path | Description |
|--------|------|-------------|
| `GET` | `/health` | Health check (uptime, timestamp) |
| `POST` | `/api/create-room` | Create a new room, returns `{ roomId }` |
| `POST` | `/api/join-room` | Validate room exists & has space |
| `GET` | `/api/rooms/:roomId` | Room state (users count, created time) |
| `GET` | `/api/call-history` | Array of completed calls with duration |
| `GET` | `/api/ice-config` | ICE/TURN server configuration |
| `GET` | `/api/stats` | Server stats (rooms, active calls, uptime) |

## Socket.IO Events

### Client → Server

| Event | Payload | Description |
|-------|---------|-------------|
| `join-room` | `roomId: string` | Join a room |
| `offer` | `{ to, offer }` | Send SDP offer |
| `answer` | `{ to, answer }` | Send SDP answer |
| `ice-candidate` | `{ to, candidate }` | Send ICE candidate |
| `end-call` | _(none)_ | End call and leave room |
| `leave-room` | _(none)_ | Leave room |

### Server → Client

| Event | Payload | Description |
|-------|---------|-------------|
| `other-user` | `userId: string` | Another user is already in the room (you are caller) |
| `user-joined` | `userId: string` | A new user joined (you are callee) |
| `offer` | `{ from, offer }` | Incoming SDP offer |
| `answer` | `{ from, answer }` | Incoming SDP answer |
| `ice-candidate` | `{ from, candidate }` | Incoming ICE candidate |
| `peer-disconnected` | `userId: string` | Peer left |
| `room-full` | _(none)_ | Room has reached max capacity |
| `server-shutdown` | _(none)_ | Server is shutting down gracefully |
| `error-msg` | `{ message }` | Server-side error |

---

## Tech Stack

| Layer | Technology | Purpose |
|-------|-----------|---------|
| Client | React 19 + Vite | SPA with HMR |
| Routing | React Router v7 | Client-side navigation |
| Signaling | Socket.IO | WebSocket transport for offer/answer/ICE |
| Media | WebRTC | Peer-to-peer video, audio, data channels |
| Server | Express | REST API + static file serving |
| Security | Helmet + CORS + express-rate-limit | HTTP hardening |
| Containers | Docker + Docker Compose | Reproducible builds and deployment |
| Reverse Proxy | Nginx | Static serving, WebSocket proxy, SPA fallback |

---

## Code Quality

- **Modular architecture** — each concern (signaling, rooms, routes, logging) in its own module
- **Structured logging** — timestamped, leveled logs (`error`, `warn`, `info`, `debug`)
- **Resource cleanup** — all WebRTC handlers nullified on teardown, media tracks stopped, streams released
- **Graceful shutdown** — server drains connections on SIGTERM before exiting
- **Input validation** — UUID format checks on room IDs, payload size limits
- **Bounded data structures** — call history capped at 1000 entries
- **Error boundaries** — uncaughtException and unhandledRejection handlers
- **ESLint** — client-side linting with React hooks rules
