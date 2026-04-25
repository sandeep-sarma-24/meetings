import { useEffect, useCallback, useState } from "react";
import { useParams, useNavigate } from "react-router-dom";
import useWebRTC from "../hooks/useWebRTC";
import VideoPlayer from "../components/VideoPlayer";
import Controls from "../components/Controls";
import ChatPanel from "../components/ChatPanel";

const STATUS_TEXT = {
  idle: "Initializing...",
  waiting: "Waiting for peer to join...",
  connected: "Connected",
  chatReady: "Connected",
  disconnected: "Connection lost — attempting recovery...",
  peerLeft: "Peer left the call",
  roomFull: "Room is full (max 2)",
  mediaError: "Camera/microphone access denied",
  serverDown: "Server is shutting down",
};

export default function Room() {
  const { roomId } = useParams();
  const navigate = useNavigate();
  const [copied, setCopied] = useState(false);

  const {
    connectionState,
    isMuted,
    isVideoOff,
    isScreenSharing,
    chatMessages,
    localVideoRef,
    remoteVideoRef,
    joinRoom,
    leaveRoom,
    toggleMute,
    toggleVideo,
    toggleScreenShare,
    sendChat,
  } = useWebRTC();

  useEffect(() => {
    joinRoom(roomId);
    return () => leaveRoom();
  }, [roomId]); // eslint-disable-line react-hooks/exhaustive-deps

  const handleEndCall = useCallback(() => {
    leaveRoom();
    navigate("/");
  }, [leaveRoom, navigate]);

  const copyLink = useCallback(() => {
    navigator.clipboard.writeText(window.location.href);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  }, []);

  const inCall = ["waiting", "connected", "chatReady"].includes(connectionState);
  const chatEnabled = connectionState === "chatReady" || connectionState === "connected";

  return (
    <div className="room">
      <header className="room-header">
        <button className="btn btn-ghost" onClick={() => navigate("/")}>
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
            <line x1="19" y1="12" x2="5" y2="12" />
            <polyline points="12 19 5 12 12 5" />
          </svg>
          Back
        </button>
        <div className="room-info">
          <span className={`status-dot ${inCall ? "online" : ""}`} />
          <span className="status-text">{STATUS_TEXT[connectionState] || connectionState}</span>
        </div>
        <button className="btn btn-ghost" onClick={copyLink}>
          {copied ? "Copied!" : "Copy Link"}
        </button>
      </header>

      <div className="room-body">
        <div className="videos-area">
          <div className="video-grid">
            <VideoPlayer
              videoRef={localVideoRef}
              muted
              label="You"
              mirrored={!isScreenSharing}
            />
            <VideoPlayer
              videoRef={remoteVideoRef}
              label="Remote"
            />
          </div>

          <Controls
            isMuted={isMuted}
            isVideoOff={isVideoOff}
            isScreenSharing={isScreenSharing}
            onToggleMute={toggleMute}
            onToggleVideo={toggleVideo}
            onToggleScreen={toggleScreenShare}
            onEndCall={handleEndCall}
            disabled={!inCall}
          />
        </div>

        <ChatPanel
          messages={chatMessages}
          onSend={sendChat}
          disabled={!chatEnabled}
        />
      </div>

      {connectionState === "waiting" && (
        <div className="share-banner">
          <p>Share this room ID with someone:</p>
          <code>{roomId}</code>
          <button className="btn btn-secondary btn-sm" onClick={copyLink}>
            {copied ? "Copied!" : "Copy Link"}
          </button>
        </div>
      )}
    </div>
  );
}
