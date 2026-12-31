import { useEffect, useState } from "react";
import qrcode from "qrcode-generator";
import { DEMO_MODE } from "./game.js";
import { Button, Input } from "./ui.jsx";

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

function LoyaltyPoster() {
  const [draft, setDraft] = useState(DEMO_MODE ? "demo" : "");
  const code = draft.trim();
  const qr = code ? qrPath(visitUrl(code)) : null;

  useEffect(() => { document.title = "Beaufort Barbershop — Affiche à imprimer"; }, []);

  return (
    <main className="poster-stage">
      <form className="poster-form" onSubmit={(event) => { event.preventDefault(); window.print(); }}>
        <Input name="printCode" label="Code du QR imprimé (Google Sheets, onglet Réglages)" type="text" autoComplete="off" autoCapitalize="none" maxLength={40} value={draft} onChange={(event) => setDraft(event.target.value)} />
        <Button type="submit" disabled={!code}>Imprimer l’affiche</Button>
        <p className="footnote">Le QR code ouvre {window.location.host}. N’imprime que depuis l’adresse définitive du site.</p>
      </form>
      {qr && (
        <section className="poster" aria-label="Affiche à imprimer">
          <img src="/logo-wide.png" alt="Le Beaufort Barbershop" />
          <h1>Coupe terminée ?<br />Scanne ta carte.</h1>
          <svg viewBox={`0 0 ${qr.size} ${qr.size}`} shapeRendering="crispEdges" role="img" aria-label="QR code de la carte de fidélité"><path d={qr.path} fill="#000" /></svg>
          <ol>
            <li>Chaque coupe remplit une case de ta carte.</li>
            <li><strong>Dès la 5e coupe, gratte et tente de gagner un lot.</strong></li>
          </ol>
        </section>
      )}
    </main>
  );
}

export default LoyaltyPoster;
