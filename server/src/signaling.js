const config = require("../config");
const { rooms, createRoom, getRoom, deleteRoom, recordCallEnd } = require("./rooms");
const logger = require("./logger");

function registerSignaling(io) {
  io.on("connection", (socket) => {
    logger.info(`[connect] ${socket.id}`);

    socket.on("join-room", (roomId) => {
      if (!roomId || typeof roomId !== "string") {
        socket.emit("error-msg", { message: "Invalid room ID" });
        return;
      }

      if (socket.data.roomId) {
        handleLeave(socket, io);
      }

      if (!rooms.has(roomId)) {
        createRoom(roomId);
      }

      const room = getRoom(roomId);

      if (room.users.size >= config.room.maxUsersPerRoom) {
        socket.emit("room-full");
        return;
      }

      socket.join(roomId);
      socket.data.roomId = roomId;
      room.users.add(socket.id);

      logger.info(`[join-room] ${socket.id} → ${roomId} (${room.users.size} users)`);

      if (room.users.size === 2) {
        room.callStart = Date.now();
        const otherUser = [...room.users].find((id) => id !== socket.id);
        socket.emit("other-user", otherUser);
        socket.to(roomId).emit("user-joined", socket.id);
      }
    });

    socket.on("offer", ({ to, offer }) => {
      if (!to || !offer) return;
      io.to(to).emit("offer", { from: socket.id, offer });
    });

    socket.on("answer", ({ to, answer }) => {
      if (!to || !answer) return;
      io.to(to).emit("answer", { from: socket.id, answer });
    });

    socket.on("ice-candidate", ({ to, candidate }) => {
      if (!to) return;
      io.to(to).emit("ice-candidate", { from: socket.id, candidate });
    });

    socket.on("end-call", () => handleLeave(socket, io));
    socket.on("leave-room", () => handleLeave(socket, io));

    socket.on("disconnect", (reason) => {
      logger.info(`[disconnect] ${socket.id} reason=${reason}`);
      handleLeave(socket, io);
    });

    socket.on("error", (err) => {
      logger.error(`[socket-error] ${socket.id}`, err.message);
    });
  });
}

function handleLeave(socket, io) {
  const roomId = socket.data.roomId;
  if (!roomId) return;

  const room = getRoom(roomId);
  if (room) {
    recordCallEnd(roomId, room);
    room.users.delete(socket.id);
    socket.to(roomId).emit("peer-disconnected", socket.id);

    if (room.users.size === 0) {
      deleteRoom(roomId);
      logger.debug(`[cleanup] room ${roomId} deleted (empty)`);
    }
  }

  socket.leave(roomId);
  socket.data.roomId = null;
  logger.debug(`[leave] ${socket.id} left ${roomId}`);
}

module.exports = { registerSignaling };
