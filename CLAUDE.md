# Morning board

A private, single-user morning page. The spec is `docs/SPEC.md`. The prototype, `docs/reference/board.html`, decides wording; the spec decides architecture, data and security.

## Changes to the spec, from Sunny
- Hosted on **Vercel**, deployed from `main`. This replaces GitHub Pages, Firebase Hosting and the deploy Action.
- The repo stays public for now. Never commit real items, bills, calendar data or an export. That includes test data: make names up, never copy them from Sunny's messages or screenshots.
- **Firebase is for sign-in and sync only**, and optional. Without the `VITE_FIREBASE` setting nothing about accounts is shown. Browser storage is still the board; the account is a copy of it. Backup files stay.
- **Anyone may sign in**, and each gets a board only they can open. This replaces the spec's rule of locking it to Sunny's UID.
- The Google Calendar address and key go to the account only when someone ticks the box for it in Settings. It is off until then.
- Google Calendar works without an account: the page asks an Apps Script web app (`apps-script/`) directly, with a key typed into Settings on each device, or on one when the box above is ticked. Reading only, by choice. Do not add calendar writing.
- Outlook and other calendars come in as `.ics` files added by hand in Settings. `src/logic/ics.ts` reads them.
- The look is Sunny's own redesign, not the prototype's, and dark unless someone picks Day. The menu floats at the bottom of every page as icons without words, with Day or Night and Settings as small icons at the top right. Search is not in it: Ctrl+K or Cmd+K opens it. **Home** has the time over grey mountains, the brain dump (only here), the day, quick links, what is left to spend, to-dos and notes. **Today** (`#today`) is only the calendar, as a day, a week (three days on a phone) or a month. The picked day is always open beside it, exactly as tall as the calendar, and an event opens over that; on a small screen both slide up when pressed. **Budget** (`#budget`) has the bills, savings goals and cards. Where it goes opens on Since payday, Recent purchases starts closed, and the accounts' order is the setting `accounts` and names given to them are in `names`, both by Plaid's own ids. No music, no row of colored tiles. The line across the top, the week list and the line to payday are gone.
- Quick links are items of the kind `link`, with an https address, five to a row, dragged into order while editing (the setting `links`). Their pictures are letters, so that no other site is asked for an icon.
- The brain dump, the sentence, Do next, notes and search stay as they were.
- **Credit cards and checking accounts come from Plaid**, read only, and only for the one person named in `CARDS_OWNER`. `api/cards.ts` keeps nothing: it locks a bank's access token with `CARDS_KEY` and the board stores the locked text, which syncs. Balances and purchases stay on each device, never in Firestore or a backup. The board's big number is what is in checking now, less bills still due and what went on credit cards since payday. With no checking account connected it is the paycheck less bills and everything spent since payday. The monthly limit leaves bills out. A purchase pays a bill when the amount is the same, or the name fits and the amount is close (`pays` in `spend.ts`). No paying, transfers or card numbers, not even the last four digits. Plaid's free plan has 10 connections for good, so test with `PLAID_ENV=sandbox`.
- The time zone is a setting, and the device's own until one is picked. The spec's fixed New York zone is gone.
- The homelab check is a Vercel function, `api/homelab.ts`, not Apps Script. The status page address is the `STATUS_PAGE` setting in Vercel and must not be committed.

## Stack
Vite, React, TypeScript strict, plain CSS. Vitest for logic, Playwright for a few browser checks. Ask before adding any dependency.

- `npm run dev`, `npm test`, `npm run build`
- `npm run e2e` builds, then runs the browser checks
- `src/logic/` is pure and tested. `makeBoard` in `board.ts` works out everything the page says.
- `src/store.ts` is the only place that writes storage. `src/sync.ts` fetches weather and the calendar.
- `src/cloud.ts` keeps the board and the account in step, `src/logic/merge.ts` decides who wins, and only `src/firebase.ts` touches Firebase. `firestore.rules` is pasted into the console by hand: say so when it changes.
- `src/cards.ts` talks to `api/cards.ts`, and `src/logic/spend.ts` adds it all up.
- Raise `READS` in `cloud.ts` when a new kind of thing syncs, so updated devices read again what their old version passed over.
- `npm run e2e:sync` checks rules and sync against the Firebase emulators. Run it after changing any of those.
- `src/market/` has one file of market dates per year. The page warns in December when the next is missing.
- `src/styles.css` minifying is off on purpose, see `vite.config.ts`.

## Hard rules
- Colors are Sunny's six greys, named at the top of `src/styles.css`: #0B0B0B, #1A1A1A, #333333, #6B6B6B, #D9D9D9 and #FFFFFF, and mixes of them. No hue anywhere. The strongest one (white at night, black by day) is only what is yours, what is picked, now, and a problem, which also says so in words. Each calendar has its own shade; to-dos and bills are outlines with their own mark.
- Never use color as the only signal. Pair it with words or position.
- Save typed text before anything else can fail. An unfinished draft survives a reload.
- Stay on Firebase's free Spark plan. No Cloud Functions. Say so before anything needs billing.
- Dates are local `YYYY-MM-DD` strings. Never store them as timestamps. Never parse them with `new Date("YYYY-MM-DD")`.
- No secrets in the repo or the browser bundle.
- Never store account numbers, card numbers or logins. No form has a field for them.

## Working
Build one phase at a time and stop where the spec says **Stop here**. Before calling interface work done, look at it at 390, 820, 1440 and 2560 px in both themes.
