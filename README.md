<p align="center"><img src="assets/logo.svg" width="96" alt="7agz logo"></p>

<h1 align="center">7agz | حجز</h1>

<p align="center"><b>A white-label booking desk for salons, barbers and clinics.</b><br>
Services, prices, time slots, WhatsApp confirmation and reminders, and tools that cut no-shows.<br>
Arabic and English, right-to-left, phone first. No server, no sign-up, free.</p>

<p align="center"><a href="https://yousefkhames.github.io/7agz/"><b>Open the live app</b></a></p>

<p align="center">
<img src="docs/01-book-ar.png" width="19%" alt="Booking page in Arabic">
<img src="docs/02-ticket.png" width="19%" alt="Booking ticket with WhatsApp message">
<img src="docs/04-owner-today.png" width="19%" alt="Owner dashboard">
<img src="docs/05-reminders.png" width="19%" alt="Reminder queue">
<img src="docs/07-brand-settings.png" width="19%" alt="Branding settings">
</p>

## Screenshots

Captured from the live site (https://yousefkhames.github.io/7agz/).

<p>
  <img src="docs/screenshots/live-desktop.png" alt="7agz desktop view" width="640">
  <img src="docs/screenshots/live-mobile.png" alt="7agz mobile view" width="200">
</p>

## The pitch

Small shops lose money to empty chairs. 7agz gives a salon, barber or clinic a clean booking page and a desk for the owner, in the shop's own name, colours, currency and language. You can set one up for a client in a few minutes from the settings screen, export their brand kit, and hand it over.

## What it does

**Booking**
- Pick one or more services, a person (or "anyone free"), a day and a time. Slots respect opening hours, an optional daily break, closed dates, days off, each person's skills, service length, minimum notice and how far ahead people may book.
- Double-booking is blocked per person. Cancelled and no-show bookings free the slot.
- A ticket screen with the confirmation message ready for WhatsApp, a copy button that puts the exact message on the clipboard, and an `.ics` file for the client's calendar. The ticket prints cleanly on its own.

**No-show reduction**
- *Reminder queue*: bookings inside your reminder window (default 24 h) with no reminder yet. One tap opens WhatsApp with the message filled in, and marks it sent.
- *Client replied OK* flag, so you can see who has confirmed and who has not.
- *Risk per client* from their own history (no-shows, repeated cancellations). High-risk clients get a deposit prompt using the amount and text you set.
- *Past appointments waiting for an outcome* sit at the top of the dashboard, so no-show numbers stay honest.
- Dashboard: last 30 days of bookings, served, no-shows, no-show rate, revenue and revenue lost to no-shows. After a no-show you can offer a rebooking message in one tap.

**Owner desk** (Today, Calendar, Reminders, Clients, Setup)
- Mark arrived, done, no-show, cancel, restore, reschedule (with free-slot picker).
- Client list with search, visits, spend and risk. Services and team editors.
- Optional access PIN.

**Booking link for clients**
- The owner creates a link that carries a copy of the services, team and busy times. The customer opens it, picks a time and sends a WhatsApp message to the shop. The message contains a booking code. The owner pastes it into the Reminders tab and it becomes a pending booking (refused if the slot has been taken meanwhile). The link never contains client names, phone numbers or the PIN.

**White label (Setup > Brand and data)**
- Name (Arabic and English), tagline, about, address, logo (letter, emoji or uploaded image), three colours with presets, currency code, symbols and position, default language, Arabic or Latin digits, WhatsApp number and country code.
- Opening hours, slot step, notice, advance window, cancellation and reminder times.
- Editable message templates (confirmation, reminder, no-show, thank-you) in both languages with variables like `{name}`, `{service}`, `{date}`, `{time}`.
- Export and import a **brand kit** (JSON: settings, services, team, no bookings, no PIN), full backup and restore, and a bookings CSV (formula-injection safe).

## Tech

Plain HTML, CSS and JavaScript. No framework, no build step, no dependencies, no network calls.
- `core.js`: all logic with no DOM (slots, validation, risk, reminders, messages, CSV, ICS, share link, backup). Unit tested in Node.
- `app.js`, `i18n.js`, `styles.css`: the interface.
- `sw.js`: caches the app shell so it keeps opening offline after the first visit.
- Data lives in `localStorage` in the browser.

## Tests

```bash
npm test            # unit tests, then the browser click-through
npm run test:unit   # unit tests of core.js (node:test)
npm run test:e2e    # real headless Chrome over the DevTools Protocol, no extra packages
npm run shots       # regenerate the screenshots in docs/
```
The browser test drives the actual UI: books, rejects bad input, blocks double-booking, switches language, marks no-shows, uses the reminder queue, edits branding and checks the theme variables, adds and deletes services and staff, creates a share link, books through it, imports the request as the owner, checks a broken link and the PIN gate, and checks for horizontal overflow at 360 px. It needs Chrome (`google-chrome`) and Node 20 or newer. Set `E2E_URL` to run it against a deployed URL.

## Honest limits

- **One device, no server.** Bookings live in the browser that created them. Clearing site data erases them. Use the backup export regularly. There is no sync between phones.
- **WhatsApp is manual.** The app opens WhatsApp with a ready message. A person still taps send. Nothing is sent automatically, and the app cannot know whether a message was delivered or answered ("Reminder sent" means you tapped the button).
- **Reminders do not fire by themselves.** Without a server nothing can run at night. The queue shows what is due when someone opens the app.
- **The booking link is a snapshot.** Busy times are as of the moment it was created. Two customers can pick the same slot from an old link. The owner's import step catches it and refuses the second one, and you refresh the link now and then. Long links are fine in WhatsApp but are not pretty.
- **The PIN is not security.** Data is on the device, so anyone who can open the browser tools can read it.
- **Times use the device's clock and time zone.** One time zone per shop. Slots come from the opening hours minus one shop-wide daily break; there are no per-person breaks or shifts yet.
- Tested in desktop Chrome (headless) at phone and desktop sizes. Not tested on Safari or Firefox, or on screen readers. The Arabic copy is Egyptian-leaning and was not reviewed by a copy editor. The demo data is fictional.
- The app is not a payment system. The deposit is a prompt and a checkbox.

## Run it locally

Open `index.html` in a browser, or run `npm run serve` and visit http://localhost:8080 (the service worker needs http).

## License

MIT, see [LICENSE](LICENSE).

## Fonts, imports and limits (round 2)

- Cairo (SIL OFL) is bundled in `fonts/` (woff2) and precached by the service worker; no Google Fonts request.
- Backups and brand files are rebuilt through a sanitiser: broken rows are dropped, bad colours/hours/PINs reset, and a corrupt stored state is kept under `7agz.v1-damaged` instead of being overwritten. Restoring a backup asks first.
- If the shop WhatsApp number is still the placeholder, the owner sees a warning above the share link, and customers get "copy the message" instead of a WhatsApp button that would go to a wrong number.
- Booking requests and confirmations are WhatsApp messages the owner and customer send by tapping a link. There is no server, no push notification and no automatic reminder; reminders are a queue the owner works through. Data lives in each browser.
