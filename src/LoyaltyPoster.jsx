import { useEffect, useState } from "react";
import { DEMO_MODE } from "./game.js";
import QrCode from "./QrCode.jsx";
import { Button, Input } from "./ui.jsx";

function joinUrl(code) {
  const url = new URL("/fidelite", window.location.origin);
  if (DEMO_MODE) url.searchParams.set("demo", DEMO_MODE);
  url.searchParams.set("c", code);
  return url.href;
}

function LoyaltyPoster() {
  const [draft, setDraft] = useState(DEMO_MODE ? "demo" : "");
  const code = draft.trim();

  useEffect(() => { document.title = "Beaufort Barbershop — Affiche à imprimer"; }, []);

  return (
    <main className="poster-stage">
      <form className="poster-form" onSubmit={(event) => { event.preventDefault(); window.print(); }}>
        <Input name="printCode" label="Code du QR imprimé (Google Sheets, onglet Réglages)" type="text" autoComplete="off" autoCapitalize="none" maxLength={40} value={draft} onChange={(event) => setDraft(event.target.value)} />
        <Button type="submit" disabled={!code}>Imprimer l’affiche</Button>
        <p className="footnote">Le QR code ouvre {window.location.host}. N’imprime que depuis l’adresse définitive du site.</p>
      </form>
      {code && (
        <section className="poster" aria-label="Affiche à imprimer">
          <img src="/logo-wide.png" alt="Le Beaufort Barbershop" />
          <h1>Ta carte de fidélité sur ton téléphone.</h1>
          <QrCode text={joinUrl(code)} label="QR code d’inscription" />
          <ol>
            <li>Scanne une seule fois pour créer ta carte.</li>
            <li>Montre-la à ton coiffeur après chaque coupe.</li>
            <li><strong>Dès la 5e coupe, gratte et tente de gagner un lot.</strong></li>
          </ol>
        </section>
      )}
    </main>
  );
}

export default LoyaltyPoster;
