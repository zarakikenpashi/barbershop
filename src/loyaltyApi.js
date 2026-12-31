import { DEMO_MODE } from "./game.js";
import { demoLoyaltyRequest } from "./loyaltyDemo.js";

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
    throw new Error("Impossible de joindre le salon. Réessaie : ta coupe ne sera pas comptée deux fois.");
  }
  if (!result.ok) throw Object.assign(new Error(result.message || "Réessaie dans un instant."), { code: result.code });
  return result;
}
