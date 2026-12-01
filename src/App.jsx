/*
THESIS: Un avis client qui se mérite : questionnaire court, carte à gratter, lot à réclamer.
OWN-WORLD: Noir profond du logo Beaufort, or métallique (#f6d878 → #e0b030 → #b8861b), blanc pour le texte, police système.
STORY: Donner son avis, charger sa carte, gratter 3 symboles, réclamer son lot avec un code.
FIRST VIEWPORT: Photo du salon plein écran, logo, grand titre, lots à gagner et bouton « Jouer maintenant ».
*/
import { useEffect, useRef, useState } from "react";
import { useForm } from "react-hook-form";
import { IoLogoWhatsapp } from "react-icons/io";
import { IoChevronBack, IoCheckmark, IoChevronForward, IoGiftOutline, IoCutOutline, IoHeartOutline, IoCopyOutline, IoAlertCircleOutline, IoStarOutline, IoDiamondOutline, IoFlameOutline, IoFlashOutline } from "react-icons/io5";

const PARTICIPATION_KEY = "beaufort-opening-participation-v2";

// Mettre VITE_WHATSAPP_CONFIRMATION=true quand l’envoi Twilio est actif, pour en informer le client avant.
const CONFIRMATION_NOTICE = import.meta.env.VITE_WHATSAPP_CONFIRMATION === "true";

const DEMO_MODE = (() => {
  try { return new URLSearchParams(window.location.search).get("demo"); } catch { return null; }
})();
let demoPlays = 0;

function loadParticipationId() {
  if (DEMO_MODE) return "";
  try { return localStorage.getItem(PARTICIPATION_KEY) || ""; } catch { return ""; }
}

// Simule l’API pour tester le jeu sans rien enregistrer.
async function demoRequest(payload) {
  await new Promise((resolve) => setTimeout(resolve, 450));
  if (payload.action === "save") return { ok: true, saved: true, revealed: false };
  if (payload.action === "profile") return { ok: true, saved: true, revealed: true, marketingConsent: Boolean(payload.marketingConsent) };
  if (payload.action === "reveal") {
    const isWin = DEMO_MODE === "win" || (DEMO_MODE !== "lose" && demoPlays++ % 2 === 0);
    const prizes = REWARDS.filter((reward) => reward.id !== 0);
    const reward = isWin ? prizes[Math.floor(Math.random() * prizes.length)] : REWARDS.find((item) => item.id === 0);
    return { ok: true, saved: true, revealed: true, rewardId: reward.id, codePromo: isWin ? "DEMO-" + Math.random().toString(36).slice(2, 6).toUpperCase() : "" };
  }
  return { ok: true, saved: false };
}

async function participationRequest(payload) {
  if (DEMO_MODE) return demoRequest(payload);
  const response = await fetch('/api/participation', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
    signal: AbortSignal.timeout(60000),
  });
  const result = await response.json();
  if (!response.ok || !result.ok) {
    throw new Error(result.message || "Impossible de joindre le salon. Réessaie dans un instant.");
  }
  return result;
}

const EMOJIS = [
  { value: 1, label: "😤", description: "Mou-mou, c'était pas ça" },
  { value: 2, label: "🙂", description: "Bon, ça peut aller" },
  { value: 3, label: "😎", description: "Frais p'tit-p'tit" },
  { value: 4, label: "🤩", description: "Très très propre !" },
  { value: 5, label: "🔥", description: "La coupe a parlé !" },
];

const REWARDS = [
  {
    id: 1,
    tier: "or",
    title: "Coupe gratuite",
    description: "La classe ne s'achète pas… mais aujourd'hui elle est gratuite !",
  },
  {
    id: 2,
    tier: "argent",
    title: "30% de réduction",
    description: "Boum ! -30% sur ta prochaine coupe !",
  },
  {
    id: 3,
    tier: "or",
    title: "Pigmentation offerte",
    description: "Glow-up activé ! Ta pigmentation est cadeau",
  },
  {
    id: 4,
    tier: "bronze",
    title: "20% de réduction",
    description: "Un boost pour ton style, un cadeau pour ton portefeuille",
  },
  {
    id: 5,
    tier: "bronze",
    title: "10% de réduction",
    description: "Un petit geste qui fait toujours plaisir",
  },
  {
    id: 0,
    title: "Pas de chance cette fois.",
    description: "Ton avis nous aide déjà beaucoup. Retente ta chance à ta prochaine visite.",
  },
];

const PRIZE_TIERS = ["or", "argent", "bronze"];
const GOLD_STOPS = ["#f6d878", "#e0b030", "#b8861b"];
const STEP_NAMES = ["Notes", "Source", "Âge", "Grattage"];
const WIN_SYMBOL = IoCutOutline;
const OTHER_SYMBOLS = [IoStarOutline, IoDiamondOutline, IoFlameOutline, IoHeartOutline, IoFlashOutline];

const shuffle = (items) => {
  for (let i = items.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [items[i], items[j]] = [items[j], items[i]];
  }
  return items;
};

// 9 cases : 3 ciseaux si gagné, sinon aucun symbole trois fois.
function buildSymbolGrid(isWin) {
  const pool = shuffle(isWin ? [...OTHER_SYMBOLS, ...OTHER_SYMBOLS] : [...OTHER_SYMBOLS, ...OTHER_SYMBOLS, WIN_SYMBOL, WIN_SYMBOL]);
  const cells = isWin ? [...pool.slice(0, 6), WIN_SYMBOL, WIN_SYMBOL, WIN_SYMBOL] : pool.slice(0, 9);
  return shuffle(cells).map((Glyph) => ({ Glyph, hit: isWin && Glyph === WIN_SYMBOL }));
}

const TOTAL_STEPS = STEP_NAMES.length;
const stepProgress = (step) => Math.min(((step - 2) / (TOTAL_STEPS - 1)) * 100, 100);
const PRIZES_BY_TIER = REWARDS.filter((reward) => reward.id !== 0).sort((a, b) => PRIZE_TIERS.indexOf(a.tier) - PRIZE_TIERS.indexOf(b.tier));


const RATING_CRITERIA = [
  { key: "coupe", label: "Ta coupe", description: "Le résultat te plaît ?" },
  { key: "accueil", label: "L’accueil", description: "Tu t’es senti bien accueilli ?" },
  { key: "attente", label: "Le temps d’attente", description: "L’attente avant ta coupe te convient ?" },
];
const DISCOVERY_SOURCES = ["WhatsApp", "Instagram", "Un ami / bouche-à-oreille", "En passant devant le salon", "Autre"];

const SALON_WHATSAPP = "22588405840";

const ShareResult = ({ reward, promoCode, firstName, contactSaved }) => {
  const [shareNotice, setShareNotice] = useState("");
  const url = new URL('/', window.location.origin).href;
  const text = 'J’ai tenté ma chance chez Le BeauFORT BarberShop ✂️ À toi de jouer !';
  const salonMessage = reward.id === 0
    ? 'Bonjour Le BeauFORT BarberShop, je viens de participer à votre jeu. Merci !'
    : `Bonjour Le BeauFORT BarberShop, c’est ${firstName}. J’ai gagné « ${reward.title} » avec le code ${promoCode}. Je vous le présente lors de ma prochaine visite. ✂️`;
  const shareElsewhere = async () => {
    setShareNotice("");
    try {
      if (navigator.share) {
        await navigator.share({ title: 'Le BeauFORT BarberShop', text, url });
      } else {
        await navigator.clipboard.writeText(text + '\n' + url);
        setShareNotice('Lien copié ! Colle-le dans le réseau de ton choix.');
      }
    } catch (error) {
      if (error.name !== 'AbortError') setShareNotice('Partage indisponible. Réessaie dans un instant.');
    }
  };
  return (
    <div className="result-share">
      {reward.id !== 0 && (
        <a className={`app-button button-secondary${contactSaved ? '' : ' is-disabled'}`} aria-disabled={!contactSaved} href={contactSaved ? 'https://wa.me/' + SALON_WHATSAPP + '?text=' + encodeURIComponent(salonMessage) : undefined} target="_blank" rel="noopener noreferrer" onClick={(event) => { if (!contactSaved) event.preventDefault(); }}>
          <IoLogoWhatsapp aria-hidden="true" /> Écrire au salon sur WhatsApp
        </a>
      )}
      <a className="app-button button-secondary" href={'https://wa.me/?text=' + encodeURIComponent(text + '\n' + url)} target="_blank" rel="noopener noreferrer">
        <IoLogoWhatsapp aria-hidden="true" /> Inviter un proche sur WhatsApp
      </a>
      <button type="button" className="text-button" onClick={shareElsewhere}>Partager ailleurs</button>
      {shareNotice && <p className="field-help" role="status" aria-live="polite">{shareNotice}</p>}
    </div>
  );
};

// --- Composants UI ---

const ProgressBar = ({ step }) => {
  const pct = stepProgress(step);
  return (
    <div className="progress-track" role="progressbar" aria-label="Progression du questionnaire" aria-valuemin={0} aria-valuemax={100} aria-valuenow={pct}>
      <div
        className="progress-fill"
        style={{ transform: `scaleX(${pct / 100})` }}
      />
    </div>
  );
};

const StepHeader = ({ step, onBack }) => (
  <header className="navigation-bar">
    <div className="navigation-row">
      <button
        type="button"
        onClick={onBack}
        disabled={!onBack}
        className="back-button"
        aria-label="Retour"
      >
        <IoChevronBack aria-hidden="true" />
        <span>Retour</span>
      </button>
      <span className="navigation-logo"><img src="/logo-wide.png" alt="Le Beaufort Barbershop" /></span>
      <span className="step-counter" role="img" aria-label={`Étape ${step - 1} sur ${TOTAL_STEPS}, carte chargée à ${Math.round(stepProgress(step))} %`}>
        <span className="charge-ring" style={{ "--p": `${stepProgress(step)}%` }}><span><IoGiftOutline /></span></span>
      </span>
    </div>
    <ProgressBar step={step} />
    <div className="step-names" aria-hidden="true">
      {STEP_NAMES.map((name, index) => <span key={name} className={index <= step - 2 ? "is-done" : ""}>{name}</span>)}
    </div>
  </header>
);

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

const RadioButton = ({ id, name, value, checked, onChange, label }) => (
  <label
    htmlFor={id}
    className={`choice-row ${checked ? "is-selected" : ""}`}
  >
    <input
      type="radio"
      id={id}
      name={name}
      value={value}
      checked={checked}
      onChange={onChange}
      className="choice-input"
    />
    <span>{label}</span>
    <span className="choice-check" aria-hidden="true">{checked && <IoCheckmark />}</span>
  </label>
);

const Input = ({ label, icon, error, ...props }) => (
  <div className="field">
    <label htmlFor={props.name} className="field-label">{label}</label>
    <div className={`input-surface ${error ? "has-error" : ""}`}>
      {icon && <span className="input-icon" aria-hidden="true">{icon}</span>}
      <input id={props.name} aria-invalid={Boolean(error)} aria-describedby={error ? `${props.name}-error` : undefined} {...props} />
    </div>
    {error && <span id={`${props.name}-error`} className="field-error">{error}</span>}
  </div>
);

const Textarea = ({ label, error, ...props }) => (
  <div className="field">
    <label htmlFor={props.name} className="field-label">{label || "Un mot pour nous ?"} <span className="optional-label">Facultatif</span></label>
    <textarea
      id={props.name}
      className={`textarea-surface ${error ? "has-error" : ""}`}
      aria-invalid={Boolean(error)}
      aria-describedby={error ? `${props.name}-error` : undefined}
      {...props}
    />
    {error && <span id={`${props.name}-error`} className="field-error">{error}</span>}
  </div>
);

const Button = ({ children, variant = "primary", ...props }) => (
  <button
    className={`app-button ${variant === "primary" ? "button-primary" : "button-secondary"}`}
    {...props}
  >
    <span>{children}</span>
    <IoChevronForward aria-hidden="true" />
  </button>
);

const EmojiRating = ({ value, onChange, error }) => (
  <div className="rating-control">
    <div className="rating-options">
      {EMOJIS.map((emoji) => (
        <button
          key={emoji.value}
          type="button"
          onClick={() => onChange(emoji.value)}
          className={`rating-option ${value === emoji.value ? "is-selected" : ""}`}
          title={`${emoji.value} sur 5`}
          aria-label={`${emoji.value} sur 5`}
          aria-pressed={value === emoji.value}
        >
          <span className="rating-emoji" aria-hidden="true">{emoji.label}</span>
          <span className="rating-number">{emoji.value}</span>
        </button>
      ))}
    </div>
    {error && (
      <span className="field-error">{error}</span>
    )}
  </div>
);

const PromoCodeCard = ({ code }) => {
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

const WinMessage = ({ reward, promoCode }) => {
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
const SymbolGrid = ({ isWin }) => {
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

const ScratchCard = ({ width = 300, height = 300, finishPercent = 40, onComplete, onStart, brushSize = 38, children }) => {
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


function App() {
  const [participationId, setParticipationId] = useState(loadParticipationId);
  const [checkingParticipation, setCheckingParticipation] = useState(() => Boolean(loadParticipationId()));
  const [busy, setBusy] = useState(false);
  const [requestError, setRequestError] = useState("");
  const [revealStarted, setRevealStarted] = useState(false);
  const savingRef = useRef(false);
  const [step, setStep] = useState(1);
  const [selectedGeneration, setSelectedGeneration] = useState("");
  const [ratings, setRatings] = useState({ coupe: null, accueil: null, attente: null });
  const [discoverySource, setDiscoverySource] = useState("");
  const [wonReward, setWonReward] = useState(null);
  const [scratchDone, setScratchDone] = useState(false);
  const [promoCode, setPromoCode] = useState("");

  const { register, handleSubmit, formState: { errors }, getValues, reset, setValue } = useForm();
  const [contactSaved, setContactSaved] = useState(false);
  const [resultPane, setResultPane] = useState("prize");
  const [confirmationSent, setConfirmationSent] = useState(false);
  const [marketingConsent, setMarketingConsent] = useState(false);

  const startNewGame = () => {
    if (savingRef.current || busy) return;
    const id = crypto.randomUUID();
    try { if (!DEMO_MODE) localStorage.setItem(PARTICIPATION_KEY, id); } catch { /* La nouvelle partie reste disponible en mémoire. */ }
    setParticipationId(id);
    reset();
    setSelectedGeneration("");
    setRatings({ coupe: null, accueil: null, attente: null });
    setDiscoverySource("");
    setWonReward(null);
    setPromoCode("");
    setContactSaved(false);
    setResultPane("prize");
    setConfirmationSent(false);
    setMarketingConsent(false);
    setValue('fullName', '');
    setValue('whatsapp', '');
    setScratchDone(false);
    setRevealStarted(false);
    revealRef.current = null;
    setRequestError("");
    setStep(1);
  };

  const restartFresh = () => {
    try { localStorage.removeItem(PARTICIPATION_KEY); } catch { /* Rien à effacer. */ }
    setParticipationId("");
    setRequestError("");
    setCheckingParticipation(false);
  };

  const goNext = () => setStep((s) => s + 1);
  const goBack = () => setStep((s) => Math.max(s - 1, 1));

  const generations = [
    { id: "-18", label: "Jeune (moins de 18 ans)", value: "Jeune (moins de 18 ans)" },
    { id: "1825", label: "Jeune Adulte (18 - 25 ans)", value: "Jeune Adulte (18 - 25 ans)" },
    { id: "2640", label: "Adulte (26 - 40 ans)", value: "Adulte (26 - 40 ans)" },
    { id: "4155", label: "Adulte Mature (41 - 55 ans)", value: "Adulte Mature (41 - 55 ans)" },
  ];

  useEffect(() => {
    const id = loadParticipationId();
    if (!id) return;
    let cancelled = false;
    participationRequest({ action: 'status', participationId: id }).then((result) => {
      if (cancelled) return;
      if (result.saved) {
        setStep(5);
        if (result.revealed) {
          setWonReward(REWARDS.find((reward) => reward.id === result.rewardId));
          setPromoCode(result.codePromo || "");
          setScratchDone(true);
          setValue('fullName', result.nomPrenom || '');
          setValue('whatsapp', result.contact || '');
          setContactSaved(Boolean(result.nomPrenom && result.contact));
          if (result.nomPrenom && result.contact) setResultPane("share");
          setMarketingConsent(Boolean(result.marketingConsent));
        }
      }
      setCheckingParticipation(false);
    }).catch((error) => {
      if (!cancelled) setRequestError(error.message);
    });
    return () => { cancelled = true; };
  }, [setValue]);

  const revealRef = useRef(null);

  const startReveal = () => {
    if (!revealRef.current) {
      revealRef.current = participationRequest({ action: 'reveal', participationId }).then((result) => {
        const reward = REWARDS.find((item) => item.id === result.rewardId);
        if (!reward) throw new Error("Résultat indisponible. Réessaie.");
        setWonReward(reward);
        setPromoCode(result.codePromo || "");
      });
      revealRef.current.catch(() => { revealRef.current = null; });
    }
    return revealRef.current;
  };

  const handleScratchStart = () => {
    startReveal().catch(() => { /* l’erreur est affichée quand la carte est terminée */ });
  };

  const handleScratchComplete = async () => {
    if (savingRef.current) return;
    savingRef.current = true;
    setRevealStarted(true);
    setBusy(true);
    setRequestError("");
    try {
      await startReveal();
      setScratchDone(true);
    } catch (error) {
      setRequestError(error.message);
    } finally {
      savingRef.current = false;
      setBusy(false);
    }
  };

  const saveFeedback = async (age = selectedGeneration) => {
    if (!discoverySource || savingRef.current) return;
    savingRef.current = true;
    setBusy(true);
    setRequestError("");
    const id = participationId || crypto.randomUUID();
    setParticipationId(id);
    try { if (!DEMO_MODE) localStorage.setItem(PARTICIPATION_KEY, id); } catch { /* Sheets conserve chaque partie par identifiant. */ }

    const payload = {
      action: 'save',
      participationId: id,
      nomPrenom: "",
      contact: "",
      trancheAge: age,
      noteEmoji: EMOJIS.find((e) => e.value === ratings.coupe)?.label ?? "",
      noteCoupe: ratings.coupe,
      noteAccueil: ratings.accueil,
      noteAttente: ratings.attente,
      sourceDecouverte: discoverySource,
      avis: getValues("feedback") ?? "",
    };

    try {
      const result = await participationRequest(payload);
      if (!result.saved) throw new Error("Ton avis n’a pas pu être enregistré. Réessaie.");
      setStep(5);
      if (result.revealed) {
        setWonReward(REWARDS.find((item) => item.id === result.rewardId));
        setPromoCode(result.codePromo || "");
        setScratchDone(true);
        setValue('fullName', result.nomPrenom || '');
        setValue('whatsapp', result.contact || '');
        setContactSaved(Boolean(result.nomPrenom && result.contact));
        setMarketingConsent(Boolean(result.marketingConsent));
      }
    } catch (error) {
      setRequestError(error.message);
    } finally {
      savingRef.current = false;
      setBusy(false);
    }
  };

  const savePlayerProfile = async (values) => {
    if (savingRef.current || !participationId) return;
    savingRef.current = true;
    setBusy(true);
    setRequestError("");
    try {
      const result = await participationRequest({
        action: 'profile', participationId,
        nomPrenom: values.fullName.trim(), contact: values.whatsapp.trim(),
        marketingConsent,
      });
      if (!result.saved || !result.revealed) throw new Error("Tes coordonnées n’ont pas pu être associées à ton résultat.");
      setContactSaved(true);
      setConfirmationSent(result.confirmation === "sent");
      setResultPane("share");
      setMarketingConsent(Boolean(result.marketingConsent));
    } catch (error) {
      setRequestError(error.message);
    } finally {
      savingRef.current = false;
      setBusy(false);
    }
  };

  return (
    <div className="app-stage">
      <main className="app-shell" aria-label="Satisfaction client Beaufort" aria-busy={busy}>
        {busy && (
          <div className="loading-overlay">
            <div className="loading-panel" role="status" aria-live="polite" aria-atomic="true">
              <span className="loading-spinner" aria-hidden="true" />
              <h2>{step === 5 ? "On prépare ton résultat…" : "On enregistre ton avis…"}</h2>
              <p>{step === 5 ? "Encore un instant pour découvrir ta surprise." : "Encore un instant, ta carte arrive."}</p>
            </div>
          </div>
        )}

        {/* Étape 1 — Accueil */}
        {checkingParticipation ? (
          <div className="connection-state" role="status">
            <div className="loading-placeholder" aria-hidden="true"><span /><span /><span /></div>
            <p>{requestError || "On retrouve ta participation…"}</p>
            {requestError && (
              <>
                <Button onClick={() => window.location.reload()}>Réessayer</Button>
                <Button variant="secondary" onClick={restartFresh}>Recommencer</Button>
              </>
            )}
          </div>
        ) : step === 1 && (
          <div className="welcome-screen">
            <div className="welcome-photo"><img className="salon-photo" src="/banner.jpg" alt="Une coupe au barbershop" fetchPriority="high" /></div>
            <div className="welcome-shade" aria-hidden="true" />
            <header className="welcome-logo"><img src="/logo-wide.png" alt="Le Beaufort Barbershop" /></header>
            <div className="welcome-body">
              <div className="welcome-heading">
                <h1>Prêt à tenter<br />ta chance ?</h1>
                <p className="screen-description">Donne ton avis en une minute, puis gratte ta carte pour tenter de gagner un lot.</p>
              </div>
              <ul className="prize-strip" aria-label="Lots à gagner">
                {PRIZE_TIERS.map((tier) => (
                  <li key={tier} className="prize-chip">
                    <span className={`tier tier-${tier}`}>{tier.toUpperCase()}</span>
                    {PRIZES_BY_TIER.filter((reward) => reward.tier === tier).map((reward) => <strong key={reward.id}>{reward.title}</strong>)}
                  </li>
                ))}
              </ul>
            </div>
            <div className="welcome-action">
              <Button onClick={goNext}>Jouer maintenant</Button>
              <p className="footnote">Tu peux participer plusieurs fois. Si tu gagnes, ton nom complet et ton WhatsApp seront demandés pour réclamer ton cadeau.</p>
            </div>
          </div>
        )}

        {/* Étapes 2–6 */}
        {!checkingParticipation && step >= 2 && step <= 5 && (
          <div className="flow-screen">
            <StepHeader step={step} onBack={step === 5 || busy ? undefined : goBack} />

            <div key={step} className="flow-content">
              {requestError && <div role="alert" className="error-message"><IoAlertCircleOutline aria-hidden="true" /><p>{requestError}</p></div>}

              {/* Étape 4 — Tranche d’âge facultative */}
              {step === 4 && (
                <>
                  <div className="screen-heading">
                    <p className="section-label">Un peu de toi</p>
                    <h1 className="screen-title">Ta tranche d’âge.</h1>
                    <p className="screen-description">Facultatif, pour mieux connaître nos clients.</p>
                  </div>
                  <form
                    onSubmit={(e) => { e.preventDefault(); saveFeedback(); }}
                    className="flow-form"
                  >
                    <div className="grouped-list" role="group" aria-label="Tranche d’âge">
                      {generations.map((g) => (
                        <RadioButton
                          key={g.id}
                          id={g.id}
                          name="generation"
                          value={g.value}
                          label={g.label}
                          checked={selectedGeneration === g.value}
                          onChange={(e) => setSelectedGeneration(e.target.value)}
                        />
                      ))}
                    </div>
                    <div className="form-action">
                      <Button type="submit" disabled={busy}>{busy ? "Enregistrement…" : "Enregistrer mon avis et jouer"}</Button>
                      <button type="button" className="text-button" disabled={busy} onClick={() => { setSelectedGeneration(""); saveFeedback(""); }}>Je préfère ne pas répondre</button>
                    </div>
                  </form>
                </>
              )}

              {/* Étape 2 — Avis en premier */}
              {step === 2 && (
                <>
                  <div className="screen-heading">
                    <p className="section-label">Ton expérience</p>
                    <h1 className="screen-title">C’était comment ?</h1>
                  </div>
                  <form
                    onSubmit={(e) => { e.preventDefault(); if (RATING_CRITERIA.every(({ key }) => ratings[key])) goNext(); }}
                    className="flow-form"
                  >
                    <div className="ratings-group">
                    {RATING_CRITERIA.map(({ key, label, description }) => (
                      <fieldset key={key} className="rating-fieldset">
                        <legend className="rating-label">{label}</legend>
                        <p className="rating-description">{description}</p>
                        <EmojiRating
                          value={ratings[key]}
                          onChange={(value) => setRatings((previous) => ({ ...previous, [key]: value }))}
                        />
                      </fieldset>
                    ))}
                    </div>
                    <div className="form-action">
                      <Button type="submit" disabled={!RATING_CRITERIA.every(({ key }) => ratings[key])}>Continuer</Button>
                    </div>
                  </form>
                </>
              )}

              {/* Étape 3 — Feedback */}
              {step === 3 && (
                <>
                  <div className="screen-heading">
                    <p className="section-label">Un dernier mot</p>
                    <h1 className="screen-title">On t’écoute.</h1>
                  </div>
                  <form onSubmit={(e) => { e.preventDefault(); if (discoverySource) goNext(); }} className="flow-form">
                    <div className="form-fields">
                    <fieldset className="discovery-fieldset">
                      <legend className="field-label">Comment as-tu connu Beaufort ?</legend>
                      <div className="grouped-list chips">
                      {DISCOVERY_SOURCES.map((source, index) => (
                        <RadioButton
                          key={source}
                          id={`discovery-${index}`}
                          name="discovery"
                          value={source}
                          label={source}
                          checked={discoverySource === source}
                          onChange={(e) => setDiscoverySource(e.target.value)}
                        />
                      ))}
                      </div>
                    </fieldset>
                    <Textarea
                      placeholder="Ce que tu as aimé, une idée, une petite chose à améliorer…"
                      maxLength={5000}
                      {...register("feedback")}
                    />
                    </div>
                    <div className="form-action">
                      <Button type="submit" disabled={!discoverySource}>Continuer</Button>
                    </div>
                  </form>
                </>
              )}

              {/* Étape 5 — Carte à gratter */}
              {step === 5 && (
                <>
                  {!scratchDone && !revealStarted && (
                    <div className="screen-heading">
                      <p className="saved-label"><IoCheckmark aria-hidden="true" /> Ton avis est enregistré</p>
                      <h1 className="screen-title">Gratte ta carte.</h1>
                    </div>
                  )}
                  {!scratchDone ? (
                    <div className="scratch-section">
                      <ScratchCard
                        width={300}
                        height={300}
                        finishPercent={40}
                        onStart={handleScratchStart}
                        onComplete={handleScratchComplete}
                      >
                        <div className="scratch-underlay">
                          {revealStarted && !busy ? (
                            <>
                              <p className="scratch-error">{requestError || "Ton résultat est conservé."}</p>
                              <Button onClick={handleScratchComplete}>Afficher mon résultat</Button>
                            </>
                          ) : wonReward ? (
                            <SymbolGrid key="result" isWin={wonReward.id !== 0} />
                          ) : (
                            <SymbolGrid key="pending" />
                          )}
                        </div>
                      </ScratchCard>
                    </div>
                  ) : (
                    wonReward && (
                      resultPane === "prize" ? (
                        <>
                          <WinMessage reward={wonReward} promoCode={promoCode} />
                          <div className="form-action">
                            {wonReward.id !== 0 ? (
                              <Button onClick={() => setResultPane("contact")}>Réclamer mon cadeau</Button>
                            ) : (
                              <>
                                <Button onClick={startNewGame} disabled={busy}>Rejouer</Button>
                                <button type="button" className="text-button" onClick={() => setResultPane("contact")}>Laisser mes coordonnées (facultatif)</button>
                              </>
                            )}
                          </div>
                        </>
                      ) : resultPane === "contact" ? (
                        <form onSubmit={handleSubmit(savePlayerProfile)} className="flow-form">
                          <div className="screen-heading">
                            <p className="section-label">{wonReward.id !== 0 ? "Réclamer mon cadeau" : "Garder le contact (facultatif)"}</p>
                            <h1 className="screen-title">Tes coordonnées.</h1>
                            <p className="screen-description">{wonReward.id !== 0 ? "Pour associer ton cadeau à ton identité et le réclamer au salon." + (CONFIRMATION_NOTICE ? " Ton code te sera aussi envoyé sur WhatsApp." : "") : "Si tu veux que le salon puisse te recontacter."}</p>
                          </div>
                          <div className="form-fields">
                            <Input label="Nom et prénom" type="text" autoComplete="name" placeholder="Ex : Yao Kouassi" {...register("fullName", { required: "Ton nom et ton prénom sont requis", validate: (value) => value.trim().split(/\s+/).length >= 2 || "Saisis ton nom et ton prénom" })} error={errors.fullName?.message} />
                            <Input label="Numéro WhatsApp" icon={<IoLogoWhatsapp />} type="tel" autoComplete="tel" placeholder="Ex : +225 05 05 05 05 05" {...register("whatsapp", { required: "Ton numéro WhatsApp est requis", validate: (value) => /^\+?[0-9\s\-()]+$/.test(value) && value.replace(/\D/g, '').length >= 8 && value.replace(/\D/g, '').length <= 15 || "Numéro invalide" })} error={errors.whatsapp?.message} />
                            <label className="consent-row">
                              <input type="checkbox" checked={marketingConsent} onChange={(event) => setMarketingConsent(event.target.checked)} />
                              <span>J’accepte de recevoir les actualités et offres du salon sur WhatsApp (facultatif).</span>
                            </label>
                          </div>
                          <div className="form-action">
                            <Button type="submit" disabled={busy}>{busy ? "Enregistrement…" : contactSaved ? "Mettre à jour mes coordonnées" : "Enregistrer mes coordonnées"}</Button>
                            <button type="button" className="text-button" disabled={busy} onClick={() => setResultPane(contactSaved ? "share" : "prize")}>Retour</button>
                          </div>
                        </form>
                      ) : (
                        <>
                          <div className="screen-heading">
                            <p className="section-label">{wonReward.id !== 0 ? "Cadeau associé" : "Merci !"}</p>
                            <h1 className="screen-title">C’est noté{getValues("fullName") ? `, ${getValues("fullName").trim().split(/\s+/)[0]}` : ""}.</h1>
                            <p className="screen-description">{[confirmationSent && "Ton code vient d’être envoyé sur WhatsApp.", marketingConsent ? "Ton accord pour recevoir des actualités est enregistré." : "Tu ne recevras pas de messages promotionnels."].filter(Boolean).join(" ")}</p>
                          </div>
                          <ShareResult reward={wonReward} promoCode={promoCode} firstName={getValues("fullName")} contactSaved={contactSaved} />
                          <div className="form-action">
                            <Button onClick={startNewGame} disabled={busy}>Rejouer</Button>
                            <button type="button" className="text-button" onClick={() => setResultPane("contact")}>Modifier mes coordonnées</button>
                          </div>
                        </>
                      )
                    )
                  )}
                </>
              )}

            </div>
          </div>
        )}

        {DEMO_MODE && <p className="demo-badge">Mode démo · rien n’est enregistré</p>}
      </main>
    </div>
  );
}

export default App;
