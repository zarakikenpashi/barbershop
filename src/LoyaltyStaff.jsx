import { lazy, Suspense, useEffect, useRef, useState } from "react";
import { IoAlertCircleOutline, IoCheckmark, IoChevronBack, IoCutOutline } from "react-icons/io5";
import { DEMO_MODE } from "./game.js";
import { cardUrl, loyaltyRequest } from "./loyaltyApi.js";
import QrCode from "./QrCode.jsx";
import { Button, Input } from "./ui.jsx";

const CardScanner = lazy(() => import("./CardScanner.jsx"));
const CODE_KEY = "beaufort-fidelite-coiffeur";

const loadCode = () => {
  if (DEMO_MODE) return "demo";
  try { return localStorage.getItem(CODE_KEY) || ""; } catch { return ""; }
};
const storeCode = (code) => {
  if (DEMO_MODE) return;
  try {
    if (code) localStorage.setItem(CODE_KEY, code);
    else localStorage.removeItem(CODE_KEY);
  } catch { /* Le code sera redemandé. */ }
};

// Identifiant de carte contenu dans un QR code du salon, ou "" si c’est un autre QR code.
const cardIdFrom = (text) => {
  try { return new URL(text, window.location.origin).searchParams.get("s") || ""; } catch { return ""; }
};

function LoyaltyStaff() {
  const [staffCode, setStaffCode] = useState(loadCode);
  const [draft, setDraft] = useState("");
  const [home, setHome] = useState(null); // { staff, clients, cutsToday }
  const [view, setView] = useState("home"); // home, scan, client, link
  const [client, setClient] = useState(null);
  const [link, setLink] = useState("");
  const [query, setQuery] = useState("");
  const [results, setResults] = useState(null);
  const [done, setDone] = useState("");
  const [askAgain, setAskAgain] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const busyRef = useRef(false);
  const visitIdRef = useRef("");

  const run = async (task) => {
    if (busyRef.current) return;
    busyRef.current = true;
    setBusy(true);
    setError("");
    setDone("");
    try { await task(); } catch (failure) {
      if (failure.code === "WRONG_STAFF_CODE") { storeCode(""); setStaffCode(""); setView("home"); }
      setError(failure.message);
    }
    busyRef.current = false;
    setBusy(false);
  };

  const loadHome = (code) => run(async () => {
    setHome(await loyaltyRequest({ action: "staff", staffCode: code }));
    storeCode(code);
    setStaffCode(code);
    setDraft("");
  });

  const showClient = (value) => {
    visitIdRef.current = "";
    setAskAgain(false);
    setClient(value);
    setView("client");
  };

  const openClient = (id, code = staffCode) => run(async () => {
    setView("home");
    showClient((await loyaltyRequest({ action: "client", staffCode: code, id })).client);
  });

  const handleScan = (text) => {
    const id = cardIdFrom(text);
    if (id) openClient(id);
    else { setView("home"); setError("Ce QR code n’est pas une carte du salon."); }
  };

  const goHome = () => { setError(""); setDone(""); setResults(null); setQuery(""); setView("home"); loadHome(staffCode); };

  const act = (action, message, extra = {}) => run(async () => {
    // Le même identifiant est renvoyé tant que l’action n’est pas confirmée.
    visitIdRef.current ||= crypto.randomUUID();
    try {
      const result = await loyaltyRequest({ action, staffCode, id: client.id, visitId: visitIdRef.current, ...extra });
      showClient(result.client);
      setDone(message);
    } catch (failure) {
      if (failure.code !== "ALREADY_TODAY") throw failure;
      setAskAgain(true);
    }
  });

  const search = (event) => {
    event.preventDefault();
    run(async () => { setResults((await loyaltyRequest({ action: "search", staffCode, query })).results); });
  };

  // Carte scannée avec l’appareil photo du téléphone : elle s’ouvre directement.
  const startRef = useRef(null);
  useEffect(() => {
    startRef.current = () => {
      if (!staffCode) return;
      const id = cardIdFrom(window.location.href);
      if (id) {
        window.history.replaceState(null, "", "/fidelite/coiffeur");
        openClient(id);
      } else loadHome(staffCode);
    };
  });
  useEffect(() => {
    document.title = "Beaufort Barbershop — Espace coiffeur";
    const timer = setTimeout(() => startRef.current?.(), 0);
    return () => clearTimeout(timer);
  }, []);

  const signIn = (event) => {
    event.preventDefault();
    const id = cardIdFrom(window.location.href);
    loadHome(draft.trim()).then(() => {
      if (!id || !loadCode()) return;
      window.history.replaceState(null, "", "/fidelite/coiffeur");
      openClient(id, loadCode());
    });
  };

  const full = client && client.stamps >= client.cardSize;

  return (
    <div className="app-stage">
      <main className="app-shell" aria-label="Espace coiffeur Beaufort" aria-busy={busy}>
        <div className="flow-screen">
          <header className="navigation-bar">
            <div className="navigation-row">
              <button type="button" className="back-button" disabled={view === "home" || busy} onClick={goHome}><IoChevronBack aria-hidden="true" /><span>Retour</span></button>
              <span className="navigation-logo"><img src="/logo-wide.png" alt="Le Beaufort Barbershop" /></span>
            </div>
          </header>
          <div key={view} className="flow-content">
            {error && <div role="alert" className="error-message"><IoAlertCircleOutline aria-hidden="true" /><p>{error}</p></div>}
            {done && <p className="staff-done" role="status"><IoCheckmark aria-hidden="true" /> {done}</p>}

            {!staffCode && (
              <form onSubmit={signIn} className="flow-form">
                <div className="screen-heading">
                  <p className="section-label">Espace coiffeur</p>
                  <h1 className="screen-title">Entre ton code.</h1>
                  <p className="screen-description">Il reste enregistré sur ce téléphone.</p>
                </div>
                <Input name="staffCode" label="Code coiffeur" type="password" autoComplete="current-password" value={draft} onChange={(event) => setDraft(event.target.value)} />
                <div className="form-action"><Button type="submit" disabled={busy || !draft.trim()}>{busy ? "Vérification…" : "Continuer"}</Button></div>
              </form>
            )}

            {staffCode && view === "home" && (
              <>
                <div className="screen-heading">
                  <p className="section-label">Espace coiffeur</p>
                  <h1 className="screen-title">Salut{home ? `, ${home.staff}` : ""}.</h1>
                </div>
                <dl className="staff-stats">
                  <div><dt>Coupes aujourd’hui</dt><dd>{home ? home.cutsToday : "…"}</dd></div>
                  <div><dt>Cartes créées</dt><dd>{home ? home.clients : "…"}</dd></div>
                </dl>
                <form className="staff-search" onSubmit={search}>
                  <Input name="query" label="Client sans sa carte ?" type="search" autoComplete="off" placeholder="Nom ou numéro" value={query} onChange={(event) => { setQuery(event.target.value); setResults(null); }} />
                  {query.trim().length >= 3 && !results && <Button type="submit" variant="secondary" disabled={busy}>Chercher</Button>}
                </form>
                {results && (results.length ? (
                  <ul className="client-list">
                    {results.map((item) => (
                      <li key={item.id}><button type="button" onClick={() => showClient(item)}><strong>{item.name}</strong><span>…{item.phoneEnd}</span></button></li>
                    ))}
                  </ul>
                ) : <p className="screen-description">Aucun client trouvé.</p>)}
                <div className="form-action">
                  <Button disabled={busy} onClick={() => { setError(""); setView("scan"); }}>Scanner une carte</Button>
                </div>
              </>
            )}

            {staffCode && view === "scan" && (
              <>
                <div className="screen-heading">
                  <h1 className="screen-title">Vise la carte du client.</h1>
                </div>
                {DEMO_MODE
                  ? <div className="form-action"><Button onClick={() => openClient("demo")}>Démo : scanner la carte de Yao</Button></div>
                  : <Suspense fallback={<div className="scanner" />}><CardScanner onCode={handleScan} /></Suspense>}
              </>
            )}

            {staffCode && view === "client" && client && (
              <>
                <section className="client-panel">
                  <h1>{client.name}</h1>
                  <p>Numéro finissant par {client.phoneEnd} · {client.lastVisit ? `dernière coupe le ${client.lastVisit}` : "première coupe"}</p>
                  <ol className="stamp-grid" aria-label={`${client.stamps} tampons sur ${client.cardSize}`}>
                    {Array.from({ length: client.cardSize }, (_, index) => (
                      <li key={index} aria-hidden="true" className={`stamp${index < client.stamps ? " is-filled" : ""}`}>{index < client.stamps ? <IoCutOutline /> : index + 1}</li>
                    ))}
                  </ol>
                </section>
                {client.prizes.map((prize) => (
                  <div key={prize.code} className="client-prize">
                    <span>{prize.title}</span>
                    <button type="button" disabled={busy} onClick={() => act("prize", `Lot remis : ${prize.title}`, { code: prize.code })}>Remettre</button>
                  </div>
                ))}
                {askAgain && <p className="card-notice" role="status">Une coupe a déjà été ajoutée aujourd’hui sur cette carte. En ajouter une autre ?</p>}
                <div className="form-action">
                  {done
                    ? <Button disabled={busy} onClick={() => { setDone(""); setView("scan"); }}>Scanner une autre carte</Button>
                    : full
                      ? <Button disabled={busy} onClick={() => act("gift", `Cadeau remis : ${client.gift}`)}>Remettre : {client.gift}</Button>
                      : <Button disabled={busy} onClick={() => act("stamp", "Coupe ajoutée", { confirm: askAgain })}>{busy ? "Enregistrement…" : askAgain ? "Oui, ajouter une autre coupe" : "Ajouter la coupe"}</Button>}
                  <button type="button" className="text-button" disabled={busy} onClick={() => run(async () => { setLink(cardUrl((await loyaltyRequest({ action: "link", staffCode, id: client.id })).token)); setView("link"); })}>Rouvrir sa carte sur son téléphone</button>
                </div>
              </>
            )}

            {staffCode && view === "link" && client && (
              <>
                <div className="screen-heading">
                  <h1 className="screen-title">{client.name} scanne ici.</h1>
                  <p className="screen-description">Sa carte s’ouvre sur son téléphone. Vérifie que c’est bien son numéro, finissant par {client.phoneEnd}.</p>
                </div>
                <div className="reopen-qr"><QrCode text={link} label="QR code pour rouvrir la carte" /></div>
              </>
            )}
          </div>
        </div>
        {DEMO_MODE && <p className="demo-badge">Mode démo · rien n’est enregistré</p>}
      </main>
    </div>
  );
}

export default LoyaltyStaff;
