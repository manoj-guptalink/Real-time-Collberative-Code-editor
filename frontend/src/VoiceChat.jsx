import React, { useEffect, useRef, useState } from "react";
import { io } from "socket.io-client";
import { FaMicrophone, FaMicrophoneSlash } from "react-icons/fa";
import "./VoiceChat.css";

const socket = io("http://localhost:5000");

const VoiceChat = ({ roomId, userName }) => {
  const localStreamRef = useRef(null);
  const [peerConnections, setPeerConnections] = useState({});
  const [isMuted, setIsMuted] = useState(false);
  const [speakingUsers, setSpeakingUsers] = useState(new Set());

  useEffect(() => {
    const startVoice = async () => {
      const localStream = await navigator.mediaDevices.getUserMedia({ audio: true });
      localStreamRef.current = localStream;

      socket.emit("join-voice-room", { roomId });

      socket.on("user-connected", async (socketId) => {
        const pc = createPeerConnection(socketId);
        localStream.getTracks().forEach((track) => pc.addTrack(track, localStream));
        const offer = await pc.createOffer();
        await pc.setLocalDescription(offer);
        socket.emit("voice-offer", { offer, to: socketId });
      });

      socket.on("voice-offer", async ({ offer, from }) => {
        const pc = createPeerConnection(from);
        await pc.setRemoteDescription(new RTCSessionDescription(offer));
        localStream.getTracks().forEach((track) => pc.addTrack(track, localStream));
        const answer = await pc.createAnswer();
        await pc.setLocalDescription(answer);
        socket.emit("voice-answer", { answer, to: from });
      });

      socket.on("voice-answer", async ({ answer, from }) => {
        const pc = peerConnections[from];
        if (pc) await pc.setRemoteDescription(new RTCSessionDescription(answer));
      });

      socket.on("ice-candidate", ({ candidate, from }) => {
        const pc = peerConnections[from];
        if (pc && candidate) pc.addIceCandidate(new RTCIceCandidate(candidate));
      });

      socket.on("user-disconnected", (socketId) => {
        if (peerConnections[socketId]) {
          peerConnections[socketId].close();
          delete peerConnections[socketId];
          setPeerConnections({ ...peerConnections });
        }
      });

      // 🔊 Detect voice activity
      detectSpeaking(localStream, userName);
    };

    startVoice();

    return () => {
      for (const id in peerConnections) {
        peerConnections[id].close();
      }
      socket.disconnect();
    };
  }, [roomId]);

  const createPeerConnection = (socketId) => {
    const pc = new RTCPeerConnection();
    pc.onicecandidate = (event) => {
      if (event.candidate) {
        socket.emit("ice-candidate", { candidate: event.candidate, to: socketId });
      }
    };
    pc.ontrack = (event) => {
      const remoteStream = event.streams[0];
      detectSpeaking(remoteStream);
      const remoteAudio = new Audio();
      remoteAudio.srcObject = remoteStream;
      remoteAudio.autoplay = true;
    };
    setPeerConnections((prev) => ({ ...prev, [socketId]: pc }));
    return pc;
  };

  const detectSpeaking = (stream, name = "Unknown") => {
    const context = new AudioContext();
    const source = context.createMediaStreamSource(stream);
    const analyser = context.createAnalyser();
    source.connect(analyser);
    analyser.fftSize = 512;
    const dataArray = new Uint8Array(analyser.frequencyBinCount);

    const detect = () => {
      analyser.getByteFrequencyData(dataArray);
      const avg = dataArray.reduce((a, b) => a + b, 0) / dataArray.length;
      const isSpeaking = avg > 15;
      setSpeakingUsers((prev) => {
        const newSet = new Set(prev);
        isSpeaking ? newSet.add(name) : newSet.delete(name);
        return newSet;
      });
      requestAnimationFrame(detect);
    };

    detect();
  };

  const toggleMute = () => {
    if (localStreamRef.current) {
      const audioTrack = localStreamRef.current.getAudioTracks()[0];
      if (audioTrack) {
        audioTrack.enabled = !audioTrack.enabled;
        setIsMuted(!audioTrack.enabled);
      }
    }
  };

  return (
    <div className="voice-sidebar">
      <div className="voice-header">
        <span>🎤 Voice Chat</span>
        <button className="mic-button" onClick={toggleMute}>
          {isMuted ? <FaMicrophoneSlash /> : <FaMicrophone />}
        </button>
      </div>

      <div className="speaking-list">
        {Array.from(speakingUsers).map((user) => (
          <div key={user} className="speaking-user">
            🔊 {user}
          </div>
        ))}
      </div>
    </div>
  );
};

export default VoiceChat;
