<div align="center">

<img src="assets/yk-logo.svg" width="64" alt="YK">

# 7agz

**7agz** · demo / portfolio project

**حجز مواعيد لصالونات وعيادات** · مشروع تجريبي للعرض

[Live demo](https://yousefkhames.github.io/7agz/) · By Yousef Khames · من تطوير يوسف خميس

<img src="assets/og.png" width="640" alt="7agz preview">

</div>

---

# 7agz · حجز

A local booking desk for salons, barbers and clinics: service and staff selection, availability, booking tickets, a manual reminder queue and booking requests over WhatsApp. Arabic RTL and English LTR. Static HTML, CSS and JavaScript; no build, account, API or payment processor.

<div lang="ar" dir="rtl">أداة حجز محلية للصالونات والعيادات. اختر الخدمة والموعد، وافتح مسودة الرسالة في واتساب. فتح المسودة لا يعني إرسالها، والطلب لا يصبح مؤكدًا إلا بعد مراجعة صاحب المكان.</div>

<img src="assets/yk-logo.svg" width="24" height="24" alt=""> **By Yousef Khames · من تطوير يوسف خميس**

## Preview locally

```sh
python3 -m http.server 8080 --bind 127.0.0.1
```

Open `http://localhost:8080/` from the repository root. Use a fresh browser profile to test the demo; no WhatsApp account is needed to test URL generation. The PWA can reopen offline after a successful first load over localhost or HTTPS. No app features require a build.

**Screenshot placeholder:** Add Arabic booking and English owner-desk screenshots from this revision using synthetic data only. Older screenshots in `docs/` may not match the patch.

## Set up a shop

1. Preview in a separate profile. On a fresh install, the example bookings are tagged demo. In the owner desk, **Clear demo data** removes only tagged rows and preserves real bookings and numbering. Very old mixed demo/real data cannot be classified safely; export it and review it before real use. Reset everything is destructive and asks for confirmation.
2. Open **Owner → Setup → Brand and data**. Set the shop name in Arabic and English, logo, opening hours, staff, services, currency and a valid shop WhatsApp number. Use public business details only. Export a brand kit to hand off settings without bookings or a PIN; export a full backup separately and keep it private.
3. For static defaults on a fresh profile, edit `assets/kit-theme.js`: `name.ar`, `name.en`, optional `logo`, `accent`, `mode`, `light` and `dark`. The app loads it before `app.js`. Use a local relative image such as `./assets/shop.svg`; the service worker attempts to cache that image. Keep `assets/yk-logo.svg` and `assets/favicon.svg` for the independent developer credit. Existing locally saved shop settings take precedence for name and the light-mode colours. To send a logo in a brand-kit export, upload it through Setup instead of relying on the configured path.
4. Create a booking link from **Reminders**, then test it in a separate profile. The guest opens a prefilled `wa.me` link, manually sends the request and waits for the owner to verify it. The owner pastes the booking code to create a pending appointment. Copy is available if the shop number is not configured. There is no payment screen; a deposit is a text prompt and a manual checkbox, not a payment.

## Tests

```sh
npm run test:unit  # Node 22+, no npm install required
npm run test:e2e   # local headless Chrome; browser must be available as google-chrome
npm test           # both suites
```

The unit suite covers slot rules, reminders, exports and new regressions for input validation, backwards compatibility, demo removal and theme contrast. The browser suite checks the booking and owner flows, share links against a local server, keyboard focus, language and offline reload. It does not confirm WhatsApp delivery.

## Limits and privacy

- A booking link is a **snapshot**, not shared inventory. Devices do not sync; confirm availability at the owner desk. The optional PIN is a convenience gate, not authentication. Do not store clinical information here.
- Bookings are local to the owner browser. This patch stops remembering guest names and numbers after the request page is left and removes the old guest cache on startup, when browser storage is available. Data recovery still depends on the owner exporting backups. Unreadable or newer local state is left untouched until the owner explicitly resets it.
- Times follow the device clock/time zone. The dashboard reports recorded appointments and estimated missed appointment value, not audited revenue, and preview records are synthetic, not business outcomes. Older mixed data remains labelled as mixed until cleared manually or reset.
- WhatsApp links open drafts, not automatic messages. `Reminder draft opened` does not mean sent or delivered. Demo bookings created by this revision do not offer a direct contact link.
- Normal text-on-background and button palette pairs are contrast-checked. There is no blanket WCAG conformance claim; retest custom colours, browser zoom and assistive technologies before relying on the site.

## License

MIT, copyright Yousef Khames. See `LICENSE`; bundled fonts retain their own license.
