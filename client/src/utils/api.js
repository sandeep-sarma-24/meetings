const API_BASE = import.meta.env.VITE_API_URL || "";

async function request(path, options = {}) {
  const res = await fetch(`${API_BASE}/api${path}`, {
    headers: { "Content-Type": "application/json" },
    ...options,
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data.error || `HTTP ${res.status}`);
  return data;
}

export const createRoom = () => request("/create-room", { method: "POST" });

export const joinRoom = (roomId) =>
  request("/join-room", { method: "POST", body: JSON.stringify({ roomId }) });

export const getIceConfig = () => request("/ice-config");
