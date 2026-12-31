import { useEffect, useRef, useState } from "react";
import { useForm } from "react-hook-form";
import { IoLogoWhatsapp } from "react-icons/io";
import { IoAlertCircleOutline, IoChevronBack, IoCutOutline, IoGiftOutline, IoHourglassOutline, IoQrCodeOutline } from "react-icons/io5";
import { DEMO_MODE, REWARDS } from "./game.js";
import { loyaltyRequest } from "./loyaltyApi.js";
import { Button, Input, ScratchCard, SymbolGrid, WinMessage } from "./ui.jsx";

const TOKEN_KEY = "beaufort-fidelite-v1";
const POLL_DELAY = 4000;
const POLL_LIMIT = 15 * 60000;

const loadToken = () => {
  if (DEMO_MODE) return "";
  try { return localStorage.getItem(TOKEN_KEY) || ""; } catch { return ""; }
};
const storeToken = (token) => {
  if (DEMO_MODE) return;
  try {
    if (token) localStorage.setItem(TOKEN_KEY, token);
    else localStorage.removeItem(TOKEN_KEY);
  } catch { /* La carte se retrouve avec le numéro. */ }
};

// Code contenu dans le QR code affiché au salon.
const scannedCode = () => new URLSearchParams(window.location.search).get("c") || "";
const forgetCode = () => {
  const url = new URL(window.location.href);
  url.searchParams.delete("c");
  window.history.replaceState(null, "", url);
};

const plural = (count, word) => `${count} ${word}${count > 1 ? "s" : ""}`;

function cardMessage(card) {
  const { stamps, cardSize, visitsBeforeDraw, pendingDraws } = card;
  if (pendingDraws.length) return "La tombola est ouverte : gratte ta carte pour tenter de gagner un lot.";
  if (stamps >= cardSize) return "Ta carte est pleine, bravo ! Une nouvelle commence à ta prochaine coupe.";
  if (stamps >= visitsBeforeDraw) return "Ta prochaine coupe te donne droit à la tombola.";
  return `Encore ${plural(visitsBeforeDraw - stamps, "coupe")}, puis tu joues à la tombola dès la suivante.`;
}

const StampCard = ({ card }) => (
  <div className="stamp-card">
    <div className="stamp-card-head"><strong>Carte n° {card.cardNumber}</strong><span>{card.stamps} / {card.cardSize}</span></div>
    <ol className="stamp-grid" aria-label={`${plural(card.stamps, "coupe")} sur ${card.cardSize}`}>
      {Array.from({ length: card.cardSize }, (_, index) => {
        const number = index + 1;
        const filled = number <= card.stamps;
        const draw = number > card.visitsBeforeDraw;
        return (
          <li key={number} aria-hidden="true" className={`stamp${filled ? " is-filled" : ""}${draw ? " is-draw" : ""}${number === card.stamps ? " is-last" : ""}`}>
            {filled ? <IoCutOutline /> : draw ? <IoGiftOutline /> : number}
          </li>
        );
      })}
    </ol>
    <p className="footnote"><IoGiftOutline aria-hidden="true" /> Tombola à chaque coupe dès la {card.visitsBeforeDraw + 1}e</p>
  </div>
);

function Loyalty() {
  const [token, setToken] = useState(loadToken);
  const [code, setCode] = useState(scannedCode);
  const [card, setCard] = useState(null);
  const [view, setView] = useState("checkin"); // checkin, waiting, card, draw, result
  const [notice, setNotice] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [draw, setDraw] = useState(null); // { visitId, reward, code }
  const [drawFailed, setDrawFailed] = useState(false);
  const { register, handleSubmit, formState: { errors } } = useForm();
  const visitIdRef = useRef("");
  const revealRef = useRef(null);
  const busyRef = useRef(false);

  const run = async (task) => {
    if (busyRef.current) return;
    busyRef.current = true;
    setBusy(true);
    setError("");
    try { await task(); } catch (failure) {
      if (failure.code === "CARD_NOT_FOUND") { storeToken(""); setToken(""); setCard(null); setView("checkin"); }
      if (failure.code === "WRONG_QR") { setCode(""); forgetCode(); }
      setError(failure.message);
    }
    busyRef.current = false;
    setBusy(false);
  };

  const showCard = (result, message = "") => {
    storeToken(result.token);
    setToken(result.token);
    setCard(result);
    setNotice(result.today === "refused" ? "Le salon n’a pas validé ta dernière demande. Parle à ton coiffeur, puis scanne à nouveau." : message);
    setView(result.today === "waiting" ? "waiting" : "card");
  };

  const checkIn = (values) => run(async () => {
    // Le même identifiant est renvoyé tant que la demande n’est pas enregistrée.
    visitIdRef.current ||= crypto.randomUUID();
    const result = await loyaltyRequest({
      action: "visit", visitId: visitIdRef.current, code,
      ...(token ? { token } : { nomPrenom: values.fullName.trim(), contact: values.whatsapp.trim(), marketingConsent: Boolean(values.consent) }),
    });
    visitIdRef.current = "";
    setCode("");
    forgetCode();
    showCard(result, result.today === "validated" ? "Ta coupe du jour est déjà comptée. Reviens à ta prochaine coupe !" : "");
  });

  const openCard = () => run(async () => { showCard(await loyaltyRequest({ action: "card", token })); });

  // Téléphone déjà connu : la demande part toute seule après le scan, sinon la carte s’ouvre.
  const openRef = useRef(null);
  useEffect(() => { openRef.current = token ? (code ? checkIn : openCard) : null; });
  useEffect(() => {
    document.title = "Beaufort Barbershop — Ma carte de fidélité";
    const timer = setTimeout(() => openRef.current?.(), 0);
    return () => clearTimeout(timer);
  }, []);

  // En attente : la carte s’ouvre seule dès que le coiffeur a répondu.
  const showCardRef = useRef(null);
  useEffect(() => { showCardRef.current = showCard; });
  useEffect(() => {
    if (view !== "waiting" || DEMO_MODE) return;
    let stopped = false;
    let timer;
    const started = Date.now();
    const check = async () => {
      if (document.visibilityState === "visible") {
        try {
          const result = await loyaltyRequest({ action: "card", token });
          if (!stopped && result.today !== "waiting") { showCardRef.current(result); return; }
        } catch { /* Nouvel essai au prochain passage. */ }
      }
      if (!stopped && Date.now() - started < POLL_LIMIT) timer = setTimeout(check, POLL_DELAY);
    };
    timer = setTimeout(check, POLL_DELAY);
    return () => { stopped = true; clearTimeout(timer); };
  }, [view, token]);

  const openDraw = () => {
    setNotice("");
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
              <h2>{view === "draw" ? "On prépare ton résultat…" : "On retrouve ta carte…"}</h2>
              <p>Encore un instant.</p>
            </div>
          </div>
        )}
        <div className="flow-screen">
          <header className="navigation-bar">
            <div className="navigation-row">
              <button type="button" className="back-button" disabled={!["draw", "result"].includes(view) || busy} onClick={() => { setError(""); setView("card"); }}>
                <IoChevronBack aria-hidden="true" /><span>Retour</span>
              </button>
              <span className="navigation-logo"><img src="/logo-wide.png" alt="Le Beaufort Barbershop" /></span>
            </div>
          </header>

          <div key={view} className="flow-content">
            {error && <div role="alert" className="error-message"><IoAlertCircleOutline aria-hidden="true" /><p>{error}</p></div>}

            {view === "checkin" && !token && code && (
              <form onSubmit={handleSubmit(checkIn)} className="flow-form">
                <div className="screen-heading">
                  <p className="section-label">Première visite</p>
                  <h1 className="screen-title">Crée ta carte.</h1>
                  <p className="screen-description">Chaque coupe remplit une case. Dès la 5e, tu joues à la tombola. La prochaine fois, il suffira de scanner.</p>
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
                  <Button type="submit" disabled={busy}>Faire valider ma coupe</Button>
                  <p className="footnote">Ton nom et ton numéro servent à tenir ta carte.</p>
                </div>
              </form>
            )}

            {view === "checkin" && (token || !code) && (
              <>
                <div className="result-heading">
                  <div className="result-symbol" aria-hidden="true"><IoQrCodeOutline /></div>
                  <p className="section-label">Ma carte de fidélité</p>
                  <h1 className="screen-title">{token && code ? (error ? "Demande pas encore envoyée." : "On prévient ton coiffeur.") : "Scanne le QR code du salon."}</h1>
                  <p className="screen-description">{token && code ? (error ? "Tu peux réessayer." : "Un instant…") : "Après ta coupe, ouvre l’appareil photo et vise l’affiche du salon."}</p>
                </div>
                {token && (
                  <div className="form-action">
                    {code && <Button onClick={checkIn} disabled={busy}>Faire valider ma coupe</Button>}
                    <button type="button" className="text-button" disabled={busy} onClick={openCard}>Voir ma carte</button>
                  </div>
                )}
              </>
            )}

            {view === "waiting" && card && (
              <>
                <div className="result-heading">
                  <div className="result-symbol" aria-hidden="true"><IoHourglassOutline /></div>
                  <p className="section-label">Demande envoyée</p>
                  <h1 className="screen-title">Montre cet écran à ton coiffeur, {card.firstName}.</h1>
                  <p className="screen-description" role="status">Il valide ta coupe depuis son téléphone, puis ta carte s’ouvre ici toute seule.</p>
                </div>
                <div className="form-action">
                  {DEMO_MODE
                    ? <Button onClick={() => run(async () => { showCard(await loyaltyRequest({ action: "demo-approve" })); })}>Démo : le coiffeur valide</Button>
                    : <button type="button" className="text-button" disabled={busy} onClick={openCard}>Vérifier maintenant</button>}
                </div>
              </>
            )}

            {view === "card" && card && (
              <>
                <div className="screen-heading">
                  <p className="section-label">Ma carte de fidélité</p>
                  <h1 className="screen-title">{card.pendingDraws.length ? "À toi de jouer" : "Ta carte"}, {card.firstName}.</h1>
                  <p className="screen-description">{cardMessage(card)}</p>
                </div>
                <StampCard card={card} />
                {notice && <p className="card-notice" role="status">{notice}</p>}
                {card.prizes.length > 0 && (
                  <ul className="prize-list" aria-label="Mes lots à utiliser">
                    {card.prizes.map((prize) => (
                      <li key={prize.code}><span>{REWARDS.find((reward) => reward.id === prize.rewardId)?.title}</span><strong>{prize.code}</strong></li>
                    ))}
                  </ul>
                )}
                <div className="form-action">
                  {card.pendingDraws.length > 0 && <Button onClick={openDraw}>Gratter ma carte</Button>}
                  {DEMO_MODE && !card.pendingDraws.length && <Button onClick={() => checkIn({})}>Démo : scanner à la coupe suivante</Button>}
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
