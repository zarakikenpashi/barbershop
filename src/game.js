// Lots, symboles et mode démo communs au jeu et à la carte de fidélité.
import { IoCutOutline, IoHeartOutline, IoStarOutline, IoDiamondOutline, IoFlameOutline, IoFlashOutline } from "react-icons/io5";

export const DEMO_MODE = (() => {
  try { return new URLSearchParams(window.location.search).get("demo"); } catch { return null; }
})();

export const REWARDS = [
  {
    id: 1,
    tier: "or",
    title: "Coupe gratuite",
    description: "La classe ne s'achète pas… mais aujourd'hui elle est gratuite !",
  },
  {
    id: 2,
    tier: "argent",
    title: "30% de réduction",
    description: "Boum ! -30% sur ta prochaine coupe !",
  },
  {
    id: 3,
    tier: "or",
    title: "Pigmentation offerte",
    description: "Glow-up activé ! Ta pigmentation est cadeau",
  },
  {
    id: 4,
    tier: "bronze",
    title: "20% de réduction",
    description: "Un boost pour ton style, un cadeau pour ton portefeuille",
  },
  {
    id: 5,
    tier: "bronze",
    title: "10% de réduction",
    description: "Un petit geste qui fait toujours plaisir",
  },
  {
    id: 0,
    title: "Pas de chance cette fois.",
    description: "Ton avis nous aide déjà beaucoup. Retente ta chance à ta prochaine visite.",
  },
];

export const GOLD_STOPS = ["#f6d878", "#e0b030", "#b8861b"];
const WIN_SYMBOL = IoCutOutline;
const OTHER_SYMBOLS = [IoStarOutline, IoDiamondOutline, IoFlameOutline, IoHeartOutline, IoFlashOutline];

const shuffle = (items) => {
  for (let i = items.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [items[i], items[j]] = [items[j], items[i]];
  }
  return items;
};

// 9 cases : 3 ciseaux si gagné, sinon aucun symbole trois fois.
export function buildSymbolGrid(isWin) {
  const pool = shuffle(isWin ? [...OTHER_SYMBOLS, ...OTHER_SYMBOLS] : [...OTHER_SYMBOLS, ...OTHER_SYMBOLS, WIN_SYMBOL, WIN_SYMBOL]);
  const cells = isWin ? [...pool.slice(0, 6), WIN_SYMBOL, WIN_SYMBOL, WIN_SYMBOL] : pool.slice(0, 9);
  return shuffle(cells).map((Glyph) => ({ Glyph, hit: isWin && Glyph === WIN_SYMBOL }));
}
