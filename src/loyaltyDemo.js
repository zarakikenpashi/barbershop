// Simule la carte de fidélité en mémoire : aucun appel réseau, chaque scan compte comme un nouveau jour.
import { DEMO_MODE, REWARDS } from "./game.js";

const state = { token: "demo", firstName: "Yao", stamps: 0, cardNumber: 1, cardSize: 10, visitsBeforeDraw: 4, today: null, pendingDraws: [], prizes: [] };
const requests = [
  { visitId: "a", name: "Yao Kouassi", phoneEnd: "0001", time: "10:42", nextStamp: 5, cardSize: 10 },
  { visitId: "b", name: "Awa Koné", phoneEnd: "0002", time: "10:47", nextStamp: 2, cardSize: 10 },
];
let visitId = "";
let draws = 0;

function approve() {
  if (state.stamps >= state.cardSize) { state.stamps = 0; state.cardNumber++; }
  state.stamps++;
  if (state.stamps > state.visitsBeforeDraw) state.pendingDraws = [...state.pendingDraws, visitId];
  state.today = "validated";
}

function reveal(id) {
  const isWin = DEMO_MODE === "win" || (DEMO_MODE !== "lose" && draws % 2 === 0);
  const prizes = REWARDS.filter((reward) => reward.id !== 0);
  const rewardId = isWin ? prizes[draws % prizes.length].id : 0;
  const codePromo = isWin ? "DEMO-" + Math.random().toString(36).slice(2, 6).toUpperCase() : "";
  draws++;
  state.pendingDraws = state.pendingDraws.filter((item) => item !== id);
  if (isWin) state.prizes = [...state.prizes, { rewardId, code: codePromo }];
  return { rewardId, codePromo };
}

export async function demoLoyaltyRequest(payload) {
  await new Promise((resolve) => setTimeout(resolve, 350));
  if (payload.action === "prize") return { ok: true, prize: "Coupe gratuite", name: "Yao Kouassi", phoneEnd: "0001", used: payload.confirm === true };
  if (payload.action === "decide") requests.splice(requests.findIndex((item) => item.visitId === payload.visitId), 1);
  if (payload.action === "decide" || payload.action === "staff") return { ok: true, staff: "Démo", waiting: [...requests] };
  if (payload.action === "visit") {
    if (payload.nomPrenom) state.firstName = payload.nomPrenom.split(/\s+/)[0];
    visitId = payload.visitId;
    state.today = "waiting";
  }
  if (payload.action === "demo-approve") approve();
  return { ok: true, ...state, ...(payload.action === "reveal" ? reveal(payload.visitId) : {}) };
}
