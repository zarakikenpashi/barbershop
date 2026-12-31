// Simule la carte de fidélité en mémoire : aucun appel réseau, chaque validation compte comme un nouveau jour.
import { DEMO_MODE, REWARDS } from "./game.js";

const state = { token: "demo", firstName: "Yao", stamps: 0, cardNumber: 1, cardSize: 10, visitsBeforeDraw: 4, pendingDraws: [], prizes: [] };
let draws = 0;

export async function demoLoyaltyRequest(payload) {
  await new Promise((resolve) => setTimeout(resolve, 350));
  const extra = {};
  if (payload.action === "visit") {
    if (payload.nomPrenom) state.firstName = payload.nomPrenom.split(/\s+/)[0];
    if (state.stamps >= state.cardSize) { state.stamps = 0; state.cardNumber++; }
    state.stamps++;
    if (state.stamps > state.visitsBeforeDraw) state.pendingDraws = [...state.pendingDraws, payload.visitId];
    extra.added = true;
  }
  if (payload.action === "reveal") {
    const isWin = DEMO_MODE === "win" || (DEMO_MODE !== "lose" && draws % 2 === 0);
    const prizes = REWARDS.filter((reward) => reward.id !== 0);
    extra.rewardId = isWin ? prizes[draws % prizes.length].id : 0;
    extra.codePromo = isWin ? "DEMO-" + Math.random().toString(36).slice(2, 6).toUpperCase() : "";
    draws++;
    state.pendingDraws = state.pendingDraws.filter((id) => id !== payload.visitId);
    if (isWin) state.prizes = [...state.prizes, { rewardId: extra.rewardId, code: extra.codePromo }];
  }
  if (payload.action === "screen") return { ok: true };
  return { ok: true, ...state, ...extra };
}
