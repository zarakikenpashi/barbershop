import { DEMO_MODE } from "./game.js";
import { demoLoyaltyRequest } from "./loyaltyDemo.js";

// Le jeton reste après le # : il n’est jamais envoyé dans l’adresse au serveur.
export const cardUrl = (token) => `${window.location.origin}/fidelite#carte=${token}`;
export const tokenFromUrl = () => window.location.hash.match(/^#carte=([a-f0-9-]{36})$/i)?.[1] || "";

export async function loyaltyRequest(payload) {
  if (DEMO_MODE) return demoLoyaltyRequest(payload);
  let result;
  try {
    const response = await fetch("/api/fidelite", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
      signal: AbortSignal.timeout(60000),
    });
    result = await response.json();
  } catch {
    throw new Error("Impossible de joindre le salon. Réessaie : rien ne sera compté deux fois.");
  }
  if (!result.ok) throw Object.assign(new Error(result.message || "Réessaie dans un instant."), { code: result.code });
  return result;
}
