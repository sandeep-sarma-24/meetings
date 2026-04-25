module.exports = {
  port: parseInt(process.env.PORT, 10) || 3001,

  allowedOrigins: process.env.ALLOWED_ORIGINS
    ? process.env.ALLOWED_ORIGINS.split(",").map((s) => s.trim())
    : ["http://localhost:5173", "http://localhost:3001"],

  room: {
    maxUsersPerRoom: 2,
    expiryMs: parseInt(process.env.ROOM_EXPIRY_MS, 10) || 30 * 60 * 1000,
  },

  rateLimit: {
    windowMs: 15 * 60 * 1000,
    maxRequests: parseInt(process.env.RATE_LIMIT_MAX, 10) || 100,
  },

  iceServers: [
    { urls: "stun:stun.l.google.com:19302" },
    { urls: "stun:stun1.l.google.com:19302" },
    ...(process.env.TURN_URL
      ? [
          {
            urls: process.env.TURN_URL,
            username: process.env.TURN_USERNAME,
            credential: process.env.TURN_CREDENTIAL,
          },
        ]
      : []),
  ],
};
