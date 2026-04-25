const config = require("../config");
const logger = require("./logger");

/** @type {Map<string, { createdAt: number, users: Set<string>, callStart: number|null }>} */
const rooms = new Map();

/** @type {Array<{ roomId: string, startTime: string, endTime: string, durationMs: number }>} */
const callHistory = [];

const MAX_HISTORY = 1000;

let _cleanupInterval = null;

function startCleanupTimer() {
  if (_cleanupInterval) return;
  _cleanupInterval = setInterval(() => {
    const now = Date.now();
    let cleaned = 0;
    for (const [id, room] of rooms) {
      if (room.users.size === 0 && now - room.createdAt > config.room.expiryMs) {
        rooms.delete(id);
        cleaned++;
      }
    }
    if (cleaned > 0) {
      logger.info(`[cleanup] expired ${cleaned} empty rooms, ${rooms.size} remaining`);
    }
  }, 60_000);
}

function stopCleanupTimer() {
  if (_cleanupInterval) {
    clearInterval(_cleanupInterval);
    _cleanupInterval = null;
  }
}

function createRoom(roomId) {
  rooms.set(roomId, { createdAt: Date.now(), users: new Set(), callStart: null });
  return rooms.get(roomId);
}

function getRoom(roomId) {
  return rooms.get(roomId);
}

function deleteRoom(roomId) {
  rooms.delete(roomId);
}

function recordCallEnd(roomId, room) {
  if (!room.callStart || room.users.size !== 2) return;
  const endTime = Date.now();
  callHistory.push({
    roomId,
    startTime: new Date(room.callStart).toISOString(),
    endTime: new Date(endTime).toISOString(),
    durationMs: endTime - room.callStart,
  });
  if (callHistory.length > MAX_HISTORY) {
    callHistory.splice(0, callHistory.length - MAX_HISTORY);
  }
  room.callStart = null;
}

function getCallHistory() {
  return callHistory;
}

function getRoomCount() {
  return rooms.size;
}

function getActiveCallCount() {
  let count = 0;
  for (const room of rooms.values()) {
    if (room.users.size === 2) count++;
  }
  return count;
}

module.exports = {
  rooms,
  createRoom,
  getRoom,
  deleteRoom,
  recordCallEnd,
  getCallHistory,
  getRoomCount,
  getActiveCallCount,
  startCleanupTimer,
  stopCleanupTimer,
};
