import { useEffect, useRef, useState } from "react";
import { useForm } from "react-hook-form";
import { IoLogoWhatsapp } from "react-icons/io";
import { IoAlertCircleOutline, IoChevronBack, IoCutOutline, IoGiftOutline, IoQrCodeOutline } from "react-icons/io5";
import { DEMO_MODE, REWARDS } from "./game.js";
import { cardUrl, loyaltyRequest, tokenFromUrl } from "./loyaltyApi.js";
import QrCode from "./QrCode.jsx";
import { Button, Input, ScratchCard, SymbolGrid, WinMessage } from "./ui.jsx";

const TOKEN_KEY = "beaufort-fidelite-v1";
const POLL_DELAY = 4000;
const POLL_MAX = 150; // dix minutes, puis au retour sur la page

const loadToken = () => {
  if (DEMO_MODE) return "";
  const linked = tokenFromUrl();
  if (linked) return linked;
  try { return localStorage.getItem(TOKEN_KEY) || ""; } catch { return ""; }
};
const storeToken = (token) => {
  if (DEMO_MODE) return;
  try {
    if (token) localStorage.setItem(TOKEN_KEY, token);
    else localStorage.removeItem(TOKEN_KEY);
  } catch { /* Le lien de la page garde la carte. */ }
};

// Code contenu dans le QR code affiché au salon.
const scannedCode = () => new URLSearchParams(window.location.search).get("c") || "";
// L’adresse de la page devient le lien privé de la carte : un favori ou un raccourci la rouvre.
const showInUrl = (token) => {
  if (!DEMO_MODE) window.history.replaceState(null, "", token ? cardUrl(token) : "/fidelite");
};
const scanUrl = (scanCode) => `${window.location.origin}/fidelite/coiffeur?${DEMO_MODE ? `demo=${DEMO_MODE}&` : ""}s=${scanCode}`;

const plural = (count, word) => `${count} ${word}${count > 1 ? "s" : ""}`;

function cardMessage({ stamps, cardSize, visitsBeforeDraw, pendingDraws, gift }) {
  if (pendingDraws.length) return "La tombola est ouverte. Gratte pour tenter de gagner un lot !";
  if (stamps >= cardSize) return `Carte pleine, bravo ! À ta prochaine visite : ${gift.toLowerCase()}.`;
  if (stamps >= visitsBeforeDraw) return "Ta prochaine coupe te fait jouer à la tombola.";
  return `Plus que ${plural(visitsBeforeDraw + 1 - stamps, "coupe")} avant de jouer à la tombola.`;
}

const LoyaltyCard = ({ card }) => (
  <section className="pass" aria-label="Ma carte de fidélité">
    <header className="pass-head">
      <img src="/logo-wide.png" alt="Le Beaufort Barbershop" />
      <p><span>Tampons</span><strong>{card.stamps}/{card.cardSize}</strong></p>
    </header>
    <div className="pass-strip">
      <ol className="stamp-grid" aria-label={`${plural(card.stamps, "coupe")} sur ${card.cardSize}`}>
        {Array.from({ length: card.cardSize }, (_, index) => {
          const number = index + 1;
          const filled = number <= card.stamps;
          return (
            <li key={number} aria-hidden="true" className={`stamp${filled ? " is-filled" : ""}${number === card.stamps ? " is-last" : ""}`}>
              {filled ? <IoCutOutline /> : number > card.visitsBeforeDraw ? <IoGiftOutline /> : number}
            </li>
          );
        })}
      </ol>
    </div>
    <dl className="pass-fields">
      <div><dt>Client</dt><dd>{card.name}</dd></div>
      <div><dt>À {card.cardSize} tampons</dt><dd>{card.gift}</dd></div>
    </dl>
    <div className="pass-qr">
      <QrCode text={scanUrl(card.scanCode)} label="QR code de ma carte, à montrer au coiffeur" />
      <p>À montrer après ta coupe</p>
    </div>
  </section>
);

function Loyalty() {
  const [token, setToken] = useState(loadToken);
  const [code, setCode] = useState(scannedCode);
  const [card, setCard] = useState(null);
  const [view, setView] = useState("join"); // join, card, draw, result
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [draw, setDraw] = useState(null); // { visitId, reward, code }
  const [drawFailed, setDrawFailed] = useState(false);
  const { register, handleSubmit, formState: { errors } } = useForm();
  const newTokenRef = useRef("");
  const revealRef = useRef(null);
  const busyRef = useRef(false);

  const run = async (task) => {
    if (busyRef.current) return;
    busyRef.current = true;
    setBusy(true);
    setError("");
    try { await task(); } catch (failure) {
      if (failure.code === "CARD_NOT_FOUND") { storeToken(""); showInUrl(""); setToken(""); setCard(null); setView("join"); }
      if (failure.code === "WRONG_QR" || failure.code === "ALREADY_JOINED") setCode("");
      setError(failure.message);
    }
    busyRef.current = false;
    setBusy(false);
  };

  const showCard = (result) => {
    storeToken(result.token);
    showInUrl(result.token);
    setToken(result.token);
    setCard(result);
    setView("card");
  };

  const join = (values) => run(async () => {
    // Le même identifiant est renvoyé tant que l’inscription n’est pas confirmée.
    newTokenRef.current ||= crypto.randomUUID();
    showCard(await loyaltyRequest({
      action: "join", token: newTokenRef.current, code,
      nomPrenom: values.fullName.trim(), contact: values.whatsapp.trim(), marketingConsent: Boolean(values.consent),
    }));
  });

  const openCard = () => run(async () => { showCard(await loyaltyRequest({ action: "card", token })); });

  // Déjà inscrit : la carte s’ouvre directement.
  const openRef = useRef(null);
  useEffect(() => { openRef.current = token ? openCard : null; });
  useEffect(() => {
    document.title = "Beaufort Barbershop — Ma carte de fidélité";
    const timer = setTimeout(() => openRef.current?.(), 0);
    return () => clearTimeout(timer);
  }, []);

  // Carte affichée : elle se met à jour seule quand le coiffeur la scanne.
  useEffect(() => {
    if (view !== "card" || DEMO_MODE) return;
    let stopped = false;
    let timer;
    let polls = 0;
    const check = async () => {
      clearTimeout(timer);
      if (document.visibilityState === "visible") {
        polls++;
        try {
          const result = await loyaltyRequest({ action: "card", token });
          if (!stopped) setCard(result);
        } catch { /* Nouvel essai au prochain passage. */ }
      }
      clearTimeout(timer);
      if (!stopped && polls < POLL_MAX) timer = setTimeout(check, POLL_DELAY);
    };
    const wake = () => { if (document.visibilityState === "visible") { polls = 0; check(); } };
    timer = setTimeout(check, POLL_DELAY);
    document.addEventListener("visibilitychange", wake);
    return () => { stopped = true; clearTimeout(timer); document.removeEventListener("visibilitychange", wake); };
  }, [view, token]);

  const openDraw = () => {
    revealRef.current = null;
    setDraw({ visitId: card.pendingDraws[0] });
    setDrawFailed(false);
    setError("");
    setView("draw");
  };

  const reveal = () => {
    if (!revealRef.current) {
      revealRef.current = loyaltyRequest({ action: "reveal", token, visitId: draw.visitId }).then((result) => {
        const reward = REWARDS.find((item) => item.id === result.rewardId);
        if (!reward) throw new Error("Résultat indisponible. Réessaie.");
        setCard(result);
        setDraw({ visitId: draw.visitId, code: result.codePromo, reward: reward.id ? reward : { ...reward, description: "Retente ta chance à ta prochaine coupe." } });
      });
      revealRef.current.catch(() => { revealRef.current = null; });
    }
    return revealRef.current;
  };

  const finishDraw = () => run(async () => {
    setDrawFailed(false);
    try { await reveal(); } catch (failure) { setDrawFailed(true); throw failure; }
    setView("result");
  });

  return (
    <div className="app-stage">
      <main className="app-shell" aria-label="Carte de fidélité Beaufort" aria-busy={busy}>
        {busy && (
          <div className="loading-overlay">
            <div className="loading-panel" role="status" aria-live="polite">
              <span className="loading-spinner" aria-hidden="true" />
              <h2>{view === "draw" ? "On prépare ton résultat…" : "On prépare ta carte…"}</h2>
              <p>Encore un instant.</p>
            </div>
          </div>
        )}
        <div className="flow-screen">
          {view !== "card" && (
            <header className="navigation-bar">
              <div className="navigation-row">
                <button type="button" className="back-button" disabled={view === "join" || busy} onClick={() => { setError(""); setView("card"); }}>
                  <IoChevronBack aria-hidden="true" /><span>Retour</span>
                </button>
                <span className="navigation-logo"><img src="/logo-wide.png" alt="Le Beaufort Barbershop" /></span>
              </div>
            </header>
          )}

          <div key={view} className={`flow-content${view === "card" ? " is-pass" : ""}`}>
            {error && <div role="alert" className="error-message"><IoAlertCircleOutline aria-hidden="true" /><p>{error}</p></div>}

            {view === "join" && !token && code && (
              <form onSubmit={handleSubmit(join)} className="flow-form">
                <div className="screen-heading">
                  <p className="section-label">Carte de fidélité</p>
                  <h1 className="screen-title">Crée ta carte.</h1>
                  <p className="screen-description">Une seule inscription. Ensuite, montre ta carte à chaque coupe pour gagner tes tampons.</p>
                </div>
                <div className="form-fields">
                  <Input label="Ton nom" type="text" autoComplete="name" placeholder="Ex : Yao Kouassi" maxLength={80} {...register("fullName", { required: "Ton nom est requis", validate: (value) => value.trim().length >= 2 || "Saisis ton nom" })} error={errors.fullName?.message} />
                  <Input label="Ton numéro WhatsApp" icon={<IoLogoWhatsapp />} type="tel" autoComplete="tel" placeholder="Ex : 07 00 00 00 00" {...register("whatsapp", { required: "Ton numéro est requis", validate: (value) => (/^\+?[0-9\s().-]+$/.test(value) && value.replace(/\D/g, "").length >= 10) || "Saisis un numéro à 10 chiffres" })} error={errors.whatsapp?.message} />
                  <label className="consent-row">
                    <input type="checkbox" {...register("consent")} />
                    <span>J’accepte de recevoir les actualités et offres du salon sur WhatsApp (facultatif).</span>
                  </label>
                </div>
                <div className="form-action">
                  <Button type="submit" disabled={busy}>Recevoir ma carte</Button>
                  <p className="footnote">Ton nom et ton numéro servent à tenir ta carte.</p>
                </div>
              </form>
            )}

            {view === "join" && (token || !code) && (
              <>
                <div className="result-heading">
                  <div className="result-symbol" aria-hidden="true"><IoQrCodeOutline /></div>
                  <p className="section-label">Ma carte de fidélité</p>
                  <h1 className="screen-title">{token ? "On ouvre ta carte." : "Scanne l’affiche du salon."}</h1>
                  <p className="screen-description">{token ? "Un instant…" : "Elle crée ta carte en quelques secondes. Tu en as déjà une ? Ton coiffeur peut te la rouvrir."}</p>
                </div>
                {token && error && <div className="form-action"><Button onClick={openCard} disabled={busy}>Réessayer</Button></div>}
              </>
            )}

            {view === "card" && card && (
              <>
                <LoyaltyCard card={card} />
                <p className="pass-message" role="status">{cardMessage(card)}</p>
                {card.prizes.length > 0 && (
                  <ul className="prize-list" aria-label="Mes lots à utiliser">
                    {card.prizes.map((prize) => (
                      <li key={prize.code}><span>Lot gagné</span><strong>{REWARDS.find((reward) => reward.id === prize.rewardId)?.title}</strong></li>
                    ))}
                  </ul>
                )}
                <div className="form-action">
                  {card.pendingDraws.length > 0
                    ? <Button onClick={openDraw}>Gratter ma carte</Button>
                    : DEMO_MODE
                      ? <Button onClick={() => run(async () => { showCard(await loyaltyRequest({ action: "demo-scan" })); })}>{card.stamps >= card.cardSize ? "Démo : recevoir le cadeau" : "Démo : le coiffeur scanne"}</Button>
                      : <p className="footnote">Garde cette page : dans le menu de ton navigateur, choisis « Ajouter à l’écran d’accueil ».</p>}
                </div>
              </>
            )}

            {view === "draw" && draw && (
              <>
                <div className="screen-heading">
                  <p className="section-label">Tombola</p>
                  <h1 className="screen-title">Gratte ta carte.</h1>
                </div>
                <div className="scratch-section">
                  <ScratchCard onStart={() => { reveal().catch(() => { /* affichée quand la carte est terminée */ }); }} onComplete={finishDraw}>
                    <div className="scratch-underlay">
                      {drawFailed && !busy
                        ? <><p className="scratch-error">Ton résultat est conservé.</p><Button onClick={finishDraw}>Afficher mon résultat</Button></>
                        : draw.reward ? <SymbolGrid key="result" isWin={draw.reward.id !== 0} /> : <SymbolGrid key="pending" />}
                    </div>
                  </ScratchCard>
                </div>
              </>
            )}

            {view === "result" && draw?.reward && (
              <>
                <WinMessage reward={draw.reward} promoCode={draw.code} />
                <div className="form-action"><Button onClick={() => setView("card")}>Voir ma carte</Button></div>
              </>
            )}
          </div>
        </div>
        {DEMO_MODE && <p className="demo-badge">Mode démo · rien n’est enregistré</p>}
      </main>
    </div>
  );
}

export default Loyalty;
