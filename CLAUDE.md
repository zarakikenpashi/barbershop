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
5. Scratch card (3×3 symbol grid, 3 scissors = win) → prize card with code → name + WhatsApp to claim (optional if no prize)

A "charge" meter and step names in the header show progress toward the scratch card.

### WhatsApp win confirmation (Twilio)

`sendWinConfirmation` in `google-apps-script/Code.gs` sends one WhatsApp message to a winner after the `profile` action, only if the `TWILIO_*` script properties are set. The message ID in the sheet (column T) makes it idempotent; failures never block saving the contact. Setup and the template text: `google-apps-script/INSTALLATION.md`. Tests: `npm test`.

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
