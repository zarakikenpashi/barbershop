import { useEffect, useRef, useState } from "react";
import { IoAlertCircleOutline } from "react-icons/io5";
import { DEMO_MODE } from "./game.js";
import { loyaltyRequest } from "./loyaltyApi.js";
import { Button, Input } from "./ui.jsx";

const CODE_KEY = "beaufort-fidelite-coiffeur";
const REFRESH_DELAY = 8000;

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

function LoyaltyStaff() {
  const [staffCode, setStaffCode] = useState(loadCode);
  const [draft, setDraft] = useState("");
  const [data, setData] = useState(null); // { staff, waiting }
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [prizeCode, setPrizeCode] = useState("");
  const [prize, setPrize] = useState(null);
  // Une réponse demandée avant une validation ne doit pas réafficher la demande traitée.
  const versionRef = useRef(0);

  const signOut = () => { versionRef.current++; storeCode(""); setStaffCode(""); setData(null); };

  const run = async (task) => {
    setBusy(true);
    setError("");
    try { await task(); } catch (failure) {
      if (failure.code === "WRONG_STAFF_CODE") signOut();
      setError(failure.message);
    }
    setBusy(false);
  };

  useEffect(() => { document.title = "Beaufort Barbershop — Espace coiffeur"; }, []);

  useEffect(() => {
    if (!staffCode) return;
    let stopped = false;
    let timer;
    const refresh = async () => {
      clearTimeout(timer);
      if (document.visibilityState === "visible") {
        const version = versionRef.current;
        try {
          const result = await loyaltyRequest({ action: "staff", staffCode });
          if (!stopped && version === versionRef.current) setData(result);
        } catch (failure) {
          if (stopped) return;
          if (failure.code === "WRONG_STAFF_CODE") { storeCode(""); setStaffCode(""); setData(null); }
          setError(failure.message);
        }
      }
      clearTimeout(timer);
      if (!stopped) timer = setTimeout(refresh, REFRESH_DELAY);
    };
    timer = setTimeout(refresh, 0);
    document.addEventListener("visibilitychange", refresh);
    return () => { stopped = true; clearTimeout(timer); document.removeEventListener("visibilitychange", refresh); };
  }, [staffCode]);

  const signIn = (event) => {
    event.preventDefault();
    run(async () => {
      const code = draft.trim();
      const result = await loyaltyRequest({ action: "staff", staffCode: code });
      storeCode(code);
      setData(result);
      setStaffCode(code);
      setDraft("");
    });
  };

  const decide = (visitId, approve) => run(async () => {
    versionRef.current++;
    const result = await loyaltyRequest({ action: "decide", staffCode, visitId, approve });
    versionRef.current++;
    setData(result);
  });

  const checkPrize = (confirm) => run(async () => {
    setPrize(await loyaltyRequest({ action: "prize", staffCode, code: prizeCode, confirm }));
    if (confirm) setPrizeCode("");
  });

  return (
    <div className="app-stage">
      <main className="app-shell" aria-label="Espace coiffeur Beaufort" aria-busy={busy}>
        <div className="flow-screen">
          <header className="navigation-bar">
            <div className="navigation-row"><span /><span className="navigation-logo"><img src="/logo-wide.png" alt="Le Beaufort Barbershop" /></span></div>
          </header>
          <div className="flow-content">
            {error && <div role="alert" className="error-message"><IoAlertCircleOutline aria-hidden="true" /><p>{error}</p></div>}
            {!staffCode ? (
              <form onSubmit={signIn} className="flow-form">
                <div className="screen-heading">
                  <p className="section-label">Espace coiffeur</p>
                  <h1 className="screen-title">Entre ton code.</h1>
                  <p className="screen-description">Il reste enregistré sur ce téléphone.</p>
                </div>
                <Input name="staffCode" label="Code coiffeur" type="password" autoComplete="current-password" value={draft} onChange={(event) => setDraft(event.target.value)} />
                <div className="form-action"><Button type="submit" disabled={busy || !draft.trim()}>{busy ? "Vérification…" : "Continuer"}</Button></div>
              </form>
            ) : (
              <>
                <div className="screen-heading">
                  <p className="section-label">Espace coiffeur{data ? ` · ${data.staff}` : ""}</p>
                  <h1 className="screen-title">Coupes à valider</h1>
                </div>
                <div aria-live="polite">
                  {!data ? <p className="empty-state">On charge les demandes…</p> : !data.waiting.length ? (
                    <p className="empty-state">Aucune demande. Elles arrivent ici quand un client scanne l’affiche.</p>
                  ) : (
                    <ul className="request-list">
                      {data.waiting.map((item) => (
                        <li key={item.visitId} className="request">
                          <div className="request-head"><strong>{item.name}</strong><span>{item.time}</span></div>
                          <p>Numéro finissant par {item.phoneEnd} · case {item.nextStamp} sur {item.cardSize}</p>
                          <div className="request-actions">
                            <Button variant="secondary" disabled={busy} aria-label={`Refuser la coupe de ${item.name}`} onClick={() => decide(item.visitId, false)}>Refuser</Button>
                            <Button disabled={busy} aria-label={`Valider la coupe de ${item.name}`} onClick={() => decide(item.visitId, true)}>Valider</Button>
                          </div>
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
                <form className="prize-form" onSubmit={(event) => { event.preventDefault(); checkPrize(false); }}>
                  <Input name="prizeCode" label="Remettre un lot" type="text" autoComplete="off" autoCapitalize="characters" placeholder="Code du client" value={prizeCode} onChange={(event) => { setPrizeCode(event.target.value); setPrize(null); }} />
                  {prize && (
                    <p className="card-notice" role="status">{prize.used ? "Lot remis : " : ""}<strong>{prize.prize}</strong> pour {prize.name}, numéro finissant par {prize.phoneEnd}.</p>
                  )}
                  {prize && !prize.used
                    ? <Button type="button" disabled={busy} onClick={() => checkPrize(true)}>Confirmer la remise</Button>
                    : <Button type="submit" variant="secondary" disabled={busy || !prizeCode.trim()}>Vérifier le code</Button>}
                  {!DEMO_MODE && <button type="button" className="text-button" onClick={signOut}>Se déconnecter</button>}
                </form>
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
