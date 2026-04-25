import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { createRoom, joinRoom } from "../utils/api";

export default function Lobby() {
  const [roomId, setRoomId] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  const navigate = useNavigate();

  const handleCreate = async () => {
    setError("");
    setLoading(true);
    try {
      const data = await createRoom();
      navigate(`/room/${data.roomId}`);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  const handleJoin = async (e) => {
    e.preventDefault();
    const id = roomId.trim();
    if (!id) return;
    setError("");
    setLoading(true);
    try {
      await joinRoom(id);
      navigate(`/room/${id}`);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="lobby">
      <div className="lobby-card">
        <div className="lobby-icon">
          <svg width="48" height="48" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
            <polygon points="23 7 16 12 23 17 23 7" />
            <rect x="1" y="5" width="15" height="14" rx="2" ry="2" />
          </svg>
        </div>
        <h1>Video Chat</h1>
        <p className="lobby-subtitle">Start a secure peer-to-peer video call</p>

        <button
          className="btn btn-primary btn-lg"
          onClick={handleCreate}
          disabled={loading}
        >
          {loading ? "Creating..." : "Create New Room"}
        </button>

        <div className="divider">
          <span>or join an existing room</span>
        </div>

        <form onSubmit={handleJoin} className="join-form">
          <input
            type="text"
            placeholder="Paste room ID here..."
            value={roomId}
            onChange={(e) => setRoomId(e.target.value)}
            disabled={loading}
            autoFocus
          />
          <button
            type="submit"
            className="btn btn-secondary"
            disabled={loading || !roomId.trim()}
          >
            Join Room
          </button>
        </form>

        {error && <p className="error-msg">{error}</p>}
      </div>
    </div>
  );
}
