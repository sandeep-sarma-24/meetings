const { Router } = require("express");
const crypto = require("crypto");
const config = require("../config");
const { createRoom, getRoom, getCallHistory, getRoomCount, getActiveCallCount } = require("./rooms");

const router = Router();

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

router.get("/ice-config", (_req, res) => {
  res.json({ iceServers: config.iceServers });
});

router.post("/create-room", (_req, res) => {
  const roomId = crypto.randomUUID();
  createRoom(roomId);
  res.json({ roomId });
});

router.post("/join-room", (req, res) => {
  const { roomId } = req.body;

  if (!roomId || typeof roomId !== "string") {
    return res.status(400).json({ error: "roomId is required" });
  }

  if (!UUID_RE.test(roomId)) {
    return res.status(400).json({ error: "Invalid room ID format" });
  }

  const room = getRoom(roomId);
  if (!room) {
    return res.status(404).json({ error: "Room not found" });
  }

  if (room.users.size >= config.room.maxUsersPerRoom) {
    return res.status(409).json({ error: "Room full" });
  }

  res.json({ roomId, currentUsers: room.users.size });
});

router.get("/call-history", (_req, res) => {
  res.json(getCallHistory());
});

router.get("/stats", (_req, res) => {
  res.json({
    rooms: getRoomCount(),
    activeCalls: getActiveCallCount(),
    totalCallsRecorded: getCallHistory().length,
    uptime: process.uptime(),
  });
});

router.get("/rooms/:roomId", (req, res) => {
  if (!UUID_RE.test(req.params.roomId)) {
    return res.status(400).json({ error: "Invalid room ID format" });
  }

  const room = getRoom(req.params.roomId);
  if (!room) {
    return res.status(404).json({ error: "Room not found" });
  }
  res.json({
    roomId: req.params.roomId,
    createdAt: room.createdAt,
    users: room.users.size,
  });
});

module.exports = router;
