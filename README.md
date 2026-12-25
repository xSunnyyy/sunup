# Sunup

A private morning page: today as one line, the week, to-dos, notes, and what is due before payday. See `docs/SPEC.md`.

```
npm install
npm run dev
npm test
npm run e2e
```

## Google Calendar

A small script runs as you and reads your calendars. It answers only requests that carry its key.

1. Open [script.new](https://script.new) and name the project.
2. Replace everything in `Code.gs` with `apps-script/Code.gs` from this repo.
3. In Project Settings, turn on "Show appsscript.json manifest file". Back in the editor, replace that file with `apps-script/appsscript.json`. Save both.
4. Pick `newKey` in the toolbar and press Run. Google warns that the app is unverified, because it is yours: choose Advanced, then "Go to". Allow it to see your calendars.
5. Copy the key from the execution log.
6. Choose Deploy, New deployment, Web app. Execute as **Me**, access **Anyone**. Copy the address ending in `/exec`.
7. On the board, open Settings, the gear at the top right, and paste the address and the key. Repeat this step on each device.

If the key gets out, run `newKey` again. That locks out every device until you enter the new one. After changing the script, use Deploy, Manage deployments, Edit, New version, so the address stays the same.

## Homelab

`api/homelab.ts` runs on Vercel and asks a public Uptime Kuma status page what is down. In Vercel, open the project's Settings, Environment Variables, and add `STATUS_PAGE` with the page's address, like `https://kuma.example.com/status/board`. Redeploy after changing it. The board shows a line only when something is down or the page does not answer.

## Backup

Everything but the calendar is saved in one browser. Settings, the gear at the top right, saves it to a file and restores it. The file leaves out the calendar key. Restoring adds to what is there, so it also copies one device to another.

## Market dates

Each December, copy `src/market/2027.json` to the next year and replace the dates from the pages listed in it.

## Deploys

Vercel deploys every push to `main` and runs the logic tests first. Data is saved only in the browser for now.
