import { useEffect, useRef, useState } from "react";
import jsQR from "jsqr";

// Caméra du téléphone : appelle onCode avec le texte du premier QR code lu.
const CardScanner = ({ onCode }) => {
  const videoRef = useRef(null);
  const onCodeRef = useRef(onCode);
  const [problem, setProblem] = useState("");
  useEffect(() => { onCodeRef.current = onCode; }, [onCode]);

  useEffect(() => {
    const video = videoRef.current;
    const canvas = document.createElement("canvas");
    const context = canvas.getContext("2d", { willReadFrequently: true });
    let stream;
    let timer;
    let stopped = false;
    const read = () => {
      if (stopped) return;
      if (video.readyState >= 2 && video.videoWidth) {
        const scale = Math.min(1, 640 / Math.max(video.videoWidth, video.videoHeight));
        canvas.width = Math.round(video.videoWidth * scale);
        canvas.height = Math.round(video.videoHeight * scale);
        context.drawImage(video, 0, 0, canvas.width, canvas.height);
        const found = jsQR(context.getImageData(0, 0, canvas.width, canvas.height).data, canvas.width, canvas.height, { inversionAttempts: "dontInvert" });
        if (found?.data) { onCodeRef.current(found.data); return; }
      }
      timer = setTimeout(read, 150);
    };
    const start = async () => {
      try {
        stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: "environment" }, audio: false });
        if (stopped) { stream.getTracks().forEach((track) => track.stop()); return; }
        video.srcObject = stream;
        await video.play();
        read();
      } catch {
        if (!stopped) setProblem("Caméra indisponible. Autorise-la dans les réglages du navigateur, ou cherche le client par son numéro.");
      }
    };
    start();
    return () => {
      stopped = true;
      clearTimeout(timer);
      stream?.getTracks().forEach((track) => track.stop());
    };
  }, []);

  return problem
    ? <p className="card-notice" role="alert">{problem}</p>
    : <div className="scanner"><video ref={videoRef} playsInline muted aria-label="Caméra : vise le QR code de la carte" /></div>;
};

export default CardScanner;
