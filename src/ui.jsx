// Composants communs au jeu et à la carte de fidélité.
import { useEffect, useRef, useState } from "react";
import { IoCheckmark, IoChevronForward, IoGiftOutline, IoHeartOutline, IoCopyOutline } from "react-icons/io5";
import { GOLD_STOPS, buildSymbolGrid } from "./game.js";

const Confetti = () => {
  const colors = [...GOLD_STOPS, "#ffffff"];
  const [pieces] = useState(() => Array.from({ length: 36 }, (_, i) => ({
    id: i,
    x: Math.random() * 100,
    delay: Math.random() * 1,
    duration: 1.8 + Math.random() * 2.2,
    color: colors[i % colors.length],
    size: 5 + Math.random() * 7,
    round: i % 3 === 0,
  })));
  return (
    <div className="fixed inset-0 pointer-events-none overflow-hidden z-50">
      {pieces.map((p) => (
        <div
          key={p.id}
          className="absolute animate-fall"
          style={{
            left: `${p.x}%`,
            top: "-20px",
            width: `${p.size}px`,
            height: `${p.size}px`,
            backgroundColor: p.color,
            borderRadius: p.round ? "50%" : "2px",
            animationDelay: `${p.delay}s`,
            animationDuration: `${p.duration}s`,
          }}
        />
      ))}
    </div>
  );
};

export const Input = ({ label, icon, error, ...props }) => (
  <div className="field">
    <label htmlFor={props.name} className="field-label">{label}</label>
    <div className={`input-surface ${error ? "has-error" : ""}`}>
      {icon && <span className="input-icon" aria-hidden="true">{icon}</span>}
      <input id={props.name} aria-invalid={Boolean(error)} aria-describedby={error ? `${props.name}-error` : undefined} {...props} />
    </div>
    {error && <span id={`${props.name}-error`} className="field-error">{error}</span>}
  </div>
);

export const Button = ({ children, variant = "primary", ...props }) => (
  <button
    className={`app-button ${variant === "primary" ? "button-primary" : "button-secondary"}`}
    {...props}
  >
    <span>{children}</span>
    <IoChevronForward aria-hidden="true" />
  </button>
);

export const PromoCodeCard = ({ code }) => {
  const [copied, setCopied] = useState(false);

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(code);
      setCopied(true);
      setTimeout(() => setCopied(false), 2500);
    } catch { setCopied(false); }
  };

  return (
    <div className="promo-card">
      <p className="field-label">Ton code cadeau</p>
      <button
        type="button"
        onClick={handleCopy}
        className="promo-copy"
        aria-label={`Copier le code ${code}`}
      >
        <span className="promo-code">
          {code}
        </span>
        <span className="copy-action" aria-live="polite">
          {copied ? <IoCheckmark aria-hidden="true" /> : <IoCopyOutline aria-hidden="true" />}
          {copied ? "Copié" : "Copier"}
        </span>
      </button>
      <p className="footnote">À présenter au salon. Utilisable une seule fois.</p>
    </div>
  );
};

export const WinMessage = ({ reward, promoCode }) => {
  const isWin = reward.id !== 0;
  return (
    <>
      {isWin && <Confetti />}
      <div className="result-screen">
        {isWin ? (
          <>
            <p className="section-label">3 symboles trouvés</p>
            <h1 className="screen-title">Tu as gagné !</h1>
            <div className="prize-card">
              <div className="prize-card-inner">
                <span className={`tier tier-${reward.tier}`}>PRIX {reward.tier.toUpperCase()}</span>
                <div className="prize-icon" aria-hidden="true"><IoGiftOutline /></div>
                <h2 className="reward-title">{reward.title}</h2>
                <p className="screen-description">{reward.description}</p>
              </div>
            </div>
            <PromoCodeCard code={promoCode} />
          </>
        ) : (
          <div className="result-heading">
            <div className="result-symbol" aria-hidden="true"><IoHeartOutline /></div>
            <p className="section-label">Pas de lot cette fois</p>
            <h1 className="screen-title">{reward.title}</h1>
            <p className="screen-description">{reward.description}</p>
          </div>
        )}
      </div>
    </>
  );
};

const SymbolCell = ({ cell }) => {
  const Icon = cell.Glyph;
  return <div className={`symbol-cell ${cell.hit ? "is-hit" : ""}`}><Icon /></div>;
};

// isWin indéfini : la révélation est en cours, les cases attendent le résultat.
export const SymbolGrid = ({ isWin }) => {
  const [cells] = useState(() => (isWin === undefined ? null : buildSymbolGrid(isWin)));
  return (
    <div className="symbol-grid" aria-hidden="true">
      {cells
        ? cells.map((cell, index) => <SymbolCell key={index} cell={cell} />)
        : Array.from({ length: 9 }, (_, index) => <div key={index} className="symbol-cell is-pending" />)}
    </div>
  );
};

function eraseScratch(canvas, brushSize, clientX, clientY, last) {
  if (!canvas) return;
  const ctx = canvas.getContext("2d", { willReadFrequently: true });
  const rect = canvas.getBoundingClientRect();
  const dpr = window.devicePixelRatio || 1;
  const x = ((clientX - rect.left) * canvas.width) / rect.width / dpr;
  const y = ((clientY - rect.top) * canvas.height) / rect.height / dpr;
  ctx.beginPath();
  ctx.arc(x, y, brushSize, 0, Math.PI * 2);
  ctx.fill();
  if (last) {
    ctx.lineWidth = brushSize * 2;
    ctx.lineCap = "round";
    ctx.beginPath();
    ctx.moveTo(last.x, last.y);
    ctx.lineTo(x, y);
    ctx.stroke();
  }
  return { x, y };
}

export const ScratchCard = ({ width = 300, height = 300, finishPercent = 40, onComplete, onStart, brushSize = 38, children }) => {
  const [isComplete, setIsComplete] = useState(false);
  const [hasStarted, setHasStarted] = useState(false);
  const canvasRef = useRef(null);
  const isCompleteRef = useRef(false);
  const isScratching = useRef(false);
  const lastPoint = useRef(null);
  const onCompleteRef = useRef(onComplete);
  const onStartRef = useRef(onStart);
  useEffect(() => {
    onCompleteRef.current = onComplete;
    onStartRef.current = onStart;
  }, [onComplete, onStart]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d", { willReadFrequently: true });
    const dpr = window.devicePixelRatio || 1;
    canvas.width = width * dpr;
    canvas.height = height * dpr;
    ctx.scale(dpr, dpr);

    const gradient = ctx.createLinearGradient(0, 0, width, height);
    GOLD_STOPS.forEach((color, index) => gradient.addColorStop(index / (GOLD_STOPS.length - 1), color));
    ctx.fillStyle = gradient;
    ctx.fillRect(0, 0, width, height);

    const sparkle = (cx, cy, r) => {
      ctx.beginPath();
      ctx.moveTo(cx, cy - r);
      ctx.quadraticCurveTo(cx, cy, cx + r, cy);
      ctx.quadraticCurveTo(cx, cy, cx, cy + r);
      ctx.quadraticCurveTo(cx, cy, cx - r, cy);
      ctx.quadraticCurveTo(cx, cy, cx, cy - r);
      ctx.fill();
    };
    ctx.fillStyle = "rgba(255,255,255,.75)";
    [[0.14, 0.16, 9], [0.82, 0.12, 12], [0.9, 0.46, 7], [0.1, 0.62, 8], [0.76, 0.84, 10], [0.28, 0.88, 7], [0.5, 0.1, 6]].forEach(([fx, fy, r]) => sparkle(width * fx, height * fy, r));

    ctx.fillStyle = "#0a0a0a";
    ctx.font = "800 20px -apple-system, system-ui, sans-serif";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText("Gratte pour découvrir", width / 2, height / 2 - 10);
    ctx.font = "500 14px -apple-system, system-ui, sans-serif";
    ctx.fillStyle = "rgba(10,10,10,.68)";
    ctx.fillText("Un cadeau se cache peut-être ici", width / 2, height / 2 + 18);

    ctx.globalCompositeOperation = "destination-out";
    ctx.strokeStyle = "#000";
  }, [width, height]);

  const handleDown = (e) => {
    if (isCompleteRef.current) return;
    isScratching.current = true;
    if (!hasStarted) {
      setHasStarted(true);
      onStartRef.current?.();
    }
    const touch = e.touches?.[0];
    lastPoint.current = eraseScratch(canvasRef.current, brushSize, touch ? touch.clientX : e.clientX, touch ? touch.clientY : e.clientY, null);
  };

  const finish = () => {
    if (isCompleteRef.current) return;
    isCompleteRef.current = true;
    setIsComplete(true);
    onCompleteRef.current?.();
  };

  useEffect(() => {
    let timer;
    const checkPercentage = () => {
      if (isCompleteRef.current) return;
      const canvas = canvasRef.current;
      if (!canvas) return;
      const ctx = canvas.getContext("2d", { willReadFrequently: true });
      const { data } = ctx.getImageData(0, 0, canvas.width, canvas.height);
      let transparent = 0;
      const stride = 16;
      for (let i = 3; i < data.length; i += stride) {
        if (data[i] < 128) transparent++;
      }
      if ((transparent / (data.length / stride)) * 100 >= finishPercent) finish();
    };
    const handleMove = (e) => {
      if (!isScratching.current || isCompleteRef.current) return;
      e.preventDefault();
      const touch = e.touches?.[0];
      lastPoint.current = eraseScratch(canvasRef.current, brushSize, touch ? touch.clientX : e.clientX, touch ? touch.clientY : e.clientY, lastPoint.current);
    };
    const handleUp = () => {
      if (isScratching.current) {
        isScratching.current = false;
        lastPoint.current = null;
        clearTimeout(timer);
        timer = setTimeout(checkPercentage, 80);
      }
    };
    window.addEventListener("mousemove", handleMove);
    window.addEventListener("mouseup", handleUp);
    window.addEventListener("touchmove", handleMove, { passive: false });
    window.addEventListener("touchend", handleUp);
    return () => {
      clearTimeout(timer);
      window.removeEventListener("mousemove", handleMove);
      window.removeEventListener("mouseup", handleUp);
      window.removeEventListener("touchmove", handleMove);
      window.removeEventListener("touchend", handleUp);
    };
  }, [brushSize, finishPercent]);

  return (
    <div className="scratch-control">
      <div
        className="scratch-surface"
        style={{
          width: `min(85vw, ${width}px, 38dvh)`,
          height: `min(85vw, ${height}px, 38dvh)`,
          userSelect: "none",
          WebkitUserSelect: "none",
          touchAction: "none",
        }}
      >
        <div className="absolute inset-0">{children}</div>
        <canvas
          ref={canvasRef}
          aria-label="Carte à gratter Beaufort. Le bouton ci-dessous permet aussi de découvrir le résultat."
          onMouseDown={handleDown}
          onTouchStart={(e) => { e.preventDefault(); handleDown(e); }}
          style={{
            position: "absolute",
            inset: 0,
            width: "100%",
            height: "100%",
            cursor: "crosshair",
            opacity: isComplete ? 0 : 1,
            transition: "opacity 0.5s ease-out",
            pointerEvents: isComplete ? "none" : "auto",
            touchAction: "none",
            WebkitTapHighlightColor: "transparent",
          }}
        />
      </div>
      <p className="scratch-hint" aria-live="polite">{isComplete ? "" : hasStarted ? "Trouve 3 symboles identiques." : "Gratte avec ton doigt ou ta souris."}</p>
      {!isComplete && <button type="button" className="text-button" onClick={finish}>Révéler sans gratter</button>}
    </div>
  );
};
