import { useRef, useEffect } from 'react';

export function useTimestampCanvas(videoStream, label = '') {
  const canvasRef = useRef(document.createElement('canvas'));
  const animFrameRef = useRef(null);
  const timeoutRef = useRef(null);
  const processedStreamRef = useRef(null);

  useEffect(() => {
    if (!videoStream) return;

    console.log(`[useTimestampCanvas] Initializing hook for ${label}`);
    const canvas = canvasRef.current;
    const ctx = canvas.getContext('2d');

    // Get first video track settings to match canvas size
    const videoTrack = videoStream.getVideoTracks()[0];
    const settings = videoTrack.getSettings();

    canvas.width = settings.width || 1280;
    canvas.height = settings.height || 720;

    // Create a hidden video element to draw from, appending it to DOM to force frame decoding in Chrome
    const video = document.createElement('video');
    video.muted = true;
    video.playsInline = true;
    video.style.position = 'absolute';
    video.style.top = '-9999px';
    video.style.left = '-9999px';
    video.style.width = '1px';
    video.style.height = '1px';
    video.style.opacity = '0';
    video.style.pointerEvents = 'none';
    document.body.appendChild(video);

    const drawFrame = () => {
      if (video.paused || video.ended) return;
      ctx.drawImage(video, 0, 0, canvas.width, canvas.height);

      // Draw timestamp overlay
      const now = new Date();
      const timeStr = now.toLocaleTimeString('en-GB', { hour12: false }); // HH:MM:SS

      ctx.font = 'bold 28px monospace';
      ctx.fillStyle = 'rgba(0, 0, 0, 0.5)';
      ctx.fillRect(10, canvas.height - 50, 200, 40);
      ctx.fillStyle = '#ffffff';
      ctx.fillText(`${label} ${timeStr}`, 20, canvas.height - 22);
    };

    const tick = () => {
      drawFrame();
      if (document.hidden) {
        // Fallback to background timer to prevent tab suspension freeze (keeps track streaming at 1Hz)
        timeoutRef.current = setTimeout(tick, 1000 / 30);
      } else {
        animFrameRef.current = requestAnimationFrame(tick);
      }
    };

    const handleVisibility = () => {
      console.log(`[useTimestampCanvas] visibility changed: ${document.visibilityState}`);
      cancelAnimationFrame(animFrameRef.current);
      clearTimeout(timeoutRef.current);
      tick();
    };

    document.addEventListener('visibilitychange', handleVisibility);

    // Register listener before srcObject assignment to avoid race conditions
    video.onloadedmetadata = () => {
      console.log(`[useTimestampCanvas] ${label} hook video metadata loaded, calling play`);
      video.play()
        .then(() => {
          tick();
        })
        .catch(err => console.error(`[useTimestampCanvas] Error playing video:`, err));
    };

    if (video.readyState >= 1) {
      console.log(`[useTimestampCanvas] ${label} hook video ready state >= 1, calling play`);
      video.play()
        .then(() => {
          tick();
        })
        .catch(err => console.error(`[useTimestampCanvas] ReadyState fallback error playing:`, err));
    }

    video.srcObject = videoStream;

    // Capture the canvas as a stream at 30fps
    processedStreamRef.current = canvas.captureStream(30);

    return () => {
      console.log(`[useTimestampCanvas] Cleaning up hook for ${label}`);
      cancelAnimationFrame(animFrameRef.current);
      clearTimeout(timeoutRef.current);
      document.removeEventListener('visibilitychange', handleVisibility);
      video.srcObject = null;
      if (video.parentNode) {
        video.parentNode.removeChild(video);
      }
    };
  }, [videoStream, label]);

  return { processedStreamRef, canvasRef };
}
