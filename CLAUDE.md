# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Commands

```bash
npm run dev       # Start Vite dev server (http://localhost:5173)
npm run build     # Production build → dist/
npm run preview   # Preview production build locally
npm run lint      # ESLint (flat config, ESLint 9+)
```

No test suite is configured.

## Architecture

**React 19 + Vite 7 + Tailwind CSS v4** single-page app. The entire application lives in `src/App.jsx` (~760 lines) — all step components, business logic, and UI primitives are defined there. There is no routing library; navigation is handled by a `step` integer state.

### Step flow

1. Welcome (full-screen photo, logo, prizes by rarity, "Jouer maintenant")
2. Emoji ratings: cut, welcome, waiting time
3. Discovery source + optional free-text feedback
4. Optional age range → saves the participation
5. Scratch card (3×3 symbol grid, 3 scissors = win) → name + WhatsApp required before the result is shown (neutral wording, so it does not reveal win/lose) → prize card with code → share screen

A returning player always sees the welcome screen immediately. The last participation id (localStorage) is looked up in the background; "Reprendre ma partie" appears if there is something to resume (unfinished game or prize).

A "charge" meter and step names in the header show progress toward the scratch card.

### Loyalty card (`/fidelite`)

Separate page, chosen by path in `src/main.jsx` (rewrites in `vercel.json`); the game at `/` is independent. `src/LoyaltyPoster.jsx` (`/fidelite/affiche`) prints the poster whose QR code opens the one-time sign-up. `src/Loyalty.jsx` is the customer's wallet-style card: it is opened by a private token (kept in localStorage and after `#carte=`) and shows a separate scan code as a QR code. `src/LoyaltyStaff.jsx` (`/fidelite/coiffeur`, one secret code per barber) scans that code to add a stamp, hand over prizes and the full-card gift, or reopen a lost card. Raffle scratch card at every cut from the 5th to the 10th. Server: `google-apps-script/Fidelite.gs`. API: `api/fidelite.js` → `LOYALTY_WEBHOOK_URL`. `?demo=1|win|lose` works on all three pages. Setup: `google-apps-script/INSTALLATION-FIDELITE.md`. Components shared with the game are in `src/ui.jsx` and `src/game.js`.

### Demo mode

Open the app with `?demo=1` (alternates win/lose), `?demo=win` or `?demo=lose`. `demoRequest` in `App.jsx` replaces the API: no network call, nothing stored, a "Mode démo" badge is shown. Use it to test the game on a Vercel preview, which has no `WEBHOOK_URL`.

### Data persistence

Customer data is POSTed to a Google Apps Script webhook. The call uses `mode: 'no-cors'`, so there is no response body — failures are silently swallowed. Payload: `{ name, whatsapp, generation, rating, feedback, reward, timestamp }`.

### Scratch card (ScratchCard component)

HTML5 Canvas with `destination-out` composite operation to erase a gold overlay, drawn as continuous strokes. Scales for device pixel ratio. The reveal request (`action: 'reveal'`) is sent on the first touch; `SymbolGrid` renders the result underneath once it arrives, and `onComplete` fires when ≥ 40% is scratched. "Révéler sans gratter" is the accessible fallback.

### Reward system

`REWARDS` array in `App.jsx` defines 6 prizes plus a no-prize option. Each entry has a `probability` weight; selection uses cumulative weighted random draw. Current weights: 4% each for prizes, 80% no-prize.

### Styling

Plain CSS in `src/index.css` (Tailwind v4 is imported but the UI uses its own classes). Dark theme from the logo: black `#0b0b0b`, white text, metallic gold gradient (`--gold-gradient`). See `DESIGN.md`. Mobile-first, 460px window on desktop, reduced-motion respected.

### React Compiler

`@babel/plugin-react-compiler` is active via `vite.config.js`. Avoid manual `useMemo`/`useCallback` — the compiler handles memoization automatically.
