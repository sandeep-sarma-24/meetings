const LOG_LEVEL = process.env.LOG_LEVEL || "info";
const LEVELS = { error: 0, warn: 1, info: 2, debug: 3 };
const threshold = LEVELS[LOG_LEVEL] ?? LEVELS.info;

function fmt(level, msg, extra) {
  const ts = new Date().toISOString();
  const base = `[${ts}] [${level.toUpperCase()}] ${msg}`;
  return extra !== undefined ? `${base} ${typeof extra === "string" ? extra : JSON.stringify(extra)}` : base;
}

module.exports = {
  error: (msg, extra) => LEVELS.error <= threshold && console.error(fmt("error", msg, extra)),
  warn: (msg, extra) => LEVELS.warn <= threshold && console.warn(fmt("warn", msg, extra)),
  info: (msg, extra) => LEVELS.info <= threshold && console.log(fmt("info", msg, extra)),
  debug: (msg, extra) => LEVELS.debug <= threshold && console.log(fmt("debug", msg, extra)),
};
