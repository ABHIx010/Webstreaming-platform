import { useRef, useState, useEffect } from 'react';
import { useWebcam } from '../hooks/useWebcam';
import { useScreenShare } from '../hooks/useScreenShare';
import { useWebRTC } from '../hooks/useWebRTC';

// Utility: draw stream onto canvas with timestamp and return captureStream
function createTimestampedStream(rawStream, label) {
  console.log(`[createTimestampedStream] Initializing for ${label}`);
  const canvas = document.createElement('canvas');
  const ctx = canvas.getContext('2d');

  const videoTrack = rawStream.getVideoTracks()[0];
  const settings = videoTrack.getSettings();
  canvas.width = settings.width || 1280;
  canvas.height = settings.height || 720;

  const video = document.createElement('video');
  video.muted = true;
  video.playsInline = true;

  // Style video element to be hidden but visible in DOM tree to force decoding
  video.style.position = 'absolute';
  video.style.top = '-9999px';
  video.style.left = '-9999px';
  video.style.width = '1px';
  video.style.height = '1px';
  video.style.opacity = '0';
  video.style.pointerEvents = 'none';
  document.body.appendChild(video);

  let animId;
  let timeoutId;
  let lastDrawTime = 0;

  const draw = () => {
    if (video.paused || video.ended) {
      return;
    }

    // Draw the current video frame onto canvas
    ctx.drawImage(video, 0, 0, canvas.width, canvas.height);

    // Draw timestamp overlay
    const now = new Date();
    const timeStr = now.toLocaleTimeString('en-GB', { hour12: false });

    ctx.font = 'bold 26px monospace';
    ctx.fillStyle = 'rgba(0,0,0,0.5)';
    ctx.fillRect(8, canvas.height - 48, 210, 38);
    ctx.fillStyle = '#00ff88';
    ctx.fillText(`${label} | ${timeStr}`, 16, canvas.height - 20);

    const curTime = Date.now();
    if (curTime - lastDrawTime > 1000) {
      console.log(`[createTimestampedStream] ${label} draw loop active, timestamp: ${timeStr}`);
      lastDrawTime = curTime;
    }
  };

  const tick = () => {
    draw();
    if (document.hidden) {
      // In background, fallback to setTimeout to bypass requestAnimationFrame freeze (will tick at 1Hz)
      timeoutId = setTimeout(tick, 1000 / 30);
    } else {
      animId = requestAnimationFrame(tick);
    }
  };

  const handleVisibilityChange = () => {
    console.log(`[createTimestampedStream] ${label} tab visibility changed: ${document.visibilityState}`);
    cancelAnimationFrame(animId);
    clearTimeout(timeoutId);
    tick();
  };

  document.addEventListener('visibilitychange', handleVisibilityChange);

  // Set onloadedmetadata listener BEFORE setting srcObject to prevent race condition
  video.onloadedmetadata = () => {
    console.log(`[createTimestampedStream] ${label} metadata loaded, playing video`);
    video.play()
      .then(() => {
        console.log(`[createTimestampedStream] ${label} playback started, initiating draw loop`);
        tick();
      })
      .catch(err => console.error(`[createTimestampedStream] Error playing ${label} video:`, err));
  };

  // If the browser already resolved metadata before listener assignment (sync fallback)
  if (video.readyState >= 1) {
    console.log(`[createTimestampedStream] ${label} already has metadata, calling play`);
    video.play()
      .then(() => {
        tick();
      })
      .catch(err => console.error(`[createTimestampedStream] ReadyState fallback error playing ${label}:`, err));
  }

  video.srcObject = rawStream;

  const processedStream = canvas.captureStream(30);

  // Merge audio tracks from original stream if any
  rawStream.getAudioTracks().forEach(track => {
    console.log(`[createTimestampedStream] Merging audio track to ${label} processed stream`);
    processedStream.addTrack(track);
  });

  // Watcher to clean up hidden DOM nodes and listeners when stream is stopped
  const checkStop = setInterval(() => {
    const activeTracks = rawStream.getTracks().filter(t => t.readyState === 'live');
    if (activeTracks.length === 0) {
      console.log(`[createTimestampedStream] Cleaning up resources for ${label}`);
      clearInterval(checkStop);
      cancelAnimationFrame(animId);
      clearTimeout(timeoutId);
      document.removeEventListener('visibilitychange', handleVisibilityChange);
      if (video.parentNode) {
        video.parentNode.removeChild(video);
      }
    }
  }, 1000);

  return processedStream;
}

export default function ClientPage() {
  const { startWebcam, stopWebcam, webcamActive } = useWebcam();
  const { startScreenShare, stopScreenShare, screenActive } = useScreenShare();
  const { startStreaming, stopStreaming, connected } = useWebRTC();

  const [clientId, setClientId] = useState(() => 'Client-' + Math.random().toString(36).substr(2, 5));

  const webcamPreviewRef = useRef(null);
  const screenPreviewRef = useRef(null);

  const webcamProcessedRef = useRef(null);
  const screenProcessedRef = useRef(null);

  // Clean up all streams and peer connections on component unmount
  useEffect(() => {
    return () => {
      console.log('[ClientPage] Unmounting component, stopping active streams');
      stopWebcam();
      stopScreenShare();
      stopStreaming();
    };
  }, []);

  const handleStartWebcam = async () => {
    try {
      const stream = await startWebcam();
      const processed = createTimestampedStream(stream, 'CAM');
      webcamProcessedRef.current = processed;
      if (webcamPreviewRef.current) {
        webcamPreviewRef.current.srcObject = processed;
      }
    } catch (err) {
      console.error('[ClientPage] Failed to start webcam:', err);
      alert('Could not access camera. Please check permissions.');
    }
  };

  const handleStopWebcam = () => {
    console.log('[ClientPage] Stopping webcam');
    stopWebcam();
    if (webcamPreviewRef.current) {
      webcamPreviewRef.current.srcObject = null;
    }
    webcamProcessedRef.current = null;
  };

  const handleStartScreen = async () => {
    try {
      const stream = await startScreenShare();
      const processed = createTimestampedStream(stream, 'SCREEN');
      screenProcessedRef.current = processed;
      if (screenPreviewRef.current) {
        screenPreviewRef.current.srcObject = processed;
      }
    } catch (err) {
      console.error('[ClientPage] Failed to start screen sharing:', err);
    }
  };

  const handleStopScreen = () => {
    console.log('[ClientPage] Stopping screen share');
    stopScreenShare();
    if (screenPreviewRef.current) {
      screenPreviewRef.current.srcObject = null;
    }
    screenProcessedRef.current = null;
  };

  const handleToggleStreaming = async () => {
    if (connected) {
      console.log('[ClientPage] Stopping stream connection');
      stopStreaming();
    } else {
      if (!webcamProcessedRef.current || !screenProcessedRef.current) {
        alert('Please activate both your webcam and screen sharing before starting the stream.');
        return;
      }
      if (!clientId.trim()) {
        alert('Please enter a valid Client Name.');
        return;
      }
      console.log(`[ClientPage] Initiating WebRTC streaming with client ID: ${clientId}`);
      await startStreaming(clientId.trim(), webcamProcessedRef.current, screenProcessedRef.current);
    }
  };

  return (
    <div className="page-container">
      <header className="app-header">
        <h1 className="header-title">
          Dual-Stream Client
        </h1>
        <div className={`status-badge ${connected ? 'connected' : 'disconnected'}`}>
          <span style={{
            display: 'inline-block',
            width: '8px',
            height: '8px',
            borderRadius: '50%',
            backgroundColor: connected ? '#10b981' : '#ef4444'
          }}></span>
          {connected ? 'LIVE Streaming' : 'Ready'}
        </div>
      </header>

      <div className="client-layout">
        <div className="client-name-input-section">
          <label style={{ fontSize: '14px', fontWeight: '500', color: 'var(--text-muted)' }}>Client Name:</label>
          <input
            type="text"
            className="client-name-input"
            value={clientId}
            onChange={(e) => setClientId(e.target.value)}
            disabled={connected}
            placeholder="Enter client name..."
          />
        </div>

        <div className="client-previews-grid">
          <div className="client-preview-card">
            <h3>Webcam Feed (CAM)</h3>
            <div className="feed-container">
              <video
                ref={webcamPreviewRef}
                autoPlay
                muted
                playsInline
                style={{ display: webcamActive ? 'block' : 'none' }}
              />
              {!webcamActive && (
                <div className="feed-placeholder">
                  <span>Camera Offline</span>
                </div>
              )}
            </div>
          </div>

          <div className="client-preview-card">
            <h3>Screen Feed (SCREEN)</h3>
            <div className="feed-container">
              <video
                ref={screenPreviewRef}
                autoPlay
                muted
                playsInline
                style={{ display: screenActive ? 'block' : 'none' }}
              />
              {!screenActive && (
                <div className="feed-placeholder">
                  <span>Screen Share Offline</span>
                </div>
              )}
            </div>
          </div>
        </div>


        <div className="control-bar">
          {webcamActive ? (
            <button className="btn btn-danger" onClick={handleStopWebcam} disabled={connected}>
              Stop Camera
            </button>
          ) : (
            <button className="btn btn-primary" onClick={handleStartWebcam} disabled={connected}>
              Start Camera
            </button>
          )}

          {screenActive ? (
            <button className="btn btn-danger" onClick={handleStopScreen} disabled={connected}>
              Stop Screen
            </button>
          ) : (
            <button className="btn btn-primary" onClick={handleStartScreen} disabled={connected}>
              Start Screen Share
            </button>
          )}

          <div style={{ width: '1px', height: '24px', backgroundColor: 'var(--border-color)', margin: '0 8px' }}></div>

          <button
            className={`btn ${connected ? 'btn-danger' : 'btn-success'}`}
            onClick={handleToggleStreaming}
            disabled={!webcamActive || !screenActive}
          >
            {connected ? 'Stop Streaming' : 'Start Streaming'}
          </button>
        </div>
      </div>
    </div>
  );
}
