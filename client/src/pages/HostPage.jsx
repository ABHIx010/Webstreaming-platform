import { useEffect, useRef, useState, useCallback } from 'react';
import socket from '../socket';

const ICE_SERVERS = {
  iceServers: [
    { urls: 'stun:stun.l.google.com:19302' },
    { urls: 'stun:stun1.l.google.com:19302' }
  ]
};

// --- Helper component: a single video feed tile ---
function FeedTile({ label, streamRef, icon }) {
  const videoRef = useRef(null);

  useEffect(() => {
    if (videoRef.current && streamRef.current) {
      videoRef.current.srcObject = streamRef.current;
    }
  }, [streamRef]);

  // Expose a way for parent to update srcObject imperatively
  streamRef._videoEl = videoRef;

  return (
    <div className="feed-container">
      <video ref={videoRef} autoPlay muted playsInline />
      <div className="feed-label">
        <span>{icon}</span>
        {label}
      </div>
    </div>
  );
}

// --- Helper component: a single client card ---
function ClientCard({ client, onRemove }) {
  const webcamVideoRef = useRef(null);
  const screenVideoRef = useRef(null);

  // When stream refs update, sync to video elements
  useEffect(() => {
    if (webcamVideoRef.current && client.webcamStream) {
      webcamVideoRef.current.srcObject = client.webcamStream;
      webcamVideoRef.current.play().catch(() => { });
    }
  }, [client.webcamStream]);

  useEffect(() => {
    if (screenVideoRef.current && client.screenStream) {
      screenVideoRef.current.srcObject = client.screenStream;
      screenVideoRef.current.play().catch(() => { });
    }
  }, [client.screenStream]);

  const connState = client.connectionState;
  const isConnected = connState === 'connected';

  return (
    <div className="client-card">
      <div className="client-card-header">
        <div className="client-card-title">
          <span>👤</span>
          {client.clientId}
        </div>
        <div className={`status-badge ${isConnected ? 'connected' : 'disconnected'}`}
          style={{ fontSize: '12px', padding: '4px 10px' }}>
          <span style={{
            display: 'inline-block',
            width: '6px',
            height: '6px',
            borderRadius: '50%',
            backgroundColor: isConnected ? '#10b981' : '#ef4444'
          }}></span>
          {connState || 'connecting...'}
        </div>
      </div>

      <div className="client-card-feeds">
        {/* Webcam Feed */}
        <div>
          <div style={{ fontSize: '13px', color: 'var(--text-muted)', marginBottom: '8px' }}>Webcam</div>
          <div className="feed-container">
            {client.webcamStream ? (
              <video ref={webcamVideoRef} autoPlay muted playsInline />
            ) : (
              <div className="feed-placeholder">
                <span style={{ fontSize: '12px' }}>Awaiting Feed</span>
              </div>
            )}
            {client.webcamStream && (
              <div className="feed-label">CAM</div>
            )}
          </div>
        </div>

        {/* Screen Share Feed */}
        <div>
          <div style={{ fontSize: '13px', color: 'var(--text-muted)', marginBottom: '8px' }}>Screen</div>
          <div className="feed-container">
            {client.screenStream ? (
              <video ref={screenVideoRef} autoPlay muted playsInline />
            ) : (
              <div className="feed-placeholder">
                <span style={{ fontSize: '12px' }}>Awaiting Feed</span>
              </div>
            )}
            {client.screenStream && (
              <div className="feed-label"> SCREEN</div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

// --- Main HostPage ---
export default function HostPage() {
  // Map of socketId → { clientId, pc, webcamStreamId, screenStreamId, webcamStream, screenStream, connectionState }
  const peersRef = useRef({});
  const [clients, setClients] = useState([]); // Array of client snapshot objects for rendering

  const refreshClients = useCallback(() => {
    const snapshot = Object.values(peersRef.current).map(peer => ({
      socketId: peer.socketId,
      clientId: peer.clientId,
      webcamStream: peer.webcamStream || null,
      screenStream: peer.screenStream || null,
      connectionState: peer.pc ? peer.pc.connectionState : 'closed'
    }));
    setClients([...snapshot]);
  }, []);

  const removePeer = useCallback((socketId, reason) => {
    const peer = peersRef.current[socketId];
    if (peer) {
      console.log(`[HostPage] Removing peer ${peer.clientId} (${socketId}): ${reason}`);
      if (peer.pc) {
        peer.pc.close();
      }
      delete peersRef.current[socketId];
      refreshClients();
    }
  }, [refreshClients]);

  useEffect(() => {
    console.log('[HostPage] Mounted, registering as Host with signaling server');
    socket.emit('register-host');

    socket.on('host-registered', () => {
      console.log('[HostPage] Host registration confirmed by server');
    });

    // New client offer received
    socket.on('offer', async ({ sdp, clientId, webcamStreamId, screenStreamId, senderSocketId }) => {
      console.log(`[HostPage] Received offer from client: ${clientId} (${senderSocketId})`);
      console.log(`[HostPage] Stream IDs — Webcam: ${webcamStreamId}, Screen: ${screenStreamId}`);

      // Close any existing connection from same socketId
      if (peersRef.current[senderSocketId]) {
        console.log(`[HostPage] Replacing existing peer for socket ${senderSocketId}`);
        peersRef.current[senderSocketId].pc.close();
      }

      const pc = new RTCPeerConnection(ICE_SERVERS);

      peersRef.current[senderSocketId] = {
        socketId: senderSocketId,
        clientId,
        pc,
        webcamStreamId,
        screenStreamId,
        webcamStream: null,
        screenStream: null
      };

      // Handle incoming media tracks — identify by stream ID
      pc.ontrack = (event) => {
        const incomingStream = event.streams[0];
        if (!incomingStream) return;

        const peer = peersRef.current[senderSocketId];
        if (!peer) return;

        const streamId = incomingStream.id;
        console.log(`[HostPage] Track received from ${clientId} — Stream ID: ${streamId}`);

        if (streamId === webcamStreamId) {
          console.log(`[HostPage] ✅ Identified as WEBCAM stream for client ${clientId}`);
          peer.webcamStream = incomingStream;
        } else if (streamId === screenStreamId) {
          console.log(`[HostPage] ✅ Identified as SCREEN stream for client ${clientId}`);
          peer.screenStream = incomingStream;
        } else {
          // Fallback: first unidentified = webcam, second = screen
          if (!peer.webcamStream) {
            console.log(`[HostPage] ⚠️ Fallback: assigning to WEBCAM for client ${clientId}`);
            peer.webcamStream = incomingStream;
          } else if (!peer.screenStream) {
            console.log(`[HostPage] ⚠️ Fallback: assigning to SCREEN for client ${clientId}`);
            peer.screenStream = incomingStream;
          }
        }

        refreshClients();
      };

      // ICE candidate relay — send back targeted to this client's socket
      pc.onicecandidate = (event) => {
        if (event.candidate) {
          socket.emit('ice-candidate', {
            candidate: event.candidate,
            recipientSocketId: senderSocketId,
            clientId
          });
        }
      };

      pc.onconnectionstatechange = () => {
        const state = pc.connectionState;
        console.log(`[HostPage] Connection state for ${clientId}: ${state}`);
        const peer = peersRef.current[senderSocketId];
        if (peer) {
          peer.connectionState = state;
          refreshClients();
        }
        if (state === 'failed' || state === 'closed') {
          removePeer(senderSocketId, `connectionState = ${state}`);
        }
      };

      // Set remote description and create answer
      try {
        await pc.setRemoteDescription(new RTCSessionDescription(sdp));
        const answer = await pc.createAnswer();
        await pc.setLocalDescription(answer);
        socket.emit('answer', {
          sdp: answer,
          recipientSocketId: senderSocketId,
          clientId
        });
        console.log(`[HostPage] Sent answer to client ${clientId}`);
        refreshClients();
      } catch (err) {
        console.error(`[HostPage] Error during offer/answer for ${clientId}:`, err);
      }
    });

    // ICE candidates from clients
    socket.on('ice-candidate', async ({ candidate, senderSocketId, clientId }) => {
      const peer = peersRef.current[senderSocketId];
      if (peer && peer.pc) {
        try {
          await peer.pc.addIceCandidate(new RTCIceCandidate(candidate));
        } catch (e) {
          console.error(`[HostPage] ICE candidate error for ${clientId}:`, e);
        }
      }
    });

    // Client explicitly stopped streaming
    socket.on('client-stopped-streaming', ({ clientId, senderSocketId }) => {
      console.log(`[HostPage] Client ${clientId} stopped streaming cleanly`);
      removePeer(senderSocketId, 'client stopped streaming');
    });

    // Client disconnected (browser tab closed, network dropped)
    socket.on('client-disconnected', ({ senderSocketId }) => {
      const peer = peersRef.current[senderSocketId];
      const label = peer ? peer.clientId : senderSocketId;
      console.log(`[HostPage] Client ${label} disconnected from server`);
      removePeer(senderSocketId, 'client disconnected');
    });

    return () => {
      console.log('[HostPage] Unmounting — closing all peer connections');
      Object.keys(peersRef.current).forEach(socketId => {
        if (peersRef.current[socketId].pc) {
          peersRef.current[socketId].pc.close();
        }
      });
      peersRef.current = {};
      socket.off('host-registered');
      socket.off('offer');
      socket.off('ice-candidate');
      socket.off('client-stopped-streaming');
      socket.off('client-disconnected');
    };
  }, [refreshClients, removePeer]);

  return (
    <div className="page-container">
      <header className="app-header">
        <h1 className="header-title">
          Host Dashboard
        </h1>
        <div className={`status-badge ${clients.length > 0 ? 'connected' : 'disconnected'}`}>
          <span style={{
            display: 'inline-block',
            width: '8px',
            height: '8px',
            borderRadius: '50%',
            backgroundColor: clients.length > 0 ? '#10b981' : '#9ba3af'
          }}></span>
          {clients.length === 0 ? 'Waiting for clients' : `${clients.length} client${clients.length > 1 ? 's' : ''} connected`}
        </div>
      </header>

      <div className="clients-grid">
        {clients.length === 0 ? (
          <div className="no-clients-message">
            <div>
              <p style={{ fontWeight: 600, fontSize: '18px', color: 'var(--text-main)', marginBottom: '8px' }}>Waiting for clients to connect</p>
              <p style={{ fontSize: '14px' }}>Open <code style={{ background: 'var(--bg-control)', padding: '2px 6px', borderRadius: '4px' }}>localhost:5173/</code> in a new tab to start a client session.</p>
            </div>
          </div>
        ) : (
          clients.map(client => (
            <ClientCard
              key={client.socketId}
              client={client}
            />
          ))
        )}
      </div>
    </div>
  );
}
