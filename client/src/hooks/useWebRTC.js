import { useRef, useState } from 'react';
import socket from '../socket';

const ICE_SERVERS = {
  iceServers: [
    { urls: 'stun:stun.l.google.com:19302' },
    { urls: 'stun:stun1.l.google.com:19302' }
  ]
};

export function useWebRTC() {
  const peerConnectionRef = useRef(null);
  const [connected, setConnected] = useState(false);
  const activeClientIdRef = useRef(null);

  const startStreaming = async (clientId, webcamProcessedStream, screenProcessedStream) => {
    // If already streaming, stop first
    if (peerConnectionRef.current) {
      stopStreaming();
    }

    activeClientIdRef.current = clientId;
    const pc = new RTCPeerConnection(ICE_SERVERS);
    peerConnectionRef.current = pc;

    console.log(`[useWebRTC] Starting WebRTC streaming for client: ${clientId}`);

    // Add webcam tracks
    webcamProcessedStream.getVideoTracks().forEach(track => {
      pc.addTrack(track, webcamProcessedStream);
    });

    // Add screen share tracks
    screenProcessedStream.getVideoTracks().forEach(track => {
      pc.addTrack(track, screenProcessedStream);
    });

    // Send ICE candidates to server
    pc.onicecandidate = (event) => {
      if (event.candidate) {
        console.log(`[useWebRTC] Discovered ICE candidate for client ${clientId}, sending to signaling server`);
        socket.emit('ice-candidate', {
          candidate: event.candidate,
          clientId: clientId
        });
      }
    };

    pc.onconnectionstatechange = () => {
      console.log(`[useWebRTC] Connection state changed: ${pc.connectionState}`);
      if (pc.connectionState === 'connected') {
        setConnected(true);
      } else if (pc.connectionState === 'failed' || pc.connectionState === 'closed' || pc.connectionState === 'disconnected') {
        setConnected(false);
      }
    };

    // Listen for answer from host
    const handleAnswer = async (answer) => {
      console.log(`[useWebRTC] Received session answer from Host, setting remote description`);
      if (peerConnectionRef.current) {
        try {
          await peerConnectionRef.current.setRemoteDescription(new RTCSessionDescription(answer));
        } catch (err) {
          console.error('[useWebRTC] Error setting remote description:', err);
        }
      }
    };

    // Listen for ICE candidates from host
    const handleIceCandidate = async (candidate) => {
      console.log(`[useWebRTC] Received ICE candidate from Host, adding to peer connection`);
      if (peerConnectionRef.current) {
        try {
          await peerConnectionRef.current.addIceCandidate(new RTCIceCandidate(candidate));
        } catch (e) {
          console.error('[useWebRTC] Error adding remote ICE candidate:', e);
        }
      }
    };

    socket.on('answer', handleAnswer);
    socket.on('ice-candidate', handleIceCandidate);

    // Save functions on the ref so we can turn off the socket event listeners on stop
    pc._cleanupSocketListeners = () => {
      socket.off('answer', handleAnswer);
      socket.off('ice-candidate', handleIceCandidate);
    };

    // Create and send offer with metadata
    const offer = await pc.createOffer();
    await pc.setLocalDescription(offer);
    
    console.log(`[useWebRTC] Emitting SDP offer to signaling server with metadata`);
    socket.emit('offer', {
      sdp: offer,
      clientId: clientId,
      webcamStreamId: webcamProcessedStream.id,
      screenStreamId: screenProcessedStream.id
    });
  };

  const stopStreaming = () => {
    const clientId = activeClientIdRef.current;
    if (clientId) {
      console.log(`[useWebRTC] Clean stop streaming called for client: ${clientId}`);
      // Notify host through signaling that we have stopped
      socket.emit('stop-streaming', { clientId });
    }

    if (peerConnectionRef.current) {
      if (typeof peerConnectionRef.current._cleanupSocketListeners === 'function') {
        peerConnectionRef.current._cleanupSocketListeners();
      }
      peerConnectionRef.current.close();
      peerConnectionRef.current = null;
    }
    setConnected(false);
    activeClientIdRef.current = null;
  };

  return { startStreaming, stopStreaming, connected };
}
