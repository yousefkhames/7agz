(function () {
  'use strict';
  const C = window.Core, TT = window.I18N, theme = window.KitTheme;
  const scheme = matchMedia('(prefers-color-scheme: dark)');
  let storageWarning = false, storageProtected = false, modalOpener = null;
  const KEY = '7agz.v1', LKEY = '7agz.lang', GKEY = '7agz.guest';
  const $app = document.getElementById('app'), $toast = document.getElementById('toast');

  // ---------- state ----------
  const nowD = () => (window.__NOW ? new Date(window.__NOW) : new Date());
  const todayS = () => C.dateStr(nowD());
  let S = null, lang = 'ar', linkMode = false, linkError = false, toastTimer = null;
  const UI = { mode: 'book', tab: 'today', sub: 'services', day: null, staffFilter: 'all', unlocked: false, wiz: null, done: null, modal: null, shareLink: '', search: '', paste: '', pasteMsg: '' };

  function freshWiz() {
    return { services: [], staff: 'any', date: null, slot: null, name: '', phone: '', notes: '', errors: {} };
  }

  function load() {
    try {
      const raw = localStorage.getItem(KEY);
      if (raw) {
        try {
          const o = JSON.parse(raw);
          if (o && (o.v === undefined || o.v === 1) && !C.validateState(o)) {
            const candidate = C.sanitizeState(o);
            if (candidate.services.length && candidate.staff.length) { S = candidate; return; }
          }
        } catch { /* preserve the original bytes */ }
        storageProtected = true;
        storageWarning = true;
        S = C.defaultState();
        return;
      }
    } catch { storageWarning = true; }
    S = C.seedDemo(configuredDefaults(), nowD());
    save();
  }
  function save() {
    if (linkMode) return false;
    if (storageProtected) { toast(storageMessage()); return false; }
    try { localStorage.setItem(KEY, JSON.stringify(S)); storageWarning = false; return true; }
    catch { storageWarning = true; toast(storageMessage()); return false; }
  }

  const words = (ar, en) => lang === 'ar' ? ar : en;
  const storageMessage = () => storageProtected
    ? words('تعذّرت قراءة البيانات المحفوظة. لم يتم تغييرها. هذه الجلسة مؤقتة.', 'Saved data could not be read and was left untouched. This session is temporary.')
    : words('تعذّر الحفظ على الجهاز. صدّر نسخة احتياطية قبل إغلاق الصفحة.', 'Could not save on this device. Export a backup before closing the page.');
  const copyError = () => words('تعذّر النسخ. حدّد النص وانسخه يدويًا.', 'Could not copy. Select and copy the text manually.');
  function configuredDefaults() {
    const out = C.defaultState(), { config } = theme;
    if (config.name.ar || config.name.en) out.settings.name = `${config.name.ar || config.name.en} | ${config.name.en || config.name.ar}`;
    Object.assign(out.settings, { accent: config.accent, ink: config.light.ink, paper: config.light.paper });
    return out;
  }

  const t = (k) => (TT[lang] && TT[lang][k] !== undefined ? TT[lang][k] : k);
  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const N = (v) => { v = String(v); return lang === 'ar' && S.settings.digits === 'arabic' ? v.replace(/\d/g, (d) => '٠١٢٣٤٥٦٧٨٩'[d]) : v; };
  const loc = () => (lang === 'ar' ? (S.settings.digits === 'arabic' ? 'ar-EG' : 'ar-EG-u-nu-latn') : 'en-GB');
  const fmtDate = (d, o) => { try { return new Intl.DateTimeFormat(loc(), o || { weekday: 'long', day: 'numeric', month: 'long' }).format(C.parseDate(d)); } catch (e) { return d; } };
  const money = (v) => N(C.money(S.settings, v, lang));
  const L = (o) => (o && (o[lang] || o.en || o.ar)) || '';
  const bizName = (l) => { const p = String(S.settings.name).split('|').map((x) => x.trim()); return (l === 'ar' ? p[0] : p[1]) || p[0] || ''; };
  const svcName = (id) => { const s = S.services.find((x) => x.id === id); return s ? C.serviceName(s, lang) : '?'; };
  const svcNames = (ids) => ids.map(svcName).join(' + ');
  const person = (id) => S.staff.find((p) => p.id === id);
  const endTime = (b) => C.fromMin(C.toMin(b.start) + b.dur);

  function toast(msg) {
    $toast.innerHTML = '<span>' + esc(msg) + '</span>';
    clearTimeout(toastTimer); toastTimer = setTimeout(() => { $toast.innerHTML = ''; }, 2200);
  }

  function applyTheme() {
    const st = S.settings, r = document.documentElement.style;
    const { accent, ink, paper, onAccent, dark } = theme.palette(st, scheme.matches);
    document.documentElement.dataset.ykMode = dark ? 'dark' : 'light';
    r.setProperty('--accent', accent); r.setProperty('--ink', ink); r.setProperty('--paper', paper); r.setProperty('--on-accent', onAccent.toLowerCase());
    document.documentElement.lang = lang; document.documentElement.dir = lang === 'ar' ? 'rtl' : 'ltr';
    document.title = bizName(lang) + ' | 7agz';
    const meta = document.querySelector('meta[name=theme-color]'); if (meta) meta.setAttribute('content', paper);
  }

  // ---------- pieces ----------
  function logoHTML(big) {
    const lg = S.settings.logo || { type: 'letter', value: '7' };
    const cls = 'logo' + (big ? ' big' : '');
    const configuredLogo = !linkMode && theme.logoPath();
    if (configuredLogo && lg.type === 'letter' && lg.value === C.defaultState().settings.logo.value) return '<div class="' + cls + '"><img alt="" src="' + esc(configuredLogo) + '"></div>';
    if (lg.type === 'image' && /^data:image\//.test(lg.value)) return '<div class="' + cls + '"><img alt="" src="' + esc(lg.value) + '"></div>';
    return '<div class="' + cls + '" aria-hidden="true">' + esc(lg.value || bizName(lang).charAt(0) || '7') + '</div>';
  }

  function topBar() {
    const seg = linkMode ? '' :
      '<div class="seg" role="group"><button data-act="mode" data-v="book" aria-pressed="' + (UI.mode === 'book') + '">' + t('book') + '</button><button data-act="mode" data-v="owner" aria-pressed="' + (UI.mode === 'owner') + '">' + t('owner') + '</button></div>';
    return '<header class="top"><div class="top-in"><div class="brand">' + logoHTML(false) + '<b>' + esc(bizName(lang)) + '</b></div>' + seg +
      '<button class="pill-btn" data-act="lang" aria-label="language">' + t('lang') + '</button></div></header>';
  }

  const credit = () => '<span class="yk-credit"><img src="assets/yk-logo.svg" width="24" height="24" alt="">' + theme.author[lang] + '</span>';
  const footer = () => '<footer class="yk-footer" id="yk-about" aria-label="' + words('عن التطبيق', 'About the app') + '"><p>' + words('أداة حجز محلية. لا تُرسل الرسائل تلقائيًا ولا تعالج المدفوعات.', 'Local booking tool. No automatic messages or payment processing.') + '</p>' + credit() + '</footer>';
  const tag = (cls, txt) => '<span class="tag ' + cls + '">' + esc(txt) + '</span>';

  // ---------- booking wizard ----------
  function normalizeWiz() {
    const W = UI.wiz, st = S.settings;
    W.services = W.services.filter((id) => S.services.some((s) => s.id === id && s.active !== false));
    const able = S.staff.filter((p) => C.staffCanDo(p, W.services));
    if (W.staff !== 'any' && !able.some((p) => p.id === W.staff)) W.staff = 'any';
    const days = dayList();
    if (W.services.length) {
      const ok = days.find((d) => d.date === W.date && d.count > 0);
      if (!ok) { const first = days.find((d) => d.count > 0); W.date = first ? first.date : null; W.slot = null; }
    } else if (!W.date || !days.some((d) => d.date === W.date)) { const first = days.find((d) => d.open); W.date = first ? first.date : todayS(); }
    const slots = W.date && W.services.length ? slotsFor(W.date) : [];
    if (W.slot && !slots.some((s) => s.start === W.slot)) W.slot = null;
  }
  function slotsFor(date) { const W = UI.wiz; return C.availableSlots(S, { date, serviceIds: W.services, staffId: W.staff, now: nowD() }); }
  function dayList() {
    const W = UI.wiz, st = S.settings, out = [], n = Math.min(Math.max(1, st.advanceDays || 30), 45);
    for (let i = 0; i <= n; i++) {
      const date = C.addDays(todayS(), i);
      const open = !!C.dayWindow(st, date);
      out.push({ date, open, count: W.services.length && open ? slotsFor(date).length : open ? 1 : 0 });
    }
    return out;
  }

  function bookView() {
    normalizeWiz();
    const W = UI.wiz, st = S.settings, E = W.errors || {};
    const active = S.services.filter((s) => s.active !== false);
    const cats = [...new Set(active.map((s) => L(s.cat)))];
    const tot = C.totals(S, W.services);
    const able = S.staff.filter((p) => C.staffCanDo(p, W.services));

    let h = '<div class="wrap">';
    h += '<section class="card hero">' + logoHTML(true) + '<div><h1 style="font-size:1.7rem">' + esc(bizName(lang)) + '</h1><p>' + esc(L(st.tagline)) + '</p>' +
      (L(st.about) ? '<p class="hint">' + esc(L(st.about)) + '</p>' : '') + (L(st.address) ? '<p class="hint">📍 ' + esc(L(st.address)) + '</p>' : '') + credit() + '</div></section>';
    h += '<p class="hint" style="margin:10px 2px 0">' + t(linkMode ? 'cust_hint' : 'desk_hint') + '</p>';

    // 1 services
    h += secH(1, t('step1'));
    if (E.service) h += '<div class="errmsg">' + t('errService') + '</div>';
    if (!active.length) h += '<p class="card hint">' + words('لا توجد خدمات متاحة للحجز.', 'No services are available to book.') + '</p>';
    cats.forEach((c) => {
      if (c) h += '<div class="cat-h">' + esc(c) + '</div>';
      active.filter((s) => L(s.cat) === c).forEach((s) => {
        const on = W.services.includes(s.id);
        h += '<button class="svc" data-act="svc" data-id="' + esc(s.id) + '" aria-pressed="' + on + '"><span class="tick">' + (on ? '✓' : '') + '</span><span class="grow"><b>' + esc(C.serviceName(s, lang)) + '</b><br><span class="hint">' + N(s.dur) + ' ' + t('min') + '</span></span><span class="p">' + money(s.price) + '</span></button>';
      });
    });

    // 2 staff
    if (S.staff.length > 1) {
      h += secH(2, t('step2')) + '<div class="chips"><button class="chip" data-act="staff" data-id="any" aria-pressed="' + (W.staff === 'any') + '">' + t('anyone') + '</button>' +
        able.map((p) => '<button class="chip" data-act="staff" data-id="' + esc(p.id) + '" aria-pressed="' + (W.staff === p.id) + '">' + esc(p.name) + '</button>').join('') + '</div>';
    }

    // 3 date + slots
    h += secH(3, t('step3'));
    h += '<div class="days" role="group">' + dayList().map((d) => {
      const dt = C.parseDate(d.date);
      return '<button class="day" data-act="day" data-d="' + d.date + '" ' + (d.count ? '' : 'disabled ') + 'aria-pressed="' + (W.date === d.date) + '"><small>' + esc(t('daysShort')[dt.getDay()]) + '</small><b>' + N(dt.getDate()) + '</b><small>' + esc(fmtDate(d.date, { month: 'short' })) + '</small></button>';
    }).join('') + '</div>';
    if (!W.services.length) h += '<p class="hint">' + t('pickService') + '</p>';
    else {
      const slots = slotsFor(W.date);
      h += slots.length ? '<div class="slots">' + slots.map((s) => '<button class="slot" data-act="slot" data-t="' + s.start + '" aria-pressed="' + (W.slot === s.start) + '">' + N(s.start) + '</button>').join('') + '</div>' : '<p class="hint">' + t('noSlots') + '</p>';
      if (E.slot) h += '<div class="errmsg">' + t('errSlot') + '</div>';
    }

    // 4 details
    h += secH(4, t('step4')) + '<div class="card"><div class="fld"><label class="f" for="f-name">' + t('name') + '</label><input class="in' + (E.name ? ' err' : '') + '" id="f-name" maxlength="80" aria-invalid="' + Boolean(E.name) + '" data-bind="name" autocomplete="name" value="' + esc(W.name) + '">' + (E.name ? '<div class="errmsg">' + t('errName') + '</div>' : '') + '</div>' +
      '<div class="fld"><label class="f" for="f-phone">' + t('phone') + '</label><input class="in' + (E.phone ? ' err' : '') + '" id="f-phone" maxlength="30" aria-invalid="' + Boolean(E.phone) + '" data-bind="phone" inputmode="tel" autocomplete="tel" dir="ltr" placeholder="' + t('phoneHint') + '" value="' + esc(W.phone) + '">' + (E.phone ? '<div class="errmsg">' + t('errPhone') + '</div>' : '') + '</div>' +
      '<div class="fld"><label class="f" for="f-notes">' + t('notes') + '</label><input class="in" id="f-notes" data-bind="notes" maxlength="200" value="' + esc(W.notes) + '"></div></div>';
    h += '<p class="foot">' + t('localNote') + ' · ' + t('poweredBy') + '</p></div>';

    const ready = W.services.length && W.slot;
    h += '<div class="dock"><div class="dock-in"><div class="sum"><b>' + (W.services.length ? money(tot.price) : '—') + '</b>' +
      (W.services.length ? N(W.services.length) + ' · ' + N(tot.dur) + ' ' + t('min') + (W.slot ? ' · ' + esc(fmtDate(W.date, { weekday: 'short', day: 'numeric', month: 'short' })) + ' ' + N(W.slot) : '') : t('pickService')) + '</div>' +
      '<button class="btn primary" data-act="submit" ' + (ready ? '' : 'disabled') + '>' + t(linkMode ? 'sendRequest' : 'confirmBook') + '</button></div></div>';
    return h;
  }
  const secH = (n, txt) => '<div class="sec-h"><span class="num">' + N(n) + '</span><h2>' + esc(txt) + '</h2></div>';

  function doneView() {
    const d = UI.done;
    let h = '<div class="wrap">';
    if (d.request) {
      const r = d.request;
      h += '<div class="ticket"><span class="stamp" style="color:var(--warn);border-color:var(--warn)">' + t('requested') + '</span><div class="big">' + esc(r.dateTxt) + '</div><div class="time">' + N(r.start) + '</div><div>' + esc(svcNames(r.serviceIds)) + '</div><div class="hint">' + money(r.price) + '</div><hr>' +
        '<p class="hint">' + t('requestedNote') + '</p><div class="msgbox" dir="auto">' + esc(r.text) + '</div></div>';
      h += '<div class="stack" style="margin-top:14px">' + (C.shopPhoneOk(S.settings) ? '<a class="btn wa" style="width:100%" target="_blank" rel="noopener" href="' + esc(C.waLink(S.settings.phone, r.text)) + '">' + t('sendWa') + '</a>' : '<p class="hint" style="color:var(--warn)">' + t('noShopWa') + '</p>') + '<button class="btn" style="width:100%" data-act="copy">' + t('copyMsg') + '</button><button class="btn" style="width:100%" data-act="again">' + t('bookAnother') + '</button></div>';
    } else {
      const b = S.bookings.find((x) => x.id === d.id);
      if (!b) { UI.done = null; return bookView(); }
      const msg = C.messageFor(S, b, 'confirm', lang);
      h += '<div class="ticket"><span class="stamp">' + t('booked') + '</span><div class="big">' + esc(fmtDate(b.date)) + '</div><div class="time">' + N(b.start) + '</div><div><b>' + esc(b.clientName) + '</b> · ' + esc(svcNames(b.serviceIds)) + '</div><div class="hint">' + (person(b.staffId) ? esc(person(b.staffId).name) + ' · ' : '') + money(b.price) + ' · ' + t('bookingNo') + ' ' + N(b.no) + '</div><hr>' +
        '<p class="hint">' + t('bookedNote') + '</p><div class="msgbox" dir="auto">' + esc(msg) + '</div></div>';
      if (d.risk === 'high') h += '<div class="banner" style="margin-top:14px">⚠️ ' + t('depositNote') + ' <b>' + money(S.settings.depositAmount) + '</b> · ' + esc(L(S.settings.depositNote)) + '</div>';
      h += '<div class="stack" style="margin-top:14px"><a class="btn wa" style="width:100%" target="_blank" rel="noopener" data-act="sent" data-id="' + esc(b.id) + '" href="' + esc(C.waLink(b.phone, msg)) + '">' + t('sendWa') + '</a>' +
        '<button class="btn" style="width:100%" data-act="copy">' + t('copyMsg') + '</button><button class="btn" style="width:100%" data-act="ics" data-id="' + esc(b.id) + '">' + t('addCal') + '</button><button class="btn" style="width:100%" data-act="again">' + t('bookAnother') + '</button></div>';
    }
    return h + '</div>';
  }

  // ---------- owner ----------
  function pinGate() {
    return '<div class="wrap"><div class="card pin-card"><h2>' + t('pin') + '</h2><p class="hint">' + t('pinNote') + '</p><input class="in" id="pin" aria-label="' + t('pin') + '" type="password" inputmode="numeric" autocomplete="off" style="text-align:center;margin:12px 0" data-enter="pin"><button class="btn primary" data-act="pin" style="width:100%">' + t('unlock') + '</button></div></div>';
  }

  function ownerView() {
    if (S.settings.pin && !UI.unlocked) return pinGate();
    const q = C.reminderQueue(S, nowD()).filter((b) => !b.demo).length;
    const pend = S.bookings.filter((b) => b.status === 'pending').length;
    const tabs = [['today', 'today', 0], ['calendar', 'calendar', 0], ['inbox', 'inbox', q + pend], ['clients', 'clients', 0], ['setup', 'setup', 0]];
    let body = '';
    if (UI.tab === 'today') body = tabToday(); else if (UI.tab === 'calendar') body = tabCalendar(); else if (UI.tab === 'inbox') body = tabInbox();
    else if (UI.tab === 'clients') body = tabClients(); else body = tabSetup();
    return '<div class="wrap wide">' + (S.demo ? '<div class="banner"><span>' + t('demoBanner') + '</span><button class="btn small" data-act="clear-demo">' + t('demoClear') + '</button></div>' : '') + body + '</div>' +
      '<nav class="nav">' + tabs.map((x) => '<button data-act="tab" data-v="' + x[0] + '" ' + (UI.tab === x[0] ? 'aria-current="page"' : '') + '>' + t(x[1]) + (x[2] ? '<span class="dot">' + N(x[2]) + '</span>' : '') + '</button>').join('') + '</nav>';
  }

  const stamp0 = (b) => C.stamp(b.date, b.start) + b.dur * 60000;
  function bkCard(b) {
    const p = person(b.staffId), risk = C.clientRisk(S, b.phone);
    const wa = (kind, key) => b.demo || !C.validPhone(b.phone) ? '' : '<a class="btn small wa" target="_blank" rel="noopener" data-act="wa" data-kind="' + kind + '" data-id="' + esc(b.id) + '" href="' + esc(C.waLink(b.phone, C.messageFor(S, b, kind, lang))) + '">' + t(key) + '</a>';
    const btn = (act, key, cls) => '<button class="btn small ' + (cls || '') + '" data-act="' + act + '" data-id="' + esc(b.id) + '">' + t(key) + '</button>';
    let acts = '';
    if (b.status === 'pending') acts = btn('status-confirmed', 'confirmed', 'primary') + wa('confirm', 'actConfirmWa') + btn('status-cancelled', 'actCancel', 'danger');
    else if (b.status === 'confirmed') acts = (b.remindedAt ? '' : wa('remind', 'actRemindWa')) + btn('toggle-cc', b.clientConfirmed ? 'clientConfirmed' : 'markConfirmed') + btn('status-arrived', 'actArrived') + btn('status-noshow', 'actNoShow') + btn('resched', 'actResched') + btn('status-cancelled', 'actCancel', 'danger') + wa('confirm', 'actConfirmWa');
    else if (b.status === 'arrived') acts = btn('status-done', 'actDone', 'primary') + btn('status-noshow', 'actNoShow');
    else if (b.status === 'noshow') acts = wa('noshow', 'actRebookWa') + btn('status-confirmed', 'actRestore');
    else if (b.status === 'cancelled') acts = btn('status-confirmed', 'actRestore');
    else acts = wa('thanks', 'actThanks') + btn('status-confirmed', 'actRestore');
    if (b.depositAsked && b.status !== 'cancelled' && b.status !== 'noshow') acts += btn('toggle-dep', b.depositPaid ? 'depositPaid' : 'depositAsk');
    if (b.status === 'confirmed' && stamp0(b) < nowD().getTime()) acts = btn('status-arrived', 'actArrived', 'primary') + btn('status-done', 'actDone') + btn('status-noshow', 'actNoShow') + btn('status-cancelled', 'actCancel', 'danger') + (b.depositAsked ? btn('toggle-dep', b.depositPaid ? 'depositPaid' : 'depositAsk') : '');
    return '<article class="bk ' + b.status + '" data-bk="' + esc(b.id) + '"><div class="t">' + N(b.start) + '<small>' + N(endTime(b)) + '</small></div><div><div class="row wrap-r"><span class="who">' + esc(b.clientName) + '</span>' + tag(b.status, t(b.status)) + (b.demo ? tag('pending', words('تجريبي', 'Demo')) : '') +
      (risk !== 'low' ? tag('risk_' + risk, t('risky') + ': ' + t('risk_' + risk)) : '') + (b.clientConfirmed && b.status === 'confirmed' ? tag('confirmed', '✓ ' + t('clientConfirmed')) : '') + (b.remindedAt ? tag('arrived', '⏰ ' + t('reminded')) : '') + '</div>' +
      '<div class="meta">' + esc(svcNames(b.serviceIds)) + ' · ' + (p ? esc(p.name) + ' · ' : '') + money(b.price) + ' · <span dir="ltr">+' + esc(b.phone) + '</span>' + (b.notes ? ' · ' + esc(b.notes) : '') + '</div>' +
      '<div class="acts">' + acts + '</div></div></article>';
  }

  function tabToday() {
    const today = todayS(), st = C.stats(S, C.addDays(today, -30), today);
    const list = S.bookings.filter((b) => b.date === today).sort((a, b) => (a.start < b.start ? -1 : 1));
    const bars = []; for (let i = 13; i >= 0; i--) { const d = C.addDays(today, -i); bars.push(S.bookings.filter((b) => b.date === d && b.status !== 'cancelled').length); }
    const mx = Math.max(1, ...bars);
    let h = '<div class="row wrap-r" style="margin-bottom:12px"><div class="grow"><h2>' + esc(fmtDate(today)) + '</h2></div><button class="btn primary" data-act="new">+ ' + t('newBooking') + '</button></div>';
    h += '<div class="hint" style="margin-bottom:6px">' + t('last30') + '</div><div class="stats">' +
      '<div class="stat"><b>' + N(st.total) + '</b><span>' + t('stBooked') + '</span></div><div class="stat"><b>' + N(st.done) + '</b><span>' + t('stDone') + '</span></div>' +
      '<div class="stat bad"><b>' + N(st.noshow) + '</b><span>' + t('stNoShow') + '</span></div><div class="stat bad"><b>' + N(st.noShowRate) + '%</b><span>' + t('stRate') + '</span></div>' +
      '<div class="stat"><b style="font-size:1.25rem">' + money(st.revenue) + '</b><span>' + t('stRevenue') + '</span></div><div class="stat bad"><b style="font-size:1.25rem">' + money(st.lost) + '</b><span>' + t('stLost') + '</span></div></div>';
    h += '<div class="card" style="margin:14px 0"><div class="bars" aria-hidden="true">' + bars.map((v) => '<i style="height:' + Math.round((v / mx) * 100) + '%"></i>').join('') + '</div></div>';
    const owed = C.needsOutcome(S, nowD());
    if (owed.length) h += '<h3 style="margin:4px 0 4px">⏳ ' + t('needsOutcome') + ' (' + N(owed.length) + ')</h3><p class="hint" style="margin-top:0">' + t('needsOutcomeNote') + '</p>' + owed.slice(0, 8).map(bkCard).join('');
    const rest = list.filter((b) => !owed.includes(b));
    h += '<h3 style="margin:14px 0 8px">' + t('today') + '</h3>';
    h += rest.length ? rest.map(bkCard).join('') : '<div class="card hint">' + t('nothingToday') + '</div>';
    return h;
  }

  function tabCalendar() {
    if (!UI.day) UI.day = todayS();
    const d = UI.day;
    let list = S.bookings.filter((b) => b.date === d && (UI.staffFilter === 'all' || b.staffId === UI.staffFilter)).sort((a, b) => (a.start < b.start ? -1 : 1));
    let h = '<div class="row wrap-r" style="margin-bottom:12px"><button class="btn small" data-act="day-step" data-n="-1">' + (lang === 'ar' ? '→' : '←') + '</button><input class="in" style="width:auto" type="date" data-bind-day="1" value="' + d + '" aria-label="' + t('pickDay') + '"><button class="btn small" data-act="day-step" data-n="1">' + (lang === 'ar' ? '←' : '→') + '</button><button class="btn small" data-act="day-today">' + t('today') + '</button><span class="grow"></span><button class="btn primary small" data-act="new">+ ' + t('newBooking') + '</button></div>';
    h += '<h2 style="margin-bottom:10px">' + esc(fmtDate(d)) + '</h2>';
    h += '<div class="chips" style="margin-bottom:12px"><button class="chip" data-act="sfilter" data-id="all" aria-pressed="' + (UI.staffFilter === 'all') + '">' + t('allStaff') + '</button>' + S.staff.map((p) => '<button class="chip" data-act="sfilter" data-id="' + esc(p.id) + '" aria-pressed="' + (UI.staffFilter === p.id) + '">' + esc(p.name) + '</button>').join('') + '</div>';
    if (!C.dayWindow(S.settings, d)) h += '<div class="card hint">🔒 ' + t('open') + ': ✗</div>';
    h += list.length ? list.map(bkCard).join('') : '<div class="card hint">' + t('emptyDay') + '</div>';
    return h;
  }

  function tabInbox() {
    const q = C.reminderQueue(S, nowD()).filter((b) => !b.demo), pend = S.bookings.filter((b) => b.status === 'pending').sort((a, b) => (a.date + a.start < b.date + b.start ? -1 : 1));
    let h = '<h2>' + t('importTitle') + '</h2><p class="hint">' + t('importNote') + '</p><div class="card"><textarea class="in" data-bind-paste="1" aria-label="' + t('importPaste') + '" maxlength="24000" placeholder="' + t('importPaste') + '" dir="auto">' + esc(UI.paste) + '</textarea>' +
      '<div class="row" style="margin-top:10px"><button class="btn primary" data-act="import-req">' + t('importBtn') + '</button><span class="hint" id="paste-msg">' + esc(UI.pasteMsg) + '</span></div></div>';
    if (pend.length) h += '<h2 style="margin:22px 0 10px">' + t('pending') + '</h2>' + pend.map(bkCard).join('');
    h += '<h2 style="margin:22px 0 4px">' + t('queueTitle') + '</h2><p class="hint">' + t('queueNote') + ' (' + N(S.settings.reminderHours) + 'h)</p>';
    h += q.length ? q.map(bkCard).join('') : '<div class="card hint">' + t('queueEmpty') + '</div>';
    h += '<h2 style="margin:22px 0 4px">' + t('shareTitle') + '</h2><p class="hint">' + t('shareNote') + '</p><div class="card">' + (C.shopPhoneOk(S.settings) ? '' : '<p class="hint" style="color:var(--warn);margin-top:0">' + t('noShopWaOwner') + '</p>') + '<button class="btn primary" data-act="share">' + t('shareMake') + '</button>';
    if (UI.shareLink) h += '<textarea class="in mono" readonly rows="4" style="margin-top:10px" dir="ltr" id="share-link">' + esc(UI.shareLink) + '</textarea><div class="row wrap-r" style="margin-top:8px"><button class="btn small" data-act="copy-link">' + t('copy') + '</button><a class="btn small" target="_blank" rel="noopener" href="' + esc(UI.shareLink) + '">' + t('openLink') + '</a><span class="hint">' + t('linkLen') + ': ' + N(UI.shareLink.length) + '</span></div>';
    return h + '</div>';
  }

  function tabClients() {
    const q = UI.search.trim().toLowerCase(), qd = q.replace(/\D/g, '');
    const list = C.clients(S).filter((c) => !q || c.name.toLowerCase().includes(q) || (qd && c.phone.includes(qd)));
    let h = '<h2 style="margin-bottom:10px">' + t('clients') + ' (' + N(list.length) + ')</h2><input class="in" id="client-search" aria-label="' + t('searchClients') + '" data-bind-search="1" placeholder="' + t('searchClients') + '" value="' + esc(UI.search) + '" style="margin-bottom:12px">';
    if (!list.length) return h + '<div class="card hint">' + t('noClients') + '</div>';
    const demoPhones = new Set(S.bookings.filter((b) => b.demo).map((b) => b.phone));
    const contact = (c) => demoPhones.has(c.phone) || !C.validPhone(c.phone) ? '' : '<a class="btn small wa" target="_blank" rel="noopener" href="https://wa.me/' + esc(c.phone) + '" aria-label="WhatsApp">💬</a>';
    return h + '<div class="table-like">' + list.map((c) => '<div class="li"><div class="grow"><b>' + esc(c.name) + '</b> ' + tag('risk_' + c.risk, t('risk_' + c.risk)) + '<div class="hint"><span dir="ltr">+' + esc(c.phone) + '</span> · ' + N(c.visits) + ' ' + t('visits') + ' · ' + N(c.noShows) + ' ' + t('noShows') + ' · ' + money(c.spent) + ' · ' + t('lastVisit') + ' ' + esc(fmtDate(c.last, { day: 'numeric', month: 'short' })) + '</div></div>' + contact(c) + '</div>').join('') + '</div>';
  }

  function tabSetup() {
    const subs = ['services', 'team', 'settings'];
    let h = '<div class="tabs">' + subs.map((s) => '<button class="chip" data-act="sub" data-v="' + s + '" aria-pressed="' + (UI.sub === s) + '">' + t(s) + '</button>').join('') + '</div>';
    if (UI.sub === 'services') {
      h += '<div class="row" style="margin-bottom:10px"><h2 class="grow">' + t('services') + '</h2><button class="btn primary small" data-act="svc-new">+ ' + t('add') + '</button></div><div class="table-like">' +
        S.services.map((s) => '<div class="li"><div class="grow"><b>' + esc(C.serviceName(s, lang)) + '</b> ' + (s.active === false ? tag('cancelled', '–') : '') + '<div class="hint">' + N(s.dur) + ' ' + t('min') + ' · ' + money(s.price) + ' · ' + esc(L(s.cat)) + '</div></div><button class="btn small" data-act="svc-edit" data-id="' + esc(s.id) + '">' + t('edit') + '</button></div>').join('') + '</div>';
    } else if (UI.sub === 'team') {
      h += '<div class="row" style="margin-bottom:10px"><h2 class="grow">' + t('team') + '</h2><button class="btn primary small" data-act="staff-new">+ ' + t('add') + '</button></div><div class="table-like">' +
        S.staff.map((p) => '<div class="li"><div class="grow"><b>' + esc(p.name) + '</b><div class="hint">' + (p.services && p.services.length ? esc(svcNames(p.services)) : t('viewAll')) + '</div></div><button class="btn small" data-act="staff-edit" data-id="' + esc(p.id) + '">' + t('edit') + '</button></div>').join('') + '</div>';
    } else h += settingsView();
    return h;
  }

  const inp = (path, label, val, type, extra) => '<div class="fld"><label class="f">' + label + '</label><input class="in" data-path="' + path + '" data-type="' + (type || 'str') + '" ' + (type === 'num' ? 'type="number" inputmode="numeric" ' : '') + (extra || '') + ' value="' + esc(val) + '"></div>';
  const area = (path, label, val) => '<div class="fld"><label class="f">' + label + '</label><textarea class="in" data-path="' + path + '" data-type="str" dir="auto">' + esc(val) + '</textarea></div>';
  const PRESETS = [['#c8553d', '#1f2a24', '#f6efe3'], ['#0f766e', '#10231f', '#eef5f1'], ['#7c3aed', '#1e1b2e', '#f4f0fb'], ['#d4a017', '#2a2112', '#faf4e3'], ['#e11d74', '#2b1520', '#fdf0f5'], ['#2563eb', '#101a2e', '#eef3fc']];

  function settingsView() {
    const st = S.settings, nm = String(st.name).split('|').map((x) => x.trim());
    let h = '<div class="card"><h3>' + t('brand') + '</h3><div class="grid2">' + inp('name.ar', t('bizAr'), nm[0] || '') + inp('name.en', t('bizEn'), nm[1] || '') + inp('tagline.ar', t('taglineAr'), st.tagline.ar) + inp('tagline.en', t('taglineEn'), st.tagline.en) + area('about.ar', t('aboutAr'), st.about.ar) + area('about.en', t('aboutEn'), st.about.en) + inp('address.ar', t('addrAr'), st.address.ar) + inp('address.en', t('addrEn'), st.address.en) + '</div>';
    h += '<div class="fld"><label class="f">' + t('logo') + '</label><div class="row wrap-r">' + logoHTML(false) + '<input class="in" style="width:120px" maxlength="2" data-path="logo.letter" data-type="str" placeholder="' + t('logoText') + '" value="' + esc(st.logo.type === 'letter' ? st.logo.value : '') + '"><label class="btn small" style="cursor:pointer">' + t('logoImage') + '<input type="file" accept="image/*" data-logo-file="1" class="yk-visually-hidden"></label>' + (st.logo.type === 'image' ? '<button class="btn small" data-act="logo-clear">' + t('logoClear') + '</button>' : '') + '</div></div></div>';
    h += '<div class="card"><h3>' + t('colors') + '</h3><div class="row wrap-r" style="margin:8px 0">' + PRESETS.map((p, i) => '<button class="sw" data-act="preset" data-i="' + i + '" aria-label="' + t('presets') + ' ' + (i + 1) + '" style="background:' + p[0] + '"><i style="background:' + p[2] + '"></i></button>').join('') + '</div><div class="row wrap-r">' +
      [['accent', 'accent'], ['ink', 'inkC'], ['paper', 'paperC']].map((c) => '<div><label class="f">' + t(c[1]) + '</label><input type="color" data-path="' + c[0] + '" data-type="str" value="' + esc(C.sanitizeColor(st[c[0]], '#000000')) + '"></div>').join('') + '</div></div>';
    h += '<div class="card"><h3>' + t('currencyT') + '</h3><div class="grid3">' + inp('currency.code', t('curCode'), st.currency.code) + inp('currency.symbol.ar', t('curAr'), st.currency.symbol.ar) + inp('currency.symbol.en', t('curEn'), st.currency.symbol.en) + '</div><div class="fld"><label class="f">' + t('curPos') + '</label><select class="in" data-path="currency.position" data-type="str"><option value="after"' + (st.currency.position === 'after' ? ' selected' : '') + '>' + t('posAfter') + '</option><option value="before"' + (st.currency.position === 'before' ? ' selected' : '') + '>' + t('posBefore') + '</option></select></div></div>';
    h += '<div class="card"><h3>' + t('langT') + '</h3><div class="grid2"><div class="fld"><label class="f">' + t('defLang') + '</label><select class="in" data-path="lang" data-type="str"><option value="ar"' + (st.lang === 'ar' ? ' selected' : '') + '>العربية</option><option value="en"' + (st.lang === 'en' ? ' selected' : '') + '>English</option></select></div><div class="fld"><label class="f">' + t('digits') + '</label><select class="in" data-path="digits" data-type="str"><option value="latin"' + (st.digits === 'latin' ? ' selected' : '') + '>' + t('digLatin') + '</option><option value="arabic"' + (st.digits === 'arabic' ? ' selected' : '') + '>' + t('digArabic') + '</option></select></div></div></div>';
    h += '<div class="card"><h3>' + t('waT') + '</h3><div class="grid2">' + inp('phone', t('waNumber'), st.phone, 'str', 'dir="ltr" inputmode="tel"') + inp('countryCode', t('countryCode'), st.countryCode, 'str', 'dir="ltr" inputmode="numeric"') + '</div></div>';
    h += '<div class="card"><h3>' + t('rules') + '</h3><div class="grid2 keep">' + inp('step', t('step'), st.step, 'num', 'min="5" max="240"') + inp('lead', t('lead'), st.lead, 'num', 'min="0"') + inp('advanceDays', t('advance'), st.advanceDays, 'num', 'min="1" max="45"') + inp('cancelHours', t('cancelH'), st.cancelHours, 'num', 'min="0"') + inp('reminderHours', t('remindH'), st.reminderHours, 'num', 'min="1"') + '</div></div>';
    h += '<div class="card"><h3>' + t('hoursT') + '</h3>' + [0, 1, 2, 3, 4, 5, 6].map((i) => { const x = st.hours[i]; return '<div class="dayrow"><span>' + esc(t('days')[i]) + '</span><input type="checkbox" data-path="hours.' + i + '.open" data-type="bool" ' + (x.open ? 'checked' : '') + ' aria-label="' + t('open') + '"><input class="in" type="time" data-path="hours.' + i + '.from" data-type="str" value="' + x.from + '"><input class="in" type="time" data-path="hours.' + i + '.to" data-type="str" value="' + x.to + '"></div>'; }).join('') +
      '<div class="fld"><label class="f">' + t('breakT') + '</label><div class="grid2"><input class="in" type="time" data-path="breakFrom" data-type="str" value="' + esc(st.breakFrom || '') + '" aria-label="' + t('breakT') + '"><input class="in" type="time" data-path="breakTo" data-type="str" value="' + esc(st.breakTo || '') + '" aria-label="' + t('breakT') + '"></div><div class="hint">' + t('breakNote') + '</div></div>' +
      '<div class="fld"><label class="f">' + t('closedDates') + '</label><div class="chips">' + (st.closedDates || []).map((d) => '<button class="chip" data-act="del-closed" data-d="' + d + '">' + esc(fmtDate(d, { day: 'numeric', month: 'short', year: 'numeric' })) + ' ✕</button>').join('') + '</div><div class="row" style="margin-top:8px"><input class="in" type="date" id="closed-new" style="width:auto"><button class="btn small" data-act="add-closed">' + t('addDate') + '</button></div></div></div>';
    h += '<div class="card"><h3>' + t('nsT') + '</h3><div class="grid2 keep">' + inp('riskNoShows', t('riskN'), st.riskNoShows, 'num', 'min="1"') + inp('depositAmount', t('depAmt'), st.depositAmount, 'num', 'min="0"') + '</div>' + inp('depositNote.ar', t('depAr'), st.depositNote.ar) + inp('depositNote.en', t('depEn'), st.depositNote.en) +
      '<div class="fld"><label class="f">' + t('pin') + '</label><input class="in" data-path="pin" data-type="str" inputmode="numeric" maxlength="8" autocomplete="off" value="' + esc(st.pin) + '"><div class="hint">' + t('pinNote') + '</div></div></div>';
    h += '<div class="card"><h3>' + t('tplT') + '</h3><p class="hint">' + t('tplNote') + '</p>' + ['confirm', 'remind', 'noshow', 'thanks'].map((k) => '<div class="grid2">' + area('templates.' + k + '.ar', t('tpl_' + k) + ' (ع)', st.templates[k].ar) + area('templates.' + k + '.en', t('tpl_' + k) + ' (EN)', st.templates[k].en) + '</div>').join('') + '</div>';
    h += '<div class="card"><h3>' + t('dataT') + '</h3><div class="row wrap-r">' +
      '<button class="btn small" data-act="exp-backup">' + t('expBackup') + '</button><label class="btn small" style="cursor:pointer">' + t('impBackup') + '<input type="file" accept="application/json,.json" data-import="backup" class="yk-visually-hidden"></label>' +
      '<button class="btn small" data-act="exp-brand">' + t('expBrand') + '</button><label class="btn small" style="cursor:pointer">' + t('impBrand') + '<input type="file" accept="application/json,.json" data-import="brand" class="yk-visually-hidden"></label>' +
      '<button class="btn small" data-act="exp-csv">' + t('expCsv') + '</button>' + (S.demo ? '<button class="btn small" data-act="clear-demo">' + t('demoClear') + '</button>' : '<button class="btn small" data-act="load-demo">' + t('demoLoad') + '</button>') + '<button class="btn small danger" data-act="reset-all">' + t('resetAll') + '</button></div></div>';
    return '<div class="stack">' + h + '</div>';
  }

  // ---------- modals ----------
  function modalHTML() {
    const m = UI.modal; if (!m) return '';
    let body = '';
    if (m.type === 'svc') {
      const s = m.data;
      body = '<h3>' + t('services') + '</h3><div class="grid2">' + mi('nameAr', t('svcNameAr'), s.name.ar) + mi('nameEn', t('svcNameEn'), s.name.en) + mi('price', t('price'), s.price, 'number') + mi('dur', t('dur'), s.dur, 'number') + mi('catAr', t('cat') + ' (ع)', s.cat.ar) + mi('catEn', t('cat') + ' (EN)', s.cat.en) + '</div>' +
        '<label class="row" style="margin:12px 0"><input type="checkbox" data-m="active" ' + (s.active !== false ? 'checked' : '') + '> ' + t('active') + '</label><div class="row wrap-r"><button class="btn primary" data-act="m-save">' + t('save') + '</button>' + (m.isNew ? '' : '<button class="btn danger" data-act="m-del">' + t('del') + '</button>') + '<button class="btn" data-act="m-close">' + t('close') + '</button></div>';
    } else if (m.type === 'staff') {
      const p = m.data;
      body = '<h3>' + t('team') + '</h3>' + mi('name', t('staffName'), p.name) + '<div class="fld"><label class="f">' + t('staffSkills') + '</label><div class="chips">' + S.services.map((s) => '<button class="chip" data-act="m-skill" data-id="' + esc(s.id) + '" aria-pressed="' + p.services.includes(s.id) + '">' + esc(C.serviceName(s, lang)) + '</button>').join('') + '</div></div>' +
        '<div class="fld"><label class="f">' + t('offDays') + '</label><div class="chips">' + [0, 1, 2, 3, 4, 5, 6].map((i) => '<button class="chip" data-act="m-off" data-i="' + i + '" aria-pressed="' + p.offDays.includes(i) + '">' + esc(t('daysShort')[i]) + '</button>').join('') + '</div></div>' +
        '<div class="fld"><label class="f">' + t('timeOff') + '</label><div class="chips">' + p.timeOff.map((d) => '<button class="chip" data-act="m-del-to" data-d="' + d + '">' + esc(d) + ' ✕</button>').join('') + '</div><div class="row" style="margin-top:8px"><input class="in" type="date" id="to-new" style="width:auto"><button class="btn small" data-act="m-add-to">' + t('addDate') + '</button></div></div>' +
        '<div class="row wrap-r" style="margin-top:12px"><button class="btn primary" data-act="m-save">' + t('save') + '</button>' + (m.isNew || S.staff.length < 2 ? '' : '<button class="btn danger" data-act="m-del">' + t('del') + '</button>') + '<button class="btn" data-act="m-close">' + t('close') + '</button></div>';
    } else if (m.type === 'resched') {
      const d = m.data, b = S.bookings.find((x) => x.id === d.id);
      const tmp = Object.assign({}, S, { bookings: S.bookings.filter((x) => x.id !== d.id) });
      const slots = C.availableSlots(tmp, { date: d.date, serviceIds: b.serviceIds, staffId: d.staff, now: nowD(), duration: b.dur });
      body = '<h3>' + t('resched') + ': ' + esc(b.clientName) + '</h3><div class="grid2"><div class="fld"><label class="f">' + t('pickDay') + '</label><input class="in" type="date" min="' + todayS() + '" data-m="date" value="' + d.date + '"></div><div class="fld"><label class="f">' + t('step2') + '</label><select class="in" data-m="staff"><option value="any">' + t('anyone') + '</option>' + S.staff.filter((p) => C.staffCanDo(p, b.serviceIds)).map((p) => '<option value="' + esc(p.id) + '"' + (d.staff === p.id ? ' selected' : '') + '>' + esc(p.name) + '</option>').join('') + '</select></div></div>' +
        (slots.length ? '<div class="slots" style="margin:12px 0">' + slots.map((s) => '<button class="slot" data-act="m-slot" data-t="' + s.start + '" data-s="' + esc(s.staffId) + '" aria-pressed="' + (d.slot === s.start) + '">' + N(s.start) + '</button>').join('') + '</div>' : '<p class="hint">' + t('noSlots') + '</p>') +
        '<div class="row wrap-r"><button class="btn primary" data-act="m-save" ' + (d.slot ? '' : 'disabled') + '>' + t('save') + '</button><button class="btn" data-act="m-close">' + t('close') + '</button></div>';
    }
    return '<div class="scrim" data-act="m-scrim"><div class="modal" tabindex="-1" role="dialog" aria-modal="true" aria-labelledby="modal-title">' + body.replace('<h3>', '<h3 id="modal-title">') + '</div></div>';
  }
  const mi = (k, label, val, type) => '<div class="fld"><label class="f">' + label + '</label><input class="in" data-m="' + k + '" ' + (type ? 'type="' + type + '" inputmode="numeric" ' : '') + 'value="' + esc(val) + '"></div>';

  // ---------- render ----------
  function render() {
    const y = window.scrollY, ae = document.activeElement, keep = ae && ae.id;
    const selection = ae && typeof ae.selectionStart === 'number' ? [ae.selectionStart, ae.selectionEnd] : null;
    const focusKey = (el) => Object.keys(el.dataset).sort().map((k) => k + '=' + el.dataset[k]).join(' ');
    const previousKey = ae && focusKey(ae);
    const hadModal = !!$app.querySelector('.modal');
    const inMain = ae && $app.contains(ae);
    applyTheme();
    let h;
    if (linkError) h = '<div class="wrap"><div class="card pin-card"><h2>7agz</h2><p>' + t('linkBad') + '</p><a class="btn" href="' + esc(location.pathname) + '">OK</a></div></div>';
    else h = UI.mode === 'owner' && !linkMode ? ownerView() : UI.done ? doneView() : bookView();
    const warning = storageWarning ? '<p class="banner yk-notice" role="status">' + storageMessage() + '</p>' : '';
    const demo = !linkMode && (S.demo || S.mixedLegacyDemo) ? '<p class="banner yk-notice">' + words('وضع العرض: توجد بيانات تجريبية أو بيانات قديمة مختلطة على هذا الجهاز.', 'Preview: this browser contains demo or older mixed data.') + '</p>' : '';
    $app.innerHTML = '<div' + (UI.modal ? ' inert' : '') + '>' + (linkError ? '' : topBar()) + '<main id="main-content" tabindex="-1">' + warning + demo + h + '</main>' + footer() + '</div>' + modalHTML();
    document.querySelector('.skip').textContent = words('انتقل للمحتوى', 'Skip to content');
    document.querySelector('.skip').inert = !!UI.modal;
    $app.querySelectorAll('label.f:not([for])').forEach((label, i) => {
      const control = label.nextElementSibling;
      if (control?.matches('input, select, textarea')) {
        if (!control.id) control.id = 'yk-field-' + i;
        label.htmlFor = control.id;
      }
    });
    const findFocusable = (root, key) => key && [...root.querySelectorAll('button, input, select, textarea, a[href]')].find((e) => !e.disabled && focusKey(e) === key);
    let next;
    if (UI.modal) {
      const dialog = $app.querySelector('.modal');
      if (!hadModal) modalOpener = previousKey;
      next = (hadModal && (keep && document.getElementById(keep) || findFocusable(dialog, previousKey))) || dialog.querySelector('input:not([hidden]), select') || dialog;
    } else if (hadModal) {
      next = findFocusable($app, modalOpener) || $app.querySelector('main');
      modalOpener = null;
    } else if (inMain) next = (keep && document.getElementById(keep)) || findFocusable($app, previousKey) || $app.querySelector('main');
    window.scrollTo(0, y);
    if (next) {
      next.focus({ preventScroll: true });
      if (selection && keep && next.id === keep) next.setSelectionRange(...selection);
    }
    document.body.dataset.ready = '1';
  }

  // ---------- actions ----------
  const find = (id) => S.bookings.find((b) => b.id === id);
  function download(name, text, type) {
    const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([text], { type: type || 'text/plain' })); a.download = name; document.body.appendChild(a); a.click();
    setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 500);
  }
  function setPath(obj, path, val) {
    const keys = path.split('.'); let o = obj;
    for (let i = 0; i < keys.length - 1; i++) { if (o[keys[i]] == null || typeof o[keys[i]] !== 'object') o[keys[i]] = {}; o = o[keys[i]]; }
    o[keys[keys.length - 1]] = val;
  }
  function copyText(text, sel) {
    const fallback = () => {
      const el = sel ? document.querySelector(sel) : null;
      const ta = el || document.createElement('textarea');
      if (!el) { ta.value = text; ta.style.cssText = 'position:fixed;opacity:0;pointer-events:none'; document.body.appendChild(ta); }
      ta.select();
      let ok = false; try { ok = document.execCommand('copy'); } catch (e) { /* noop */ }
      if (!el) ta.remove();
      return ok;
    };
    if (fallback()) return Promise.resolve(true);
    if (navigator.clipboard && navigator.clipboard.writeText) return navigator.clipboard.writeText(text).then(() => true, () => false);
    return Promise.resolve(false);
  }

  const acts = {
    mode(el) { UI.mode = el.dataset.v; UI.done = null; if (UI.mode === 'book') UI.wiz = UI.wiz || freshWiz(); },
    lang() { lang = lang === 'ar' ? 'en' : 'ar'; try { localStorage.setItem(LKEY, lang); } catch (e) { /* noop */ } },
    svc(el) { const W = UI.wiz, id = el.dataset.id, i = W.services.indexOf(id); if (i >= 0) W.services.splice(i, 1); else W.services.push(id); W.errors = {}; },
    staff(el) { UI.wiz.staff = el.dataset.id; UI.wiz.slot = null; },
    day(el) { UI.wiz.date = el.dataset.d; UI.wiz.slot = null; },
    slot(el) { UI.wiz.slot = el.dataset.t; UI.wiz.errors = {}; },
    again() { UI.done = null; UI.wiz = freshWiz(); },
    submit() {
      const W = UI.wiz, st = S.settings, E = {};
      const sl = slotsFor(W.date).find((x) => x.start === W.slot);
      if (!W.services.length) E.service = 1;
      if (!sl) E.slot = 1;
      if (!W.name.trim()) E.name = 1;
      const phone = C.normalizePhone(W.phone, st.countryCode);
      if (!C.validPhone(phone)) E.phone = 1;
      if (Object.keys(E).length) { W.errors = E; if (E.slot) W.slot = null; toast(t(E.service ? 'errService' : E.slot ? 'errSlot' : E.name ? 'errName' : 'errPhone')); return; }
      const input = { clientName: W.name, phone, serviceIds: W.services.slice(), staffId: sl.staffId, date: W.date, start: W.slot, notes: W.notes };
      if (linkMode) {
        const tot = C.totals(S, W.services);
        const code = C.encodeRequest(input);
        const dateTxt = fmtDate(W.date);
        const text = (lang === 'ar' ? 'حجز جديد في ' + bizName('ar') : 'New booking at ' + bizName('en')) + '\n' + W.name + '\n' + svcNames(W.services) + '\n' + dateTxt + ' ' + W.slot + '\n' + C.money(st, tot.price, lang) + '\n\n' + code;
        UI.done = { request: { serviceIds: W.services.slice(), price: tot.price, start: W.slot, dateTxt, text } };
      } else {
        const risk = C.clientRisk(S, phone);
        const r = C.addBooking(S, input, { now: nowD() });
        if (!r.ok) { W.errors = { slot: 1 }; W.slot = null; toast(t('errSlot')); return; }
        if (risk === 'high') r.booking.depositAsked = true;
        save(); UI.done = { id: r.booking.id, risk };
      }
      window.scrollTo(0, 0);
    },
    sent(el) { const b = find(el.dataset.id); if (b) { b.confirmSentAt = nowD().getTime(); save(); } },
    copy() {
      const d = UI.done; let msg = '';
      if (d && d.request) msg = d.request.text;
      else if (d && d.id) { const b = find(d.id); if (b) msg = C.messageFor(S, b, 'confirm', lang); }
      if (msg) { copyText(msg).then((ok) => { toast(ok ? t('copied') : copyError()); }); return 'norender'; }
    },
    ics(el) { const b = find(el.dataset.id); if (b) download('booking-' + b.no + '.ics', C.toICS(S, b, lang), 'text/calendar'); },
    tab(el) { UI.tab = el.dataset.v; window.scrollTo(0, 0); },
    sub(el) { UI.sub = el.dataset.v; },
    new() { UI.mode = 'book'; UI.done = null; UI.wiz = freshWiz(); window.scrollTo(0, 0); },
    pin() { const v = document.getElementById('pin').value; if (v === S.settings.pin) UI.unlocked = true; else toast(t('wrongPin')); },
    wa(el) { const b = find(el.dataset.id); if (!b) return; const k = el.dataset.kind; if (k === 'remind') b.remindedAt = nowD().getTime(); if (k === 'confirm') b.confirmSentAt = nowD().getTime(); save(); },
    'toggle-dep'(el) { const b = find(el.dataset.id); if (b) { b.depositPaid = !b.depositPaid; save(); } },
    'toggle-cc'(el) { const b = find(el.dataset.id); if (b) { b.clientConfirmed = !b.clientConfirmed; save(); } },
    'day-step'(el) { UI.day = C.addDays(UI.day || todayS(), Number(el.dataset.n)); },
    'day-today'() { UI.day = todayS(); },
    sfilter(el) { UI.staffFilter = el.dataset.id; },
    resched(el) { const b = find(el.dataset.id); UI.modal = { type: 'resched', data: { id: b.id, date: b.date < todayS() ? todayS() : b.date, staff: b.staffId, slot: null } }; },
    'import-req'() {
      const r = C.decodeRequest(UI.paste);
      if (!r) { UI.pasteMsg = t('importBad'); return; }
      const res = C.addBooking(S, r, { status: 'pending', now: nowD() });
      if (!res.ok) { UI.pasteMsg = res.errors.includes('slot') ? t('importTaken') : t('importBad'); return; }
      const saved = save(); UI.paste = ''; UI.pasteMsg = saved ? t('importOk') : storageMessage(); if (saved) toast(t('importOk'));
    },
    async share() {
      const packed = await C.packSnapshot(C.publicSnapshot(S, nowD()));
      UI.shareLink = location.origin + location.pathname + '#/s/' + packed; render();
    },
    'copy-link'() { copyText(UI.shareLink, '#share-link').then((ok) => toast(ok ? t('copied') : copyError())); return 'norender'; },
    'clear-demo'() { C.clearDemo(S); if (save() && S.mixedLegacyDemo) toast(words('لم تُحذف السجلات القديمة غير المميزة.', 'Older unlabelled bookings were not removed.')); },
    'load-demo'() { if (S.bookings.length) { toast(words('استخدم ملف متصفح منفصلًا لتجربة البيانات.', 'Use a separate browser profile to try demo data.')); return; } C.seedDemo(S, nowD()); save(); },
    'reset-all'() { if (confirm(t('confirmReset'))) { S = configuredDefaults(); storageProtected = false; save(); UI.unlocked = false; lang = S.settings.lang; } },
    'exp-backup'() { download('7agz-backup-' + todayS() + '.json', C.exportBackup(S), 'application/json'); return 'norender'; },
    'exp-brand'() { download('7agz-brand-kit.json', C.exportBrand(S), 'application/json'); return 'norender'; },
    'exp-csv'() { download('bookings-' + todayS() + '.csv', C.bookingsCSV(S, lang), 'text/csv'); return 'norender'; },
    'logo-clear'() { S.settings.logo = { type: 'letter', value: bizName(lang).charAt(0) || '7' }; save(); },
    preset(el) { const p = PRESETS[Number(el.dataset.i)]; S.settings.accent = p[0]; S.settings.ink = p[1]; S.settings.paper = p[2]; save(); },
    'add-closed'() { const v = document.getElementById('closed-new').value; if (C.isValidDate(v) && !S.settings.closedDates.includes(v)) { S.settings.closedDates.push(v); S.settings.closedDates.sort(); save(); } },
    'del-closed'(el) { S.settings.closedDates = S.settings.closedDates.filter((d) => d !== el.dataset.d); save(); },
    'svc-new'() { UI.modal = { type: 'svc', isNew: true, data: { id: C.uid('s'), name: { ar: '', en: '' }, price: 100, dur: 30, cat: { ar: '', en: '' }, active: true } }; },
    'svc-edit'(el) { UI.modal = { type: 'svc', data: JSON.parse(JSON.stringify(S.services.find((s) => s.id === el.dataset.id))) }; },
    'staff-new'() { UI.modal = { type: 'staff', isNew: true, data: { id: C.uid('p'), name: '', services: [], offDays: [5], timeOff: [] } }; },
    'staff-edit'(el) { UI.modal = { type: 'staff', data: JSON.parse(JSON.stringify(S.staff.find((s) => s.id === el.dataset.id))) }; },
    'm-close'() { UI.modal = null; },
    'm-scrim'(el, ev) { if (ev.target === el) UI.modal = null; else return 'norender'; },
    'm-skill'(el) { const a = UI.modal.data.services, id = el.dataset.id, i = a.indexOf(id); if (i >= 0) a.splice(i, 1); else a.push(id); },
    'm-off'(el) { const a = UI.modal.data.offDays, n = Number(el.dataset.i), i = a.indexOf(n); if (i >= 0) a.splice(i, 1); else a.push(n); },
    'm-add-to'() { const v = document.getElementById('to-new').value; const a = UI.modal.data.timeOff; if (C.isValidDate(v) && !a.includes(v)) { a.push(v); a.sort(); } },
    'm-del-to'(el) { UI.modal.data.timeOff = UI.modal.data.timeOff.filter((d) => d !== el.dataset.d); },
    'm-slot'(el) { UI.modal.data.slot = el.dataset.t; UI.modal.data.slotStaff = el.dataset.s; },
    'm-del'() {
      const m = UI.modal;
      if (m.type === 'svc') { S.services = S.services.filter((s) => s.id !== m.data.id); S.staff.forEach((p) => { p.services = p.services.filter((x) => x !== m.data.id); }); }
      else if (m.type === 'staff') { if (S.bookings.some((b) => b.staffId === m.data.id && b.status !== 'cancelled' && b.date >= todayS())) { toast(t('cantMove')); return; } S.staff = S.staff.filter((p) => p.id !== m.data.id); }
      save(); UI.modal = null;
    },
    'm-save'() {
      const m = UI.modal, d = m.data;
      if (m.type === 'svc') {
        d.price = Math.max(0, Number(d.price) || 0); d.dur = Math.max(5, Math.round(Number(d.dur) || 30));
        if (!d.name.ar.trim() && !d.name.en.trim()) { toast(t('errName')); return; }
        if (!d.name.ar.trim()) d.name.ar = d.name.en; if (!d.name.en.trim()) d.name.en = d.name.ar;
        const i = S.services.findIndex((s) => s.id === d.id); if (i >= 0) S.services[i] = d; else S.services.push(d);
      } else if (m.type === 'staff') {
        if (!d.name.trim()) { toast(t('errName')); return; }
        const i = S.staff.findIndex((s) => s.id === d.id); if (i >= 0) S.staff[i] = d; else S.staff.push(d);
      } else if (m.type === 'resched') {
        const b = find(d.id); const r = C.reschedule(S, d.id, d.date, d.slot, d.slotStaff || (d.staff !== 'any' ? d.staff : b.staffId));
        if (!r.ok) { toast(t('cantMove')); return; }
      }
      const saved = save(); UI.modal = null; if (saved) toast(t('saved'));
    }
  };

  function onClick(ev) {
    const el = ev.target.closest('[data-act]'); if (!el) return;
    if (!UI.modal && ['resched', 'svc-new', 'svc-edit', 'staff-new', 'staff-edit'].includes(el.dataset.act)) el.focus({ preventScroll: true });
    let a = el.dataset.act, res;
    if (a.startsWith('status-')) {
      const st = a.slice(7), b = find(el.dataset.id);
      if (b) {
        if (st === 'confirmed' && (b.status === 'noshow' || b.status === 'cancelled')) { if (C.checkBooking(S, b, b.id).length) { toast(t('cantMove')); return; } }
        if (st === 'cancelled' && !confirm(t('actCancel') + '?')) return;
        C.setStatus(S, b.id, st); save();
      }
      render(); return;
    }
    const fn = acts[a]; if (!fn) return;
    res = fn(el, ev);
    if (res && typeof res.then === 'function') { res.catch(() => toast(t('importFail'))); return; }
    if (res === 'norender') return;
    if (el.tagName === 'A') setTimeout(render, 80); else render();
  }

  function onInput(ev) {
    const el = ev.target, W = UI.wiz;
    if (el.dataset.bind && W) { W[el.dataset.bind] = el.value; if (W.errors && W.errors[el.dataset.bind]) { delete W.errors[el.dataset.bind]; el.classList.remove('err'); el.removeAttribute('aria-invalid'); } }
    else if (el.dataset.bindSearch) { UI.search = el.value; render(); }
    else if (el.dataset.bindPaste) UI.paste = el.value;
    else if (el.dataset.m && UI.modal) {
      const m = UI.modal, d = m.data, k = el.dataset.m;
      if (m.type === 'svc') { if (k === 'nameAr') d.name.ar = el.value; else if (k === 'nameEn') d.name.en = el.value; else if (k === 'catAr') d.cat.ar = el.value; else if (k === 'catEn') d.cat.en = el.value; else if (k === 'active') d.active = el.checked; else d[k] = el.value; }
      else if (m.type === 'staff') d[k] = el.value;
    }
  }

  function onChange(ev) {
    const el = ev.target;
    if (el.dataset.bindDay) { if (C.isValidDate(el.value)) { UI.day = el.value; render(); } return; }
    if (el.dataset.m && UI.modal && UI.modal.type === 'resched') { UI.modal.data[el.dataset.m] = el.value; UI.modal.data.slot = null; render(); return; }
    if (el.dataset.logoFile) { const f = el.files[0]; if (f) readLogo(f); return; }
    if (el.dataset.import) { const f = el.files[0]; if (f) readImport(f, el.dataset.import); return; }
    if (el.dataset.path) {
      const p = el.dataset.path, ty = el.dataset.type; let v = el.type === 'checkbox' ? el.checked : el.value;
      if (ty === 'num') { v = Number(v); if (!isFinite(v)) return; }
      const st = S.settings;
      if (p === 'name.ar' || p === 'name.en') { const nm = String(st.name).split('|').map((x) => x.trim()); if (p === 'name.ar') nm[0] = v; else nm[1] = v; st.name = (nm[0] || '') + ' | ' + (nm[1] || ''); }
      else if (p === 'logo.letter') { st.logo = { type: 'letter', value: v || bizName(lang).charAt(0) || '7' }; }
      else if (p === 'phone') st.phone = C.normalizePhone(v, st.countryCode) || v.replace(/\D/g, '');
      else if (p === 'pin') st.pin = v.replace(/\D/g, '').slice(0, 8);
      else if (['accent', 'ink', 'paper'].includes(p)) st[p] = C.sanitizeColor(v, st[p]);
      else if (ty === 'num') { const lim = { step: [5, 240], lead: [0, 10080], advanceDays: [1, 45], cancelHours: [0, 720], reminderHours: [1, 168], riskNoShows: [1, 20], depositAmount: [0, 1e6] }[p]; setPath(st, p, lim ? Math.min(lim[1], Math.max(lim[0], v)) : v); }
      else setPath(st, p, v);
      if (p === 'lang') { lang = v; try { localStorage.setItem(LKEY, lang); } catch (e) { /* noop */ } }
      if (save()) toast(t('saved')); render();
    }
  }

  function readLogo(file) {
    if (!/^image\/(png|jpeg|gif|webp)$/.test(file.type) || file.size > 5_000_000) { toast(t('importFail')); return; }
    const img = new Image(), url = URL.createObjectURL(file);
    img.onload = () => {
      const c = document.createElement('canvas'); c.width = c.height = 128; const x = c.getContext('2d');
      const s = Math.min(img.width, img.height); x.drawImage(img, (img.width - s) / 2, (img.height - s) / 2, s, s, 0, 0, 128, 128);
      S.settings.logo = { type: 'image', value: c.toDataURL('image/png') }; URL.revokeObjectURL(url); const saved = save(); render(); if (saved) toast(t('saved'));
    };
    img.onerror = () => { URL.revokeObjectURL(url); toast(t('importFail')); };
    img.src = url;
  }
  function readImport(file, kind) {
    const fr = new FileReader();
    fr.onload = () => {
      const txt = String(fr.result);
      if (kind === 'backup') { const r = C.importBackup(txt); if (!r.ok) { toast(t('importFail')); return; } if (!confirm(t('confirmRestore'))) return; S = r.state; }
      else { const r = C.importBrand(S, txt); if (!r.ok) { toast(t('importFail')); return; } }
      lang = S.settings.lang || lang; const saved = save(); render(); if (saved) toast(t('importDone'));
    };
    fr.onerror = () => toast(t('importFail'));
    if (file.size > 10_000_000) { toast(t('importFail')); return; }
    fr.readAsText(file);
  }

  function onKey(ev) {
    if (ev.key === 'Enter' && ev.target.dataset?.enter === 'pin') { acts.pin(); render(); }
    if (!UI.modal) return;
    if (ev.key === 'Escape') { ev.preventDefault(); UI.modal = null; render(); return; }
    if (ev.key !== 'Tab') return;
    const dialog = $app.querySelector('.modal');
    const stops = [...dialog.querySelectorAll('button, input, select, textarea, a[href]')].filter((el) => !el.disabled && el.getClientRects().length);
    const first = stops[0], last = stops.at(-1), current = document.activeElement;
    if (!first || current === dialog || (ev.shiftKey ? current === first : current === last)) {
      ev.preventDefault(); (ev.shiftKey ? last || dialog : first || dialog).focus();
    }
  }

  // ---------- boot ----------
  async function boot() {
    try { lang = localStorage.getItem(LKEY) || ''; localStorage.removeItem(GKEY); } catch { /* Storage may be blocked */ }
    const h = location.hash || '';
    if (h.startsWith('#/s/')) {
      linkMode = true;
      const snap = await C.unpackSnapshot(h.slice(4));
      if (!snap) { linkError = true; S = C.defaultState(); lang = lang || 'ar'; }
      else { S = { settings: Object.assign(C.defaultState().settings, snap.settings), services: snap.services, staff: snap.staff, bookings: [], busy: snap.busy || [] }; }
    } else load();
    if (lang !== 'ar' && lang !== 'en') lang = S.settings.lang === 'en' ? 'en' : 'ar';
    UI.wiz = freshWiz();
    document.addEventListener('click', onClick); document.addEventListener('input', onInput); document.addEventListener('change', onChange); document.addEventListener('keydown', onKey);
    render();
    scheme.addEventListener('change', applyTheme);
    if ('serviceWorker' in navigator && /^https?:/.test(location.protocol)) navigator.serviceWorker.register('sw.js').catch(() => {});
  }
  boot();
})();
