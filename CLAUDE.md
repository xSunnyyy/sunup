# Morning board

A private, single-user morning page. The spec is `docs/SPEC.md`. The prototype, `docs/reference/board.html`, decides look and wording; the spec decides architecture, data and security.

## Changes to the spec, from Sunny
- Hosted on **Vercel**, deployed from `main`. This replaces GitHub Pages, Firebase Hosting and the deploy Action.
- The repo stays public for now. Never commit real items, bills, calendar data or an export. That includes test data: make names up, never copy them from Sunny's messages or screenshots.
- **No Firebase, no sign-in and no device sync**, by choice. Data lives in this browser's local storage, with a backup file saved and restored by hand in Settings.
- Google Calendar works without it: the page asks an Apps Script web app (`apps-script/`) directly, with a key typed into Settings on each device. Reading only, by choice. Do not add calendar writing.
- Outlook and other calendars come in as `.ics` files added by hand in Settings. `src/logic/ics.ts` reads them.
- On a wide screen, names always sit on the line at their time, never in a list or stacked above it. `src/logic/stretch.ts` widens busy hours and narrows empty ones to make room.
- The time zone is a setting, and the device's own until one is picked. The spec's fixed New York zone is gone.
- The homelab check is a Vercel function, `api/homelab.ts`, not Apps Script. The status page address is the `STATUS_PAGE` setting in Vercel and must not be committed.

## Stack
Vite, React, TypeScript strict, plain CSS. Vitest for logic, Playwright for a few browser checks. Ask before adding any dependency.

- `npm run dev`, `npm test`, `npm run build`
- `npm run e2e` builds, then runs the browser checks
- `src/logic/` is pure and tested. `makeBoard` in `board.ts` works out everything the page says.
- `src/store.ts` is the only place that writes storage. `src/sync.ts` fetches weather and the calendar.
- `src/market/` has one file of market dates per year. The page warns in December when the next is missing.
- `src/styles.css` is the prototype's CSS. Its minifying is off on purpose, see `vite.config.ts`.

## Hard rules
- Two accents only. Yellow means "now" and nothing else. Beet means a bill or a problem. Do not add a third.
- Never use color as the only signal. Pair it with words or position.
- Save typed text before anything else can fail. An unfinished draft survives a reload.
- Stay on Firebase's free Spark plan. No Cloud Functions. Say so before anything needs billing.
- Dates are local `YYYY-MM-DD` strings. Never store them as timestamps. Never parse them with `new Date("YYYY-MM-DD")`.
- No secrets in the repo or the browser bundle.
- Never store account numbers, card numbers or logins. No form has a field for them.

## Working
Build one phase at a time and stop where the spec says **Stop here**. Before calling interface work done, compare with the prototype at 390, 820, 1440 and 2560 px in both themes.
