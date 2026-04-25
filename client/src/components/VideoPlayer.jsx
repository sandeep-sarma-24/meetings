import { useEffect } from "react";

export default function VideoPlayer({ videoRef, muted = false, label, mirrored = false }) {
  useEffect(() => {
    if (videoRef.current) {
      videoRef.current.playsInline = true;
    }
  }, [videoRef]);

  return (
    <div className="video-container">
      <video
        ref={videoRef}
        autoPlay
        muted={muted}
        playsInline
        style={mirrored ? { transform: "scaleX(-1)" } : undefined}
      />
      <span className="video-label">{label}</span>
    </div>
  );
}
