# Sunup

A private morning page. It shows a month calendar, the schedule for the day you pick, to-dos, and notes, with a second page for bills, savings goals and card spending. Type anything into the box, like "dinner at 8pm, need to get groceries", and each part goes where it belongs.

![The board with example data](docs/board.png)

What you type stays in your browser. Add a free Firebase project and you can sign in with Google, so the board saves online and shows on all your devices. Google Calendar, Outlook files, weather, a homelab check and credit cards are optional too, and each works without the others.

## What you need

- A [GitHub](https://github.com) account and a [Vercel](https://vercel.com) account. Vercel's free plan is enough for personal use.
- For the calendar: a Google account.
- For the homelab line: Uptime Kuma, reachable from the internet over `https`.

Setup takes three parts: put it online, choose your settings, then add the calendar. You do not need to install anything or edit any code.

## 1. Put it online

1. Press **Fork** at the top of this page, then **Create fork**. You now have your own copy.
2. Open [vercel.com/new](https://vercel.com/new) and sign in with GitHub. If your fork is not in the list, let Vercel see it when it asks for access to your repositories.
3. Press **Import** next to your fork.
4. Change nothing on the next screen. The build settings come from `vercel.json`. Press **Deploy**.
5. When it finishes, open the address Vercel gives you. The board shows made-up examples. Press **Clear them** to start your own.

Anyone who opens your address sees a board with examples, never your data.

### Use your own domain (optional)

1. In Vercel, open the project, then **Settings**, **Domains**. Add your domain, like `board.example.com`.
2. Vercel shows a CNAME record. Add it where your domain's DNS is managed, with the exact name and target shown.
3. On Cloudflare, set that record to **DNS only**, the grey cloud.
4. Wait until Vercel says the domain is valid. It can take a few minutes.

Choose the domain before you add your own things. The browser keeps separate data for each address, so moving later means saving a backup at the old address and restoring it at the new one.

## 2. Choose your settings

Press the gear at the top right.

- **Weather:** type a town or ZIP code, press **Find**, and pick it from the list.
- **Time zone:** it follows your device. Pick a zone from the list to keep the board on that one wherever you are.

Then tell it when you are paid. Type `payday $2000 jan 8 every 2 weeks` in the box, and add bills like `internet $60 on the 5th monthly`.

To install it as an app:

- **iPhone:** open it in Safari, press Share, then **Add to Home Screen**.
- **Android:** open it in Chrome, press the menu, then **Add to Home screen** or **Install app**.
- **Computer:** in Chrome or Edge, press the install icon in the address bar.

## 3. Google Calendar

A small Google script, in your own Google account, reads your calendars and hands them to the board. It cannot change your calendar. It answers only requests that carry a secret key, which it makes for you.

### Make the script

1. Open [script.new](https://script.new), signed in to the Google account that has your calendar. Click **Untitled project** at the top and name it, for example `Board calendar`.
2. Select everything in `Code.gs` and delete it. Paste in all of [`apps-script/Code.gs`](apps-script/Code.gs).
3. Click the gear on the left, **Project Settings**, and tick **Show "appsscript.json" manifest file in editor**.
4. Click **Editor** on the left, `< >`. A file named `appsscript.json` is now in the list. Replace everything in it with all of [`apps-script/appsscript.json`](apps-script/appsscript.json).
5. Save both files with Ctrl+S, or Cmd+S on a Mac.

### Make the key

6. Open `Code.gs`. In the toolbar, choose `newKey` in the list of functions, then press **Run**.
7. Google asks for permission. Press **Review permissions** and choose your account.
8. Google says it has not verified the app. That is because you just made it. Press **Advanced**, then **Go to Board calendar (unsafe)**, then allow it to see your calendars.
9. The **Execution log** at the bottom now shows `Your key:` and a long code. Copy the code. Treat it like a password.

### Put the script online

10. At the top right, press **Deploy**, then **New deployment**.
11. Click the gear next to **Select type** and choose **Web app**.
12. Set **Execute as** to **Me**, and **Who has access** to **Anyone**. The board cannot sign in to Google, so "Anyone" is needed. The key is what keeps other people out.
13. Press **Deploy**. Copy the **Web app** address, the one ending in `/exec`.

### Connect the board

14. On the board, press the gear and find **Google Calendar**.
15. Paste the address into **Script address** and the code into **Key**, then press **Connect**. It says "Connected" and how many calendars it found.
16. Repeat steps 14 and 15 on each device. Use the **Calendars** button next to Today to hide the ones you do not want.

Never put the address or the key in your fork. They belong only in the board's settings.

### If it does not work

| What you see | What to do |
|---|---|
| "The script refused that key." | Copy the key again, without spaces. If you ran `newKey` more than once, only the last key works. |
| "The script didn't answer." | Check that **Who has access** is **Anyone**, not "Anyone with Google account". |
| "Anyone" is not in the list | A work or school account may not allow it. Use a personal account, and share the work calendar with it if you may. |
| `Calendar is not defined` when you press Run | `appsscript.json` was not replaced or not saved. Do steps 3 to 5 again. |
| The address is refused | It must start with `https://script.google.com/macros/s/` and end with `/exec`, not `/dev`. |

**If the key gets out,** run `newKey` again. The old key stops working at once, so enter the new one on each device. If you ticked **Use this calendar on all my devices**, enter it on one of them and the rest follow.

**If you change the script,** use **Deploy**, **Manage deployments**, the pencil, **New version**, **Deploy**. The address stays the same.

## 4. Outlook or another calendar

The board reads `.ics` files, which Outlook, Apple Calendar and most others can save. Repeating meetings, moved ones and time zones are kept.

**Get the file from Outlook on the web or Outlook.com:**

1. Open **Settings**, the gear, then **Calendar**, **Shared calendars**.
2. Under **Publish a calendar**, choose your calendar, choose to show all details, and press **Publish**.
3. Open the **ICS** link. Your browser downloads the file.
4. Anyone who has that link can read the calendar. If you only wanted the file, press **Unpublish**.

**Or from classic Outlook on Windows:**

1. Open your calendar, then **File**, **Save Calendar**.
2. Press **More Options**. Choose a date range that covers the days ahead, and **Full details**. Press **OK**, then **Save**.

A work or school account may not allow either one. That is up to whoever runs it.

**Add it to the board:** press the gear, find **Outlook or another calendar**, and press **Add a calendar file**.

The file is a copy from that day. It shows one month back and one year ahead, and it does not update by itself. To update it, add a new file with the same name, and it takes the old one's place. Two calendars need two different names. The file is read in your browser and is not sent anywhere. Add it on each device.

**To have it update by itself,** set up part 3 first. Then, in Google Calendar on a computer, press **+** next to **Other calendars**, choose **From URL**, and paste the ICS link. Leave the calendar published. The board shows it with your Google calendars. Google decides how often to fetch it, so changes can take many hours.

## 5. Homelab line (optional)

The board can say when something in [Uptime Kuma](https://github.com/louislam/uptime-kuma) is down. It says nothing when all is well.

1. In Uptime Kuma, open **Status Pages** and press **New Status Page**. Give it a name and a short address, like `board`.
2. Press **Add Group**, add the monitors you care about, and save.
3. Check that the page opens on your phone with Wi-Fi off. The address looks like `https://kuma.example.com/status/board`.
4. In Vercel, open the project, then **Settings**, **Environment Variables**. Add one with the key `STATUS_PAGE` and that address as the value.
5. Open **Deployments**, press the menu next to the newest one, and choose **Redeploy**. The setting has no effect until you do.
6. Open `/api/homelab` on your board. `{"down":[]}` means it works and nothing is down. `{"error":"not set up"}` means the setting is missing or the address is not in the form above. `{"lost":true}` means the status page did not answer.

`/api/homelab` is public, so anyone who knows your board's address can see the names of monitors that are down. Use names you do not mind showing.

## 6. Save online and sync devices (optional)

This adds **Sign in with Google** to Settings. It uses Firebase's free Spark plan, which asks for no card. Each person who signs in gets a board of their own.

### Make the project

1. Open [console.firebase.google.com](https://console.firebase.google.com), create a project, and give it any name. You can turn Google Analytics off.
2. On the project's overview page, press the web icon, `</>`. Type a nickname and press **Register app**.
3. Firebase shows some code. Copy the part from `const firebaseConfig = {` to `};`. Keep it for step 9. These values are not secret. The rules in step 7 are what protect the boards.

### Turn on sign-in

4. Open **Security**, **Authentication**, press **Get started** if you see it, then open **Sign-in method**. Choose **Google**, switch it on, pick your email as the support email, and press **Save**.
5. Still in Authentication, open **Settings**, **Authorized domains**. Add the address of your board without `https://`, like `board.example.com`. Add the `vercel.app` one too if you use it.

### Make the database

6. Open **Databases & Storage**, **Firestore**, and press **Create database**. If it asks for an edition, choose **Standard**. Pick a location near you, choose **Production mode**, and press **Create**.
7. Open the **Rules** tab. Replace everything there with all of [`firestore.rules`](firestore.rules), and press **Publish**. Do not skip this, or nothing can be saved.

### Connect the board

8. In Vercel, open the project, then **Settings**, **Environment Variables**.
9. Add one with the key `VITE_FIREBASE` and the code from step 3 as the value. Paste it as it is, all lines.
10. Open **Deployments**, press the menu next to the newest one, and choose **Redeploy**.
11. Refresh the board twice. Open Settings, and under **Your account** press **Sign in with Google**. Do the same on each device.

The first time a device signs in, its board and the one online are joined, and nothing is lost. After that a change shows on the others within seconds. Changes made offline are sent later. If two devices change the same thing, the newer change stays.

The free plan has a daily limit that everyone who signs in to your board shares. If it runs out, changes wait on each device and are sent when it resets.

The Google Calendar script's address and key stay on the device where you typed them. To send them to your other devices, open Settings there, and under **Google Calendar** tick **Use this calendar on all my devices**. This saves the key in the database, where whoever runs the Firebase project could use it to read that calendar.

| What you see | What to do |
|---|---|
| No **Your account** in Settings | `VITE_FIREBASE` is missing or incomplete, or the board was not redeployed. Do steps 8 to 11 again. |
| "This address isn't on the list of authorized domains" | Do step 5 for the exact address you opened. |
| It stays on "Getting your board." | Do steps 6 and 7 again. |

**If other people use your board,** each sees only their own. You can still read what they saved in the Firebase console, so tell them.

**To delete someone's online board,** delete their document under `users` in Firestore, and their account under Authentication.

## 7. Credit cards and checking (optional)

The **Budget** page can show credit card and checking balances, purchases and where the money goes. It uses [Plaid](https://plaid.com), a company that reads bank accounts for apps. It can only read: nothing here can pay or move money. It works for one person, the owner, and needs part 6 first.

Plaid's free plan allows 10 connections in all. One bank login is one connection, whatever the number of cards, and disconnecting does not give it back. So try it with pretend cards first.

### Try it with pretend cards

1. Make an account at [dashboard.plaid.com](https://dashboard.plaid.com). Open **Developers**, **Keys**. Copy the `client_id` and the **Sandbox** secret.
2. In Vercel, open the project, then **Settings**, **Environment Variables**. Add these five:

| Key | Value |
|---|---|
| `PLAID_CLIENT_ID` | The `client_id` |
| `PLAID_SECRET` | The Sandbox secret. Mark it as sensitive. |
| `PLAID_ENV` | `sandbox` |
| `CARDS_OWNER` | The Google address you sign in to the board with |
| `CARDS_KEY` | A long password you make up, 24 characters or more. Mark it as sensitive and keep a copy in a password manager. |

3. Open **Deployments**, press the menu next to the newest one, and choose **Redeploy**. Refresh the board twice.
4. On a computer, open **Budget** and press **Connect a bank**. Pick a bank that shows a name and password form, and sign in as `user_good` with the password `pass_good`. Pretend cards appear within a few minutes.
5. Press **Disconnect**.

### Use your own cards

6. In Plaid, ask for access to real data if the dashboard says you need it. Some banks ask for a few more forms there.
7. In Vercel, put the **Production** secret in `PLAID_SECRET`, change `PLAID_ENV` to `production`, and redeploy.
8. Press **Connect a bank** once for each bank. Do it on a computer. Your other devices show the cards by themselves.

Banks differ. Some do not share the payment date or pending purchases, and some send only the last 90 days at first. Some ask you to sign in again after a few months or a year, and the board says so when they do.

**Do not change `CARDS_KEY`.** The saved connections open only with it, so a new one means connecting again, which uses up connections.

## Backup

Without an account, your to-dos, bills and notes are in one browser, and clearing its data deletes them. In Settings, press **Save a backup** now and then. It is worth doing with an account too, because something you delete is deleted on every device.

Connected cards are not in the file.

**Restore from a file** adds the file to what is already there, so it also copies one device to another. The file leaves out the calendar key and any calendar files.

## Where your data goes

| What | Where it is |
|---|---|
| To-dos, bills, notes, settings | Your browser, and your Firebase project if you sign in |
| The calendar key | Your browser, and your Firebase project if you tick **Use this calendar on all my devices** |
| Google Calendar events | From Google straight to your browser |
| Calendar files you add | Your browser, and your Firebase project if you sign in |
| Your town's position | Sent to [Open-Meteo](https://open-meteo.com/) to get the forecast |
| Access to your cards | Your browser and your Firebase project, locked so that only your Vercel server can use it |
| Card balances and purchases | From Plaid, through your Vercel server, to your browser. Plaid keeps its own copy |
| The Plaid secret and `CARDS_KEY` | Your Vercel settings |
| The status page's address | Your Vercel settings |

There are no analytics. Do not type account numbers, card numbers or passwords into the board.

## Good to know

- Market days and bank holidays are for the US, amounts are in dollars, and temperatures are in Fahrenheit.
- Each December, copy `src/market/2027.json` to the next year and replace the dates from the pages listed in it. The board warns you when the next year is missing.
- To get later changes, press **Sync fork** on your fork. Vercel deploys them by itself. Refresh the board twice to see them.

## Change the code

Needs Node 22.12 or newer.

```
npm install
npm run dev      # run it on your computer
npm test         # check the logic
npm run e2e      # check it in a browser, after: npx playwright install chromium
npm run e2e:sync # check sign-in and sync against a pretend Firebase. Needs Java 21
```

Vercel deploys every push to `main`, and runs the logic tests first. `docs/SPEC.md` is the original plan, and `CLAUDE.md` lists what has changed since.

## License

[MIT](LICENSE). The Archivo font has its own license, the [SIL Open Font License](src/fonts/OFL.txt).
