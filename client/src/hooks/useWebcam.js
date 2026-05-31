import { useRef, useState } from 'react';

export function useWebcam() {
  const webcamStreamRef = useRef(null);
  const [webcamActive, setWebcamActive] = useState(false);

  const startWebcam = async () => {
    const stream = await navigator.mediaDevices.getUserMedia({
      video: true,
      audio: true
    });
    webcamStreamRef.current = stream;
    setWebcamActive(true);
    return stream;
  };

  const stopWebcam = () => {
    if (webcamStreamRef.current) {
      webcamStreamRef.current.getTracks().forEach(track => track.stop());
      webcamStreamRef.current = null;
      setWebcamActive(false);
    }
  };

  return { startWebcam, stopWebcam, webcamActive, webcamStreamRef };
}
