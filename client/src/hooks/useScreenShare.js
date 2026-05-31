import { useRef, useState } from 'react';

export function useScreenShare() {
  const screenStreamRef = useRef(null);
  const [screenActive, setScreenActive] = useState(false);

  const startScreenShare = async () => {
    const stream = await navigator.mediaDevices.getDisplayMedia({
      video: true,
      audio: false
    });
    screenStreamRef.current = stream;
    setScreenActive(true);
    return stream;
  };

  const stopScreenShare = () => {
    if (screenStreamRef.current) {
      screenStreamRef.current.getTracks().forEach(track => track.stop());
      screenStreamRef.current = null;
      setScreenActive(false);
    }
  };

  return { startScreenShare, stopScreenShare, screenActive, screenStreamRef };
}
