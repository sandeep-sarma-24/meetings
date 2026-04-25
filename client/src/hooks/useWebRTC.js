import { useRef, useState, useCallback, useEffect } from "react";
import socket from "../utils/socket";
import { getIceConfig } from "../utils/api";

const PC_CONFIG_FALLBACK = { iceServers: [{ urls: "stun:stun.l.google.com:19302" }] };

export default function useWebRTC() {
  const [connectionState, setConnectionState] = useState("idle");
  const [isMuted, setIsMuted] = useState(false);
  const [isVideoOff, setIsVideoOff] = useState(false);
  const [isScreenSharing, setIsScreenSharing] = useState(false);
  const [chatMessages, setChatMessages] = useState([]);

  const localStreamRef = useRef(null);
  const screenStreamRef = useRef(null);
  const pcRef = useRef(null);
  const dataChannelRef = useRef(null);
  const otherUserRef = useRef(null);
  const pendingCandidatesRef = useRef([]);
  const localVideoRef = useRef(null);
  const remoteVideoRef = useRef(null);
  const iceConfigRef = useRef(null);
  const cleanedUpRef = useRef(false);

  const appendChat = useCallback((msg) => {
    setChatMessages((prev) => [...prev, msg]);
  }, []);

  const stopMediaStream = useCallback((streamRef) => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => {
        t.stop();
        streamRef.current.removeTrack(t);
      });
      streamRef.current = null;
    }
  }, []);

  const cleanUpPeer = useCallback(() => {
    if (cleanedUpRef.current) return;
    cleanedUpRef.current = true;

    setIsScreenSharing(false);
    stopMediaStream(screenStreamRef);

    if (dataChannelRef.current) {
      try {
        dataChannelRef.current.onopen = null;
        dataChannelRef.current.onclose = null;
        dataChannelRef.current.onmessage = null;
        dataChannelRef.current.onerror = null;
        dataChannelRef.current.close();
      } catch { /* already closed */ }
      dataChannelRef.current = null;
    }

    if (pcRef.current) {
      try {
        pcRef.current.onicecandidate = null;
        pcRef.current.ontrack = null;
        pcRef.current.oniceconnectionstatechange = null;
        pcRef.current.onconnectionstatechange = null;
        pcRef.current.ondatachannel = null;
        pcRef.current.onnegotiationneeded = null;
        pcRef.current.onsignalingstatechange = null;

        pcRef.current.getSenders().forEach((sender) => {
          try { pcRef.current.removeTrack(sender); } catch { /* ignore */ }
        });
        pcRef.current.close();
      } catch { /* already closed */ }
      pcRef.current = null;
    }

    if (remoteVideoRef.current) remoteVideoRef.current.srcObject = null;
    otherUserRef.current = null;
    pendingCandidatesRef.current = [];

    cleanedUpRef.current = false;
  }, [stopMediaStream]);

  const hangUp = useCallback(() => {
    cleanUpPeer();
    stopMediaStream(localStreamRef);
    if (localVideoRef.current) localVideoRef.current.srcObject = null;
    setIsMuted(false);
    setIsVideoOff(false);
    setConnectionState("idle");
    setChatMessages([]);
  }, [cleanUpPeer, stopMediaStream]);

  const setupDataChannel = useCallback(
    (channel) => {
      channel.onopen = () => setConnectionState("chatReady");
      channel.onclose = () => {};
      channel.onerror = (e) => console.error("DataChannel error:", e);
      channel.onmessage = (e) => {
        try {
          const msg = JSON.parse(e.data);
          msg.sender = "Peer";
          appendChat(msg);
        } catch { /* ignore malformed */ }
      };
    },
    [appendChat]
  );

  const drainPendingCandidates = useCallback(() => {
    const pc = pcRef.current;
    if (!pc) return;
    const candidates = [...pendingCandidatesRef.current];
    pendingCandidatesRef.current = [];
    candidates.forEach((c) => {
      pc.addIceCandidate(c).catch(() => {});
    });
  }, []);

  const createPeerConnection = useCallback(
    (isCaller) => {
      if (pcRef.current) {
        cleanUpPeer();
      }

      const iceConfig = iceConfigRef.current || PC_CONFIG_FALLBACK;
      const pc = new RTCPeerConnection(iceConfig);
      pcRef.current = pc;

      if (localStreamRef.current) {
        localStreamRef.current.getTracks().forEach((track) => {
          pc.addTrack(track, localStreamRef.current);
        });
      }

      pc.onicecandidate = (e) => {
        if (e.candidate) {
          socket.emit("ice-candidate", {
            to: otherUserRef.current,
            candidate: e.candidate,
          });
        }
      };

      pc.ontrack = (e) => {
        if (remoteVideoRef.current && e.streams[0]) {
          remoteVideoRef.current.srcObject = e.streams[0];
        }
        setConnectionState("connected");
      };

      pc.oniceconnectionstatechange = () => {
        const state = pc.iceConnectionState;
        if (state === "connected" || state === "completed") {
          setConnectionState("connected");
        } else if (state === "disconnected") {
          setConnectionState("disconnected");
        } else if (state === "failed") {
          try { pc.restartIce(); } catch { /* not supported */ }
          setConnectionState("disconnected");
        }
      };

      pc.onconnectionstatechange = () => {
        if (pc.connectionState === "failed") {
          setConnectionState("disconnected");
        }
      };

      if (isCaller) {
        const dc = pc.createDataChannel("chat");
        dataChannelRef.current = dc;
        setupDataChannel(dc);
      } else {
        pc.ondatachannel = (e) => {
          dataChannelRef.current = e.channel;
          setupDataChannel(e.channel);
        };
      }

      return pc;
    },
    [setupDataChannel, cleanUpPeer]
  );

  const makeOffer = useCallback(async () => {
    const pc = pcRef.current;
    if (!pc) return;
    try {
      const offer = await pc.createOffer();
      await pc.setLocalDescription(offer);
      socket.emit("offer", { to: otherUserRef.current, offer });
    } catch (err) {
      console.error("Failed to create offer:", err);
    }
  }, []);

  useEffect(() => {
    const onOtherUser = (userId) => {
      otherUserRef.current = userId;
      createPeerConnection(true);
      makeOffer();
    };

    const onUserJoined = (userId) => {
      otherUserRef.current = userId;
      createPeerConnection(false);
    };

    const onOffer = async ({ from, offer }) => {
      otherUserRef.current = from;
      if (!pcRef.current) createPeerConnection(false);
      const pc = pcRef.current;
      try {
        await pc.setRemoteDescription(new RTCSessionDescription(offer));
        drainPendingCandidates();
        const answer = await pc.createAnswer();
        await pc.setLocalDescription(answer);
        socket.emit("answer", { to: from, answer });
      } catch (err) {
        console.error("Failed to handle offer:", err);
      }
    };

    const onAnswer = async ({ answer }) => {
      try {
        await pcRef.current?.setRemoteDescription(new RTCSessionDescription(answer));
        drainPendingCandidates();
      } catch (err) {
        console.error("Failed to handle answer:", err);
      }
    };

    const onIceCandidate = ({ candidate }) => {
      if (!candidate) return;
      const ice = new RTCIceCandidate(candidate);
      if (pcRef.current?.remoteDescription) {
        pcRef.current.addIceCandidate(ice).catch(() => {});
      } else {
        pendingCandidatesRef.current.push(ice);
      }
    };

    const onPeerDisconnected = () => {
      cleanUpPeer();
      setConnectionState("peerLeft");
    };

    const onRoomFull = () => {
      hangUp();
      setConnectionState("roomFull");
    };

    const onServerShutdown = () => {
      hangUp();
      setConnectionState("serverDown");
    };

    const onErrorMsg = ({ message }) => {
      console.error("Server error:", message);
    };

    socket.on("other-user", onOtherUser);
    socket.on("user-joined", onUserJoined);
    socket.on("offer", onOffer);
    socket.on("answer", onAnswer);
    socket.on("ice-candidate", onIceCandidate);
    socket.on("peer-disconnected", onPeerDisconnected);
    socket.on("user-left", onPeerDisconnected);
    socket.on("room-full", onRoomFull);
    socket.on("server-shutdown", onServerShutdown);
    socket.on("error-msg", onErrorMsg);

    return () => {
      socket.off("other-user", onOtherUser);
      socket.off("user-joined", onUserJoined);
      socket.off("offer", onOffer);
      socket.off("answer", onAnswer);
      socket.off("ice-candidate", onIceCandidate);
      socket.off("peer-disconnected", onPeerDisconnected);
      socket.off("user-left", onPeerDisconnected);
      socket.off("room-full", onRoomFull);
      socket.off("server-shutdown", onServerShutdown);
      socket.off("error-msg", onErrorMsg);
    };
  }, [createPeerConnection, makeOffer, drainPendingCandidates, cleanUpPeer, hangUp]);

  const joinRoom = useCallback(
    async (roomId) => {
      if (!socket.connected) socket.connect();

      try {
        const cfg = await getIceConfig();
        iceConfigRef.current = cfg;
      } catch {
        iceConfigRef.current = PC_CONFIG_FALLBACK;
      }

      try {
        const stream = await navigator.mediaDevices.getUserMedia({
          video: true,
          audio: true,
        });
        localStreamRef.current = stream;
        if (localVideoRef.current) localVideoRef.current.srcObject = stream;
      } catch {
        setConnectionState("mediaError");
        return;
      }

      socket.emit("join-room", roomId);
      setConnectionState("waiting");
    },
    []
  );

  const leaveRoom = useCallback(() => {
    socket.emit("end-call");
    hangUp();
    if (socket.connected) socket.disconnect();
  }, [hangUp]);

  const toggleMute = useCallback(() => {
    if (!localStreamRef.current) return;
    setIsMuted((prev) => {
      const next = !prev;
      localStreamRef.current.getAudioTracks().forEach((t) => (t.enabled = !next));
      return next;
    });
  }, []);

  const toggleVideo = useCallback(() => {
    if (!localStreamRef.current) return;
    setIsVideoOff((prev) => {
      const next = !prev;
      localStreamRef.current.getVideoTracks().forEach((t) => (t.enabled = !next));
      return next;
    });
  }, []);

  const toggleScreenShare = useCallback(async () => {
    if (!pcRef.current) return;

    if (isScreenSharing) {
      const cameraTrack = localStreamRef.current?.getVideoTracks()[0];
      const sender = pcRef.current.getSenders().find((s) => s.track?.kind === "video");
      if (sender && cameraTrack) await sender.replaceTrack(cameraTrack);
      stopMediaStream(screenStreamRef);
      setIsScreenSharing(false);
      return;
    }

    try {
      const screenStream = await navigator.mediaDevices.getDisplayMedia({ video: true });
      screenStreamRef.current = screenStream;
      const screenTrack = screenStream.getVideoTracks()[0];
      const sender = pcRef.current.getSenders().find((s) => s.track?.kind === "video");
      if (sender) await sender.replaceTrack(screenTrack);
      screenTrack.onended = () => {
        const cam = localStreamRef.current?.getVideoTracks()[0];
        const s = pcRef.current?.getSenders().find((s) => s.track?.kind === "video");
        if (s && cam) s.replaceTrack(cam);
        stopMediaStream(screenStreamRef);
        setIsScreenSharing(false);
      };
      setIsScreenSharing(true);
    } catch {
      /* user cancelled screen share dialog */
    }
  }, [isScreenSharing, stopMediaStream]);

  const sendChat = useCallback(
    (text) => {
      const dc = dataChannelRef.current;
      if (!text || !dc || dc.readyState !== "open") return;
      const msg = { sender: "You", text, time: new Date().toLocaleTimeString() };
      dc.send(JSON.stringify(msg));
      appendChat(msg);
    },
    [appendChat]
  );

  return {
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
  };
}
