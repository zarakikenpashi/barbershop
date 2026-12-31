// Simule la carte de fidélité en mémoire : aucun appel réseau, chaque scan compte comme un nouveau jour.
import { DEMO_MODE, REWARDS } from "./game.js";

const card = { token: "demo", scanCode: "demo", name: "Yao Kouassi", stamps: 0, cardNumber: 1, cardSize: 10, visitsBeforeDraw: 4, gift: "Coupe offerte", pendingDraws: [], prizes: [] };
const client = { id: "demo", name: "Yao Kouassi", phoneEnd: "0001", stamps: 9, cardNumber: 1, cardSize: 10, gift: "Coupe offerte", lastVisit: "12/12/2026", prizes: [{ title: "30% de réduction", code: "DEMO" }] };
let cutsToday = 6;
let draws = 0;

const emptyCard = (target) => { target.stamps = 0; target.cardNumber++; };

function reveal(id) {
  const isWin = DEMO_MODE === "win" || (DEMO_MODE !== "lose" && draws % 2 === 0);
  const prizes = REWARDS.filter((reward) => reward.id !== 0);
  const rewardId = isWin ? prizes[draws % prizes.length].id : 0;
  const codePromo = isWin ? "DEMO-" + Math.random().toString(36).slice(2, 6).toUpperCase() : "";
  draws++;
  card.pendingDraws = card.pendingDraws.filter((item) => item !== id);
  if (isWin) card.prizes = [...card.prizes, { rewardId, code: codePromo }];
  return { rewardId, codePromo };
}

const STAFF_ACTIONS = {
  staff: () => ({ staff: "Moussa", clients: 48, cutsToday }),
  search: () => ({ results: [{ ...client }] }),
  client: () => ({ client: { ...client } }),
  link: () => ({ token: "00000000-0000-4000-8000-000000000000" }),
  stamp: () => { client.stamps++; cutsToday++; return { client: { ...client } }; },
  gift: () => { emptyCard(client); return { client: { ...client } }; },
  prize: () => { client.prizes = []; return { client: { ...client } }; },
};

export async function demoLoyaltyRequest(payload) {
  await new Promise((resolve) => setTimeout(resolve, 350));
  if (STAFF_ACTIONS[payload.action]) return { ok: true, ...STAFF_ACTIONS[payload.action]() };
  if (payload.action === "join") card.name = payload.nomPrenom;
  if (payload.action === "demo-scan") {
    if (card.stamps >= card.cardSize) emptyCard(card);
    else {
      card.stamps++;
      if (card.stamps > card.visitsBeforeDraw) card.pendingDraws = [...card.pendingDraws, crypto.randomUUID()];
    }
  }
  return { ok: true, ...card, ...(payload.action === "reveal" ? reveal(payload.visitId) : {}) };
}
