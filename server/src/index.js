require("dotenv").config({ path: require("path").join(__dirname, "..", ".env") });

const path = require("path");
const express = require("express");
const http = require("http");
const cors = require("cors");
const helmet = require("helmet");
const rateLimit = require("express-rate-limit");
const { Server } = require("socket.io");
const config = require("../config");
const routes = require("./routes");
const { registerSignaling } = require("./signaling");
const { startCleanupTimer, stopCleanupTimer } = require("./rooms");
const logger = require("./logger");

const app = express();
const server = http.createServer(app);

app.use(helmet({ contentSecurityPolicy: false }));
app.use(
  cors({
    origin: config.allowedOrigins.includes("*") ? true : config.allowedOrigins,
    methods: ["GET", "POST"],
  })
);
app.use(
  rateLimit({
    windowMs: config.rateLimit.windowMs,
    max: config.rateLimit.maxRequests,
    standardHeaders: true,
    legacyHeaders: false,
  })
);
app.use(express.json({ limit: "16kb" }));

app.get("/health", (_req, res) => {
  res.json({
    status: "ok",
    uptime: process.uptime(),
    timestamp: new Date().toISOString(),
  });
});

app.use("/api", routes);

const clientBuild = path.join(__dirname, "..", "..", "client", "dist");
app.use(express.static(clientBuild));
app.get("*", (_req, res, next) => {
  if (_req.path.startsWith("/api") || _req.path === "/health") return next();
  res.sendFile(path.join(clientBuild, "index.html"), (err) => {
    if (err) {
      res.status(404).json({ error: "Client build not found. Run: cd client && npm run build" });
    }
  });
});

app.use((err, _req, res, _next) => {
  logger.error("Unhandled error", err.message);
  res.status(500).json({ error: "Internal server error" });
});

const io = new Server(server, {
  cors: {
    origin: config.allowedOrigins.includes("*") ? true : config.allowedOrigins,
    methods: ["GET", "POST"],
  },
  pingTimeout: 20_000,
  pingInterval: 10_000,
  maxHttpBufferSize: 1e6,
});

registerSignaling(io);
startCleanupTimer();

server.listen(config.port, () => {
  logger.info(`Signaling server running → http://localhost:${config.port}`);
});

function gracefulShutdown(signal) {
  logger.info(`${signal} received — shutting down gracefully`);

  stopCleanupTimer();

  io.of("/").sockets.forEach((socket) => {
    socket.emit("server-shutdown");
    socket.disconnect(true);
  });

  server.close(() => {
    logger.info("HTTP server closed");
    process.exit(0);
  });

  setTimeout(() => {
    logger.warn("Forced shutdown after timeout");
    process.exit(1);
  }, 10_000);
}

process.on("SIGTERM", () => gracefulShutdown("SIGTERM"));
process.on("SIGINT", () => gracefulShutdown("SIGINT"));

process.on("uncaughtException", (err) => {
  logger.error("Uncaught exception", err.message);
  gracefulShutdown("uncaughtException");
});

process.on("unhandledRejection", (reason) => {
  logger.error("Unhandled rejection", reason);
});
