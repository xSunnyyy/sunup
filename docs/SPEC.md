# Build Morning board: my private morning page

You are building a private, single-user web app for me, Sunny. It is the first page I open every morning, on my desktop, laptop and phone. A working prototype already exists and I like it. **Your job is to turn that prototype into a real app without losing what works.** You are not redesigning it.

I am comfortable with GitHub, scripts, Cloudflare and the command line. Be direct and skip beginner explanations.

## What you have

| File | What it is |
|---|---|
| `docs/SPEC.md` | this document |
| `docs/reference/board.html` | the working prototype, one self-contained page |
| `docs/reference/logic.test.cjs` | passing tests for the prototype's text sorting and repeat rules. Run `node docs/reference/logic.test.cjs` |
| `docs/reference/desktop-day.png`, `desktop-night.png`, `phone-day.png` | how it should look, with sample data |

**Read `board.html` in full before writing anything.** It is the source of truth for layout, sizes, colors, wording and behavior. Where this document and the prototype disagree about look or wording, the prototype wins. Where they disagree about architecture, data or security, this document wins.

The prototype runs inside Claude, so it uses `window.claude` for storage (`db`) and for Google Calendar (`mcp`). Neither exists outside Claude. Replace both. Opened directly in a browser, the prototype falls back to local storage, so you can still use it to compare.

If any of these files is missing, stop and tell me.

## How to work

1. Write a short `CLAUDE.md` with the stack, the commands and every line marked **Hard rule** below.
2. Build one phase at a time, in order. Each phase ends with a working deploy, a commit, and a short list of what you verified and what you could not.
3. Stop for my approval where a phase says **Stop here**. Otherwise keep going.
4. Look at the real page in a browser at 390, 820, 1440 and 2560 px wide, in both themes, before calling any interface work done. Compare it side by side with the prototype.
5. Prefer the platform over a dependency. No UI kit, CSS framework, state library, chart library or animation library without asking me.
6. If a fact here about an outside service is wrong or out of date, tell me and propose the closest alternative. Do not quietly work around it.
7. When I must click something in a console, give me numbered steps, then wait.

## What the page answers in ten seconds

1. What is today shaped like?
2. What should I do next?
3. What is due before I get paid, and what is left after it?
4. Where do I put the thing in my head right now?

If a feature does not help with one of those, it does not go on the page.

---

# Design

Port this from the prototype. These are the parts that must survive.

## The idea

One continuous line represents time. **Today** is the line in hours, and events swell out of it at their true position and length. **Until payday** is the same line in days, with bills marked on it and payday at the end. **Next seven days** is seven small copies of it. Everything else is quiet text.

## Colors

| Token | Day | Night | Use |
|---|---|---|---|
| ground | `#D3DEE0` | `#0C2A30` | page |
| raised | `#EDF2F3` | `#163D45` | the input box and dialogs |
| ink | `#0A2026` | `#EEF5F5` | text, the line, events |
| quiet | `#344B51` | `#B3C8CB` | secondary text, past events |
| beet | `#8A1F4B` | `#FF9DC0` | bills, overdue, something is down |
| hair | `#A9BABE` | `#3A5C63` | thin dividers |
| now | `#F2A900` | `#F2A900` | the present moment only |

- **Hard rule:** two accents only. Yellow means "now" and nothing else. Beet means a bill or a problem. Do not add a third. I rejected a more colorful version.
- **Hard rule:** never use color as the only signal. Pair it with words or position.
- Yellow fails contrast as text on the day ground. Use it only as a fill, with dark text on it.

## Type, shape and motion

- Archivo variable, self-hosted, with its width axis. An event's title is set wider when the event is longer. Nothing else uses the width axis.
- Tabular numerals. Nothing smaller than 14 px.
- Soft corners. Events flare smoothly into the line on desktop.
- A planned to-do on the line is outlined. A calendar event is solid.
- Motion only shows a change: a filed item travels from the box to where it landed, in about 450 ms. Honor reduced motion.

## Layout

- **Desktop, 1100 px and up:** date, weather and headline, then "Do next", the input box, today's line across the full width of the window, then two columns. Left: to do, next seven days. Right: until payday, notes.
- **Phone:** the same order in one column. Today's line turns vertical, past events collapse into one "Earlier" line, and the input box is fixed at the bottom.
- **Between 760 and 1099 px:** two columns below a vertical line.

## Do not

- No grid of cards, no colored panels, no sidebar, no row of stat tiles.
- No gradients, glows, glass or drop shadows.
- No all-caps labels, monospace accents, emoji, greetings with my name, quotes or streaks.
- No loading spinner on the main page. Show the last known content at once, then update it in place.

## Interaction rules

- Every change can be undone for about nine seconds, deletes included.
- `/` focuses the box, Ctrl+K or Cmd+K opens search, Enter files, Shift+Enter adds a line, Escape clears.
- Touch targets are at least 44 px. Focus is always visible. Meet WCAG 2.2 AA.
- The lines need an equivalent that a screen reader can follow in order.

---

# Features

All of these exist in the prototype unless marked **New**. Match its behavior, then add what is marked.

## The headline and "Do next"

- One or two plain sentences built from rules, not AI: what is happening now or next, then an overdue bill or the amount due before payday. After 5 pm with nothing left, it describes tomorrow.
- "Do next" names one thing: overdue and due-today bills first, then leftover to-dos, then today's. Buttons: Done or Paid, Find time, Something else.

## The box

- One box for everything. Each line is sorted into calendar, to do, bill or note, instantly and offline, by the rules in the prototype's `parse` function.
- While I type, show where it will go and let me change it with one tap. Say so if it overlaps something.
- Several lines are sorted separately in one go.
- **Hard rule:** save my text before anything else can fail. An unfinished draft survives a reload.

## Today's line

- Events, plus to-dos that have a time. Overlapping events share the height of the line.
- Free gaps are buttons. Tapping one lists my to-dos so I can put one there, with a length.
- "Find time" puts a to-do in the next free slot of at least its length, between 8 am and 9 pm.
- All-day events, bills due, payday, market days and homelab problems sit in one row of text under the line.
- **New:** the prototype hides the name of a short event when it overlaps another on desktop. Find a way to always show it.

## To do

- Unfinished to-dos carry over to today, marked "Left over from".
- Repeats: every day, every weekday, weekly, every 2 weeks, 15th and last day, monthly, yearly. Checking one off moves it to its next date.
- Moving one occurrence of a repeating to-do must not shift the pattern. The prototype keeps an `anchor` date for this.
- After 5 pm, one button moves everything unfinished to tomorrow.

## Bills and payday

- I enter a bill or payday once. Repeats are the same list as above.
- A monthly bill on the 31st falls on the last day of shorter months.
- Paid is recorded per due date. Autopay bills count as paid once their date passes. Others stay overdue until I mark them.
- Show the total still due before payday. If a bill has no amount, say how many.
- If I enter take-home pay, show what is left from this paycheck after its bills.
- **New:** when I edit a repeating bill, ask whether to change this one only or this and later ones.
- **New:** optionally move payday to the previous business day when it lands on a weekend or US bank holiday.
- **New:** a hide-amounts switch.

## Google Calendar

- Read every calendar I have, 7 days back to 90 days ahead, including recurring and multi-day events.
- Some of my events appear in more than one calendar, because one is an imported copy. Merge events with the same title, date and start time.
- Let me hide any calendar. That choice syncs across devices.
- Leave out events I declined and working-location entries. Events marked "free" do not block free time.
- Tapping an event shows its time, place and calendar, with Join and Open in Google links. Only link to `https://` addresses.
- **New:** events I type go straight to my main Google calendar, with Undo.
- **New:** I can move, rename and delete events I own from the board. For recurring events, link out to Google instead.

## Weather

- Next to the date: high, low, and a few words only when it matters. Thresholds are in the prototype's `rough` function.
- **New:** when an event overlaps likely rain or snow, say so, for example "Rain likely at 2, during Airport pickup".
- **New:** use Open-Meteo directly from the browser. Cache it and refresh at most hourly. Location is a setting. Ask me for it.

## Market days

- I trade SPY options. Show market closures, early closes, Fed decisions, CPI and jobs reports, today and tomorrow, with the time.
- The 2027 dates in the prototype came from the NYSE, Federal Reserve and BLS calendars. Move them to one JSON file per year with source links. The Fed calls its 2027 dates tentative, so recheck them during the build.
- Warn me in December when next year's file is missing.
- No prices, charts or signals. I have another tool for that.

## Homelab

- I run Uptime Kuma behind a Cloudflare tunnel. Show one line only when something is down. Show nothing when all is well.
- **New:** Apps Script reads a public Uptime Kuma status page every 15 minutes and stores only the names of what is down. Ask me for the address. If I do not have one, tell me how to make one that shows names and status only.
- If the check itself has not worked for over an hour, say "Homelab not checked since 6:10".

## Search

- Notes, to-dos including finished ones, bills and calendar events, closest dates first.

---

# Architecture

```
Browser app (Vite, React, TypeScript)
   |-- Firebase Auth, Firestore with offline cache
   `-- Open-Meteo for weather
Firestore  <---->  Google Apps Script, running as me
                      |-- Google Calendar, read and write
                      |-- Uptime Kuma status page
                      `-- weekly backup to Google Drive
```

## Why Apps Script

- A browser-only calendar connection gets short-lived access and would keep asking me to reconnect.
- A normal server connection needs Firebase's paid plan for Cloud Functions. Google also expires calendar access after seven days while an OAuth app is in Testing.
- Apps Script runs as me, can fire when a calendar changes, costs nothing, and keeps calendar access out of the browser.

**Hard rule:** stay on Firebase's free Spark plan. No Cloud Functions. Tell me before anything needs billing.

## Hosting

The repo is private. Deploy on every push to `main` with GitHub Actions. Check my plan with `gh api user --jq .plan.name`. It may need the `user` scope, so ask me if it comes back empty.

- **GitHub Pro or higher:** GitHub Pages.
- **GitHub Free:** Pages does not cover private repos, so use Firebase Hosting from the same Action.

Tell me which one you chose. The page address is public either way, so protection comes from sign-in and Firestore rules. Support a custom domain, because I have one on Cloudflare. Add every hostname to Firebase's authorized domains. Set `noindex`. If the site is served from a subpath, get the Vite base, manifest and service worker scope right.

## Stack

- Vite, React, TypeScript in strict mode, plain CSS with custom properties, Firebase modular SDK, `vite-plugin-pwa`.
- Port the prototype's `parse`, `hits`, `fits`, `occ` and `nextOf` into typed modules. Do not replace them with a date library.
- Vitest for logic, the Firebase emulator for rules, Playwright for a few end-to-end checks.
- `clasp` keeps the Apps Script code in this repo under `apps-script/`.

## Data

Everything lives under `users/{uid}/`:

| Path | Holds |
|---|---|
| `items/{id}` | to-dos, notes, bills and payday, in the prototype's shape |
| `calendarDays/{YYYY-MM-DD}` | that day's Google events as one array, to keep reads low |
| `outbox/{id}` | calendar changes waiting for Apps Script |
| `status/{name}` | last calendar sync, last homelab check, what is down, errors |
| `settings/main` | hidden calendars, home location, theme, hide amounts |

Item fields used by the prototype: `kind`, `name`, `date`, `time` (hours as a decimal), `dur`, `repeat`, `dom`, `anchor`, `was`, `done`, `last`, `amount`, `auto`, `paid`, `at`. Keep these names, so I can import what I have already entered.

- **Hard rule:** dates are local `YYYY-MM-DD` strings. Never store them as timestamps. Never parse them with `new Date("YYYY-MM-DD")`, which shifts the day.
- Repeats are computed from rules, never stored as copies.
- Write one document per item, so two devices cannot overwrite each other's lists.
- Default time zone is America/New_York.

## Calendar sync

- Use the Calendar advanced service. Run every 15 minutes, and on the calendar-updated trigger for calendars that support it. Subscribed and imported calendars may not, so the schedule covers them.
- Use `LockService` so runs never overlap. Write only the days that changed.
- Reach Firestore with a service account key kept in Script Properties.
- For changes made on the board, write to `outbox`, then poke the script's web app address with my Firebase ID token so it happens within seconds. The scheduled run catches anything missed.
- The script must verify that token with Google's Identity Toolkit and confirm it is my UID before doing anything. Send the poke as `text/plain` to avoid a CORS preflight the script cannot answer.
- Creating an event must be safe to retry. Generate a lowercase hex ID in the browser and use it as the calendar event ID.
- Consumer Apps Script accounts get 90 minutes of trigger runtime a day. Log each run and tell me the projected daily total.
- If the last good sync is over 45 minutes old, say so in one quiet line with Retry.

## Security

- Google sign-in only. After my first sign-in, lock Firestore rules to my exact UID and deny everything else. Prove it with emulator tests: signed out is denied, another account is denied, I am allowed.
- **Hard rule:** no secrets in the repo or the browser bundle. The Firebase web config is not a secret. The service account key lives only in Script Properties, and deploy credentials only in GitHub Actions secrets.
- Give the service account only the Firestore access it needs.
- **Hard rule:** never store account numbers, card numbers or logins. No form has a field for them.
- Render my text and calendar text as text, never as HTML.

---

# Phases

## Phase 0: Setup

- Read the prototype and run its tests.
- Confirm Node, `gh`, `firebase` and `clasp` work and are signed in. Decide hosting.
- Give me one checklist for everything I must do by hand: Firebase project, Google sign-in, Firestore, Apps Script API.
- Create the private repo and scaffold. Put these files in `docs/`.

**Done when:** an empty page deploys from a push to `main`.

## Phase 1: Port the board

- Rebuild the prototype as components with local storage and sample data. No backend yet.
- Port every case in `logic.test.cjs` to Vitest first, then the logic, then the interface.
- Add tests for month ends, leap years, both daylight saving changes and the New Year.

**Done when:** it matches the prototype at all four widths in both themes, and all tests pass.

**Stop here.** Send me the link, side-by-side screenshots, and a list of every difference.

## Phase 2: Sign-in and sync

- Google sign-in that persists on each device, locked rules, live data, offline cache that works across tabs.
- Installable on my phone and desktop. An update never discards text I am typing.
- JSON export and import in settings, using the item shape above.

**Done when:** a change on my phone shows on my desktop within a couple of seconds, edits made in airplane mode sync later, and the rules tests pass.

## Phase 3: Google Calendar

- Reading first, then writing.
- Walk me through the one-time authorization. Google will show an unverified app warning, because the script is mine.

**Stop here.** We test together: add, move and delete an event from both sides, hide a calendar, and check that the imported copy does not show twice.

## Phase 4: The rest

- Weather, homelab, the market file, and everything still marked **New**.

**Stop here** so I can enter my real bills and payday and check the dates.

## Phase 5: Finish

- **Backup:** Apps Script saves a weekly export to a private Drive folder and keeps the last 12. Test a restore into the emulator.
- **Failure checks:** offline, expired sign-in, script paused, one calendar unreadable, 40 events in a day, a 5,000 word note, 300 open to-dos.
- **Speed:** on a repeat visit, cached content shows in under one second on my phone. Initial JavaScript is under 250 KB compressed. Report the real numbers.
- **Accessibility:** keyboard only, screen reader and contrast, on the real pages.
- **README:** deploy, add a device, rotate the service account key, restore a backup, update the market file.

---

# Not building

- Phone reminders, a "waiting on" list and fantasy football. I decided against these for now.
- News, live prices, habit streaks, quotes, spending charts, bank connections, a chat assistant, movable widgets, multiple users, a native app.

If you think one of these is needed, make the case first.

# Start

Read this and the prototype. Reply with anything wrong or contradictory, at most three questions that would change the build, and then the Phase 0 checklist.
