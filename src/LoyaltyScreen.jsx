import { useEffect, useState } from "react";
import qrcode from "qrcode-generator";
import { DEMO_MODE } from "./game.js";
import { loyaltyRequest } from "./loyaltyApi.js";
import { cleanKey, screenCode } from "./screenCode.js";
import { Button, Input } from "./ui.jsx";

const KEY_STORAGE = "beaufort-fidelite-ecran";

const loadKey = () => {
  if (DEMO_MODE) return "DEMO";
  try { return localStorage.getItem(KEY_STORAGE) || ""; } catch { return ""; }
};

// Écart avec l’heure du serveur : une tablette mal réglée afficherait des codes refusés.
async function clockOffset() {
  try {
    const response = await fetch("/logo.png", { method: "HEAD", cache: "no-store" });
    const serverTime = Date.parse(response.headers.get("date"));
    return Number.isNaN(serverTime) ? 0 : serverTime - Date.now();
  } catch { return 0; }
}

const currentMinute = (offset) => Math.floor((Date.now() + offset) / 60000);

function qrPath(text) {
  const qr = qrcode(0, "M");
  qr.addData(text);
  qr.make();
  const size = qr.getModuleCount();
  let path = "";
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) if (qr.isDark(y, x)) path += `M${x} ${y}h1v1h-1z`;
  return { path, size };
}

function visitUrl(code) {
  const url = new URL("/fidelite", window.location.origin);
  if (DEMO_MODE) url.searchParams.set("demo", DEMO_MODE);
  url.searchParams.set("c", code);
  return url.href;
}

function LoyaltyScreen() {
  const [key, setKey] = useState(loadKey);
  const [draft, setDraft] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [qr, setQr] = useState(null);

  useEffect(() => {
    document.title = "Beaufort Barbershop — Écran du salon";
    if (!key) return;
    let stopped = false;
    let shown = null;
    let offset = 0;
    const refresh = async () => {
      const minute = currentMinute(offset);
      if (minute === shown) return;
      shown = minute;
      const code = await screenCode(key, minute);
      if (!stopped) setQr(qrPath(visitUrl(code)));
    };
    const syncClock = async () => { offset = await clockOffset(); if (!stopped) refresh(); };
    // Garde la tablette allumée quand le navigateur le permet.
    const keepAwake = () => { if (document.visibilityState === "visible") navigator.wakeLock?.request("screen").catch(() => {}); };
    syncClock();
    keepAwake();
    const tick = setInterval(refresh, 1000);
    const hourly = setInterval(syncClock, 3600000);
    document.addEventListener("visibilitychange", keepAwake);
    return () => {
      stopped = true;
      clearInterval(tick);
      clearInterval(hourly);
      document.removeEventListener("visibilitychange", keepAwake);
    };
  }, [key]);

  const saveKey = async (event) => {
    event.preventDefault();
    const value = cleanKey(draft);
    setBusy(true);
    setError("");
    try {
      await loyaltyRequest({ action: "screen", code: await screenCode(value, currentMinute(await clockOffset())) });
      try { localStorage.setItem(KEY_STORAGE, value); } catch { /* La clé sera redemandée. */ }
      setKey(value);
    } catch (failure) { setError(failure.message); }
    setBusy(false);
  };

  return (
    <main className="screen-stage">
      <div className="screen-panel">
        <img src="/logo-wide.png" alt="Le Beaufort Barbershop" />
        {key ? (
          <>
            <h1>Coupe terminée ?<br />Scanne ta carte.</h1>
            <div className="screen-qr">
              {qr && <svg viewBox={`0 0 ${qr.size} ${qr.size}`} shapeRendering="crispEdges" role="img" aria-label="QR code de la carte de fidélité"><path d={qr.path} fill="#000" /></svg>}
            </div>
            <p className="screen-description">Dès la 5e coupe, tu joues à la tombola.</p>
          </>
        ) : (
          <form onSubmit={saveKey} className="screen-form">
            <h1>Écran du salon</h1>
            <Input name="screenKey" label="Clé de l’écran" type="text" autoComplete="off" autoCapitalize="characters" value={draft} onChange={(event) => setDraft(event.target.value)} error={error} />
            <Button type="submit" disabled={busy || cleanKey(draft).length < 16}>{busy ? "Vérification…" : "Afficher le QR code"}</Button>
            <p className="footnote">Elle se trouve dans le Google Sheets de la carte, onglet « Écran du salon ».</p>
          </form>
        )}
      </div>
      {DEMO_MODE && <p className="demo-badge">Mode démo · rien n’est enregistré</p>}
    </main>
  );
}

export default LoyaltyScreen;
