/* 7agz core: pure logic, no DOM. Works in browser (window.Core) and Node (module.exports). */
(function (root) {
  'use strict';

  const DAY_MS = 86400000;

  // ---------- time helpers ----------
  const pad = (n) => String(n).padStart(2, '0');
  const toMin = (hhmm) => { const [h, m] = String(hhmm).split(':').map(Number); return h * 60 + (m || 0); };
  const fromMin = (m) => pad(Math.floor(m / 60)) + ':' + pad(m % 60);
  const dateStr = (d) => d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate());
  const parseDate = (s) => { const [y, m, d] = s.split('-').map(Number); return new Date(y, m - 1, d); };
  const addDays = (s, n) => { const d = parseDate(s); d.setDate(d.getDate() + n); return dateStr(d); };
  const weekday = (s) => parseDate(s).getDay();
  const isValidDate = (s) => /^\d{4}-\d{2}-\d{2}$/.test(s) && dateStr(parseDate(s)) === s;
  const isValidTime = (s) => /^([01]\d|2[0-3]):[0-5]\d$/.test(s);
  const stamp = (date, hhmm) => { const d = parseDate(date); const m = toMin(hhmm); d.setHours(0, m, 0, 0); return d.getTime(); };
  const uid = (p) => (p || 'x') + Math.random().toString(36).slice(2, 8) + Date.now().toString(36).slice(-3);

  // ---------- defaults ----------
  const defaultHours = () => {
    const h = {};
    for (let i = 0; i < 7; i++) h[i] = { open: i !== 5, from: '10:00', to: '21:00' };
    return h;
  };

  const DEFAULT_TEMPLATES = {
    confirm: {
      ar: 'أهلاً {name} 👋\nتم تأكيد حجزك في {business}\n✂️ {service}\n📅 {date} الساعة {time}\n💵 {price}\n📍 {address}\nلو مش هتقدر تيجي رجاءً قولنا قبل الموعد بـ {cancelHours} ساعة. ردّ بـ "تمام" لتأكيد حضورك.',
      en: 'Hi {name} 👋\nYour booking at {business} is confirmed.\n✂️ {service}\n📅 {date} at {time}\n💵 {price}\n📍 {address}\nIf you cannot make it, please tell us at least {cancelHours} hours before. Reply "OK" to confirm you are coming.'
    },
    remind: {
      ar: 'تذكير بموعدك يا {name} ⏰\n{business}: {service}\n📅 {date} الساعة {time}\nردّ بـ "تمام" لتأكيد الحضور، أو "إلغاء" لو مش هتقدر عشان نعطي الميعاد لحد تاني.',
      en: 'Reminder for your appointment, {name} ⏰\n{business}: {service}\n📅 {date} at {time}\nReply "OK" to confirm, or "cancel" if you cannot come so we can offer the slot to someone else.'
    },
    noshow: {
      ar: 'يا {name}، فاتك موعدك النهاردة في {business} ({time}). تحب نحجزلك ميعاد جديد؟',
      en: 'Hi {name}, we missed you today at {business} ({time}). Would you like to rebook?'
    },
    thanks: {
      ar: 'شكراً {name} على زيارتك لـ {business} 🌿 نتشرف بيك تاني.',
      en: 'Thank you {name} for visiting {business} 🌿 See you again soon.'
    }
  };

  const defaultState = () => ({
    v: 1,
    settings: {
      name: 'صالون النخلة | Nakhla Salon',
      tagline: { ar: 'احجز موعدك في أقل من دقيقة', en: 'Book your visit in under a minute' },
      about: { ar: 'قص، صبغة، عناية. مواعيد دقيقة وبدون انتظار.', en: 'Cuts, colour, care. Exact appointments, no waiting.' },
      address: { ar: 'شارع الجمهورية، الإسكندرية', en: 'El-Gomhoreya St, Alexandria' },
      logo: { type: 'letter', value: 'ن' },
      accent: '#c8553d', ink: '#1f2a24', paper: '#f6efe3',
      currency: { code: 'EGP', symbol: { ar: 'ج.م', en: 'EGP' }, position: 'after' },
      lang: 'ar', digits: 'latin',
      phone: '201000000000', countryCode: '20',
      step: 30, lead: 60, advanceDays: 30, cancelHours: 3, reminderHours: 24,
      hours: defaultHours(), closedDates: [], breakFrom: '', breakTo: '',
      pin: '',
      riskNoShows: 2, depositAmount: 50, depositNote: { ar: 'عربون ٥٠ ج.م لتأكيد الحجز', en: 'A 50 EGP deposit confirms the booking' },
      templates: JSON.parse(JSON.stringify(DEFAULT_TEMPLATES))
    },
    services: [
      { id: 's1', name: { ar: 'قص شعر', en: 'Haircut' }, price: 150, dur: 30, cat: { ar: 'شعر', en: 'Hair' }, active: true },
      { id: 's2', name: { ar: 'حلاقة دقن', en: 'Beard trim' }, price: 80, dur: 20, cat: { ar: 'شعر', en: 'Hair' }, active: true },
      { id: 's3', name: { ar: 'صبغة', en: 'Colour' }, price: 450, dur: 90, cat: { ar: 'لون', en: 'Colour' }, active: true },
      { id: 's4', name: { ar: 'بروتين', en: 'Keratin' }, price: 900, dur: 120, cat: { ar: 'عناية', en: 'Care' }, active: true },
      { id: 's5', name: { ar: 'تنظيف بشرة', en: 'Facial' }, price: 300, dur: 60, cat: { ar: 'عناية', en: 'Care' }, active: true }
    ],
    staff: [
      { id: 'p1', name: 'Mona', services: [], offDays: [5], timeOff: [] },
      { id: 'p2', name: 'Karim', services: [], offDays: [5], timeOff: [] }
    ],
    bookings: [],
    seq: 0
  });

  // ---------- validation / normalisation ----------
  function normalizePhone(raw, cc) {
    let d = String(raw || '').replace(/[^\d+]/g, '');
    // Arabic-Indic digits
    d = String(raw || '').replace(/[٠-٩]/g, (c) => c.charCodeAt(0) - 1632).replace(/[۰-۹]/g, (c) => c.charCodeAt(0) - 1776).replace(/[^\d+]/g, '');
    if (!d) return '';
    if (d.startsWith('+')) return d.slice(1).replace(/\D/g, '');
    if (d.startsWith('00')) return d.slice(2);
    cc = String(cc || '20');
    if (d.startsWith('0')) return cc + d.slice(1);
    if (d.startsWith(cc) && d.length >= cc.length + 8) return d;
    return cc + d;
  }
  const validPhone = (p) => /^\d{9,15}$/.test(p);
  /** The shop WhatsApp number is usable only when it is valid and not the factory placeholder. */
  const shopPhoneOk = (settings) => validPhone(String(settings.phone || '')) && String(settings.phone) !== '201000000000';

  function serviceName(s, lang) { return (s.name && (s.name[lang] || s.name.en || s.name.ar)) || ''; }

  function totals(state, serviceIds) {
    let dur = 0, price = 0;
    for (const id of serviceIds) {
      const s = state.services.find((x) => x.id === id);
      if (s) { dur += Number(s.dur) || 0; price += Number(s.price) || 0; }
    }
    return { dur, price };
  }

  function staffCanDo(person, serviceIds) {
    if (!person.services || person.services.length === 0) return true;
    return serviceIds.every((id) => person.services.includes(id));
  }

  // ---------- availability ----------
  const ACTIVE = new Set(['pending', 'confirmed', 'arrived']);
  const blocking = (b) => b.status !== 'cancelled' && b.status !== 'noshow';
  const overlaps = (a0, a1, b0, b1) => a0 < b1 && b0 < a1;

  function dayWindow(settings, date) {
    if (!isValidDate(date)) return null;
    if ((settings.closedDates || []).includes(date)) return null;
    const h = settings.hours[weekday(date)];
    if (!h || !h.open) return null;
    return { from: toMin(h.from), to: toMin(h.to) };
  }

  function staffFree(state, person, date, start, dur, ignoreId) {
    const w = dayWindow(state.settings, date);
    if (!w) return false;
    if (start < w.from || start + dur > w.to) return false;
    const br = state.settings.breakFrom && state.settings.breakTo && isValidTime(state.settings.breakFrom) && isValidTime(state.settings.breakTo) ? [toMin(state.settings.breakFrom), toMin(state.settings.breakTo)] : null;
    if (br && br[1] > br[0] && overlaps(start, start + dur, br[0], br[1])) return false;
    if ((person.offDays || []).includes(weekday(date))) return false;
    if ((person.timeOff || []).includes(date)) return false;
    for (const b of state.bookings) {
      if (b.id === ignoreId || b.staffId !== person.id || b.date !== date || !blocking(b)) continue;
      if (overlaps(start, start + dur, toMin(b.start), toMin(b.start) + b.dur)) return false;
    }
    // external busy blocks (from shared link snapshot)
    for (const x of state.busy || []) {
      if (x.s !== person.id || x.d !== date) continue;
      if (overlaps(start, start + dur, x.f, x.t)) return false;
    }
    return true;
  }

  /** Returns [{start:'HH:MM', staffId}] for the date. staffId 'any' picks the first free person. */
  function availableSlots(state, { date, serviceIds, staffId, now, duration }) {
    const out = [];
    const dur = duration ?? totals(state, serviceIds).dur;
    if (!dur || !serviceIds.length) return out;
    const settings = state.settings;
    const w = dayWindow(settings, date);
    if (!w) return out;
    const nowTs = (now instanceof Date ? now : new Date()).getTime();
    const today = dateStr(new Date(nowTs));
    if (date < today) return out;
    if (date > addDays(today, settings.advanceDays || 30)) return out;
    const people = state.staff.filter((p) => (staffId && staffId !== 'any' ? p.id === staffId : true) && staffCanDo(p, serviceIds));
    const step = Math.max(5, Number(settings.step) || 30);
    for (let t = w.from; t + dur <= w.to; t += step) {
      if (stamp(date, fromMin(t)) < nowTs + (settings.lead || 0) * 60000) continue;
      const p = people.find((q) => staffFree(state, q, date, t, dur));
      if (p) out.push({ start: fromMin(t), staffId: p.id });
    }
    return out;
  }

  function checkBooking(state, b, ignoreId) {
    const errors = [];
    if (!b.clientName || !String(b.clientName).trim()) errors.push('name');
    if (!validPhone(b.phone)) errors.push('phone');
    const ids = b.serviceIds;
    if (!Array.isArray(ids) || !ids.length || new Set(ids).size !== ids.length ||
        ids.some((id) => !state.services.some((s) => s.id === id && (ignoreId || s.active !== false)))) errors.push('service');
    if (!isValidDate(b.date)) errors.push('date');
    if (!isValidTime(b.start)) errors.push('time');
    const person = state.staff.find((p) => p.id === b.staffId);
    if (!person || (Array.isArray(ids) && !staffCanDo(person, ids))) errors.push('staff');
    if (!errors.length) {
      const dur = ignoreId && Number.isFinite(b.dur) ? b.dur : totals(state, ids).dur;
      if (!staffFree(state, person, b.date, toMin(b.start), dur, ignoreId)) errors.push('slot');
    }
    return errors;
  }

  function addBooking(state, input, opts) {
    opts = opts || {};
    const errors = checkBooking(state, input);
    if (errors.length) return { ok: false, errors };
    const { dur, price } = totals(state, input.serviceIds);
    state.seq = (state.seq || 0) + 1;
    const b = {
      id: uid('b'), no: state.seq,
      clientName: String(input.clientName).trim(), phone: input.phone,
      serviceIds: input.serviceIds.slice(), staffId: input.staffId,
      date: input.date, start: input.start, dur, price,
      status: opts.status || 'confirmed', notes: input.notes || '',
      createdAt: (opts.now || new Date()).getTime(),
      clientConfirmed: false, remindedAt: null, confirmSentAt: null, depositPaid: false, depositAsked: !!input.depositAsked
    };
    state.bookings.push(b);
    return { ok: true, booking: b };
  }

  const STATUSES = ['pending', 'confirmed', 'arrived', 'done', 'noshow', 'cancelled'];
  function setStatus(state, id, status) {
    if (!STATUSES.includes(status)) return false;
    const b = state.bookings.find((x) => x.id === id);
    if (!b) return false;
    b.status = status;
    return true;
  }

  function reschedule(state, id, date, start, staffId) {
    const b = state.bookings.find((x) => x.id === id);
    if (!b) return { ok: false, errors: ['missing'] };
    const probe = Object.assign({}, b, { date, start, staffId: staffId || b.staffId });
    const errors = checkBooking(state, probe, id);
    if (errors.length) return { ok: false, errors };
    b.date = date; b.start = start; b.staffId = probe.staffId; b.remindedAt = null; b.clientConfirmed = false;
    if (b.status === 'noshow') b.status = 'confirmed';
    return { ok: true, booking: b };
  }

  // ---------- clients & no-show risk ----------
  function clients(state) {
    const map = new Map();
    for (const b of state.bookings) {
      let c = map.get(b.phone);
      if (!c) { c = { phone: b.phone, name: b.clientName, visits: 0, noShows: 0, cancelled: 0, spent: 0, last: '', bookings: 0 }; map.set(b.phone, c); }
      c.bookings++;
      if (b.date >= c.last) { c.last = b.date; c.name = b.clientName; }
      if (b.status === 'done') { c.visits++; c.spent += b.price; }
      if (b.status === 'noshow') c.noShows++;
      if (b.status === 'cancelled') c.cancelled++;
    }
    const list = [...map.values()];
    for (const c of list) c.risk = riskLevel(c, state.settings);
    return list.sort((a, b) => (a.last < b.last ? 1 : -1));
  }

  function riskLevel(c, settings) {
    const limit = Math.max(1, Number(settings.riskNoShows) || 2);
    if (c.noShows >= limit) return 'high';
    if (c.noShows >= 1 || c.cancelled >= 3) return 'medium';
    return 'low';
  }

  function clientRisk(state, phone) {
    const c = clients(state).find((x) => x.phone === phone);
    return c ? c.risk : 'low';
  }

  function stats(state, from, to) {
    const inRange = state.bookings.filter((b) => (!from || b.date >= from) && (!to || b.date <= to));
    const s = { total: inRange.length, done: 0, noshow: 0, cancelled: 0, upcoming: 0, revenue: 0, lost: 0 };
    for (const b of inRange) {
      if (b.status === 'done') { s.done++; s.revenue += b.price; }
      else if (b.status === 'noshow') { s.noshow++; s.lost += b.price; }
      else if (b.status === 'cancelled') s.cancelled++;
      else s.upcoming++;
    }
    const finished = s.done + s.noshow;
    s.noShowRate = finished ? Math.round((s.noshow / finished) * 1000) / 10 : 0;
    return s;
  }

  // ---------- reminders ----------
  /** bookings that should get a reminder now: active, within reminderHours, not reminded yet, in the future */
  function reminderQueue(state, now) {
    const nowTs = (now || new Date()).getTime();
    const win = (state.settings.reminderHours || 24) * 3600000;
    return state.bookings
      .filter((b) => (b.status === 'confirmed' || b.status === 'pending') && !b.remindedAt)
      .map((b) => ({ b, at: stamp(b.date, b.start) }))
      .filter((x) => x.at > nowTs && x.at - nowTs <= win)
      .sort((a, b) => a.at - b.at)
      .map((x) => x.b);
  }

  /** Appointments whose end time has passed but still say pending/confirmed: the owner must record the outcome (this is what keeps no-show stats honest). */
  function needsOutcome(state, now) {
    const nowTs = (now || new Date()).getTime();
    return state.bookings
      .filter((b) => (b.status === 'confirmed' || b.status === 'pending' || b.status === 'arrived') && stamp(b.date, b.start) + b.dur * 60000 < nowTs)
      .sort((a, b) => (a.date + a.start < b.date + b.start ? -1 : 1));
  }

  // ---------- messages ----------
  function fill(tpl, vars) {
    return String(tpl).replace(/\{(\w+)\}/g, (m, k) => (k in vars ? vars[k] : m));
  }

  function money(settings, amount, lang) {
    const c = settings.currency;
    const sym = (c.symbol && (c.symbol[lang] || c.symbol.en || c.symbol.ar)) || c.code;
    const n = Number(amount) || 0;
    const txt = Number.isInteger(n) ? String(n) : n.toFixed(2);
    return c.position === 'before' ? sym + ' ' + txt : txt + ' ' + sym;
  }

  function messageFor(state, booking, kind, lang) {
    const st = state.settings;
    const tpl = (st.templates[kind] && (st.templates[kind][lang] || st.templates[kind].en)) || '';
    const person = state.staff.find((p) => p.id === booking.staffId);
    const names = booking.serviceIds.map((id) => { const s = state.services.find((x) => x.id === id); return s ? serviceName(s, lang) : ''; }).filter(Boolean).join(' + ');
    const dateTxt = (() => {
      try { return new Intl.DateTimeFormat(lang === 'ar' ? 'ar-EG-u-nu-latn' : 'en-GB', { weekday: 'long', day: 'numeric', month: 'long' }).format(parseDate(booking.date)); }
      catch (e) { return booking.date; }
    })();
    const biz = String(st.name).split('|')[lang === 'ar' ? 0 : 1];
    return fill(tpl, {
      name: booking.clientName, service: names, date: dateTxt, time: booking.start,
      business: (biz || st.name).trim(), price: money(st, booking.price, lang),
      address: (st.address && (st.address[lang] || st.address.en)) || '', staff: person ? person.name : '',
      cancelHours: String(st.cancelHours)
    });
  }

  const waLink = (phone, text) => 'https://wa.me/' + phone + '?text=' + encodeURIComponent(text);

  // ---------- calendar file ----------
  function icsEscape(s) { return String(s).replace(/\\/g, '\\\\').replace(/\n/g, '\\n').replace(/,/g, '\\,').replace(/;/g, '\\;'); }
  function icsTime(date, hhmm) { return date.replace(/-/g, '') + 'T' + hhmm.replace(':', '') + '00'; }
  function toICS(state, booking, lang) {
    const end = fromMin(Math.min(1439, toMin(booking.start) + booking.dur));
    const names = booking.serviceIds.map((id) => { const s = state.services.find((x) => x.id === id); return s ? serviceName(s, lang) : ''; }).join(' + ');
    const biz = String(state.settings.name).split('|')[lang === 'ar' ? 0 : 1] || state.settings.name;
    return [
      'BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//7agz//EN', 'CALSCALE:GREGORIAN', 'BEGIN:VEVENT',
      'UID:' + booking.id + '@7agz', 'DTSTAMP:' + new Date(booking.createdAt).toISOString().replace(/[-:]/g, '').slice(0, 15) + 'Z',
      'DTSTART:' + icsTime(booking.date, booking.start), 'DTEND:' + icsTime(booking.date, end),
      'SUMMARY:' + icsEscape(names + ' - ' + biz.trim()),
      'LOCATION:' + icsEscape((state.settings.address && state.settings.address[lang]) || ''),
      'BEGIN:VALARM', 'TRIGGER:-PT60M', 'ACTION:DISPLAY', 'DESCRIPTION:' + icsEscape(biz.trim()), 'END:VALARM',
      'END:VEVENT', 'END:VCALENDAR'
    ].join('\r\n');
  }

  // ---------- CSV ----------
  function csvCell(v) {
    let s = String(v == null ? '' : v);
    if (/^[\t\r\n]|^\s*[=+\-@]/.test(s)) s = "'" + s; // spreadsheet formula guard
    return /[",\n\r]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s;
  }
  function bookingsCSV(state, lang) {
    const head = ['no', 'date', 'start', 'duration_min', 'client', 'phone', 'services', 'staff', 'price', 'status', 'notes', 'data_scope'];
    const rows = state.bookings.slice().sort((a, b) => (a.date + a.start < b.date + b.start ? -1 : 1)).map((b) => {
      const names = b.serviceIds.map((id) => { const s = state.services.find((x) => x.id === id); return s ? serviceName(s, lang) : id; }).join(' + ');
      const p = state.staff.find((x) => x.id === b.staffId);
      return [b.no, b.date, b.start, b.dur, b.clientName, b.phone, names, p ? p.name : '', b.price, b.status, b.notes, b.demo ? 'demo' : state.mixedLegacyDemo ? 'unclassified' : 'local'];
    });
    return '\ufeff' + [head, ...rows].map((r) => r.map(csvCell).join(',')).join('\r\n');
  }

  // ---------- share link & booking requests ----------
  const b64u = {
    enc(str) {
      const bytes = new TextEncoder().encode(str);
      let bin = ''; bytes.forEach((x) => (bin += String.fromCharCode(x)));
      return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
    },
    dec(s) {
      s = s.replace(/-/g, '+').replace(/_/g, '/'); while (s.length % 4) s += '=';
      const bin = atob(s); const bytes = new Uint8Array(bin.length);
      for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
      return new TextDecoder().decode(bytes);
    }
  };

  /** Public snapshot: everything a customer needs, nothing private (no PIN, no client data). */
  function publicSnapshot(state, now) {
    const st = JSON.parse(JSON.stringify(state.settings));
    delete st.pin; delete st.templates; delete st.depositNote;
    if (st.logo && st.logo.type === 'image') st.logo = { type: 'letter', value: String(st.name).trim().charAt(0) || '7' }; // images are too big for a link
    const today = dateStr(now || new Date());
    const busy = state.bookings.filter((b) => blocking(b) && b.date >= today)
      .map((b) => ({ s: b.staffId, d: b.date, f: toMin(b.start), t: toMin(b.start) + b.dur }));
    return { v: 1, settings: st, services: state.services.filter((s) => s.active !== false), staff: state.staff, busy, at: (now || new Date()).getTime() };
  }

  async function packSnapshot(snap) {
    const json = JSON.stringify(snap);
    if (typeof CompressionStream !== 'undefined') {
      try {
        const cs = new CompressionStream('deflate-raw');
        const w = cs.writable.getWriter(); w.write(new TextEncoder().encode(json)); w.close();
        const buf = new Uint8Array(await new Response(cs.readable).arrayBuffer());
        let bin = ''; buf.forEach((x) => (bin += String.fromCharCode(x)));
        return 'z.' + btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
      } catch (e) { /* fall through */ }
    }
    return 'p.' + b64u.enc(json);
  }

  async function unpackSnapshot(str) {
    try {
      const kind = str.slice(0, 2); const body = str.slice(2);
      let json;
      if (kind === 'p.') json = b64u.dec(body);
      else if (kind === 'z.') {
        let s = body.replace(/-/g, '+').replace(/_/g, '/'); while (s.length % 4) s += '=';
        const bin = atob(s); const bytes = new Uint8Array(bin.length);
        for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
        const ds = new DecompressionStream('deflate-raw');
        const w = ds.writable.getWriter(); w.write(bytes); w.close();
        json = new TextDecoder().decode(await new Response(ds.readable).arrayBuffer());
      } else return null;
      const snap = JSON.parse(json);
      if (!snap || snap.v !== 1 || !snap.settings || !Array.isArray(snap.services) || !Array.isArray(snap.staff)) return null;
      return snap;
    } catch (e) { return null; }
  }

  function encodeRequest(req) {
    return '7AGZ:' + b64u.enc(JSON.stringify({ n: req.clientName, p: req.phone, s: req.serviceIds, st: req.staffId, d: req.date, t: req.start, x: req.notes || '' }));
  }
  function decodeRequest(text) {
    if (typeof text !== 'string' || text.length > 24_000) return null;
    const m = /7AGZ:([A-Za-z0-9_-]+)/.exec(text);
    if (!m || m[1].length > 8192) return null;
    try {
      const o = JSON.parse(b64u.dec(m[1]));
      if (!o || typeof o.n !== 'string' || !Array.isArray(o.s) || o.s.length > 100) return null;
      return { clientName: o.n.slice(0, 80), phone: String(o.p || '').replace(/\D/g, ''), serviceIds: o.s.map(String), staffId: String(o.st || ''), date: String(o.d || ''), start: String(o.t || ''), notes: String(o.x || '').slice(0, 300) };
    } catch (e) { return null; }
  }


  // ---------- deep sanitising (stored state and imports) ----------
  const txt = (v, max, fb) => (typeof v === 'string' ? v.slice(0, max) : fb);
  const bi = (v, max, fb) => {
    const base = fb || { ar: '', en: '' };
    if (typeof v === 'string') return { ar: v.slice(0, max), en: v.slice(0, max) };
    if (!v || typeof v !== 'object') return Object.assign({}, base);
    return { ar: txt(v.ar, max, base.ar), en: txt(v.en, max, base.en) };
  };
  const num = (v, lo, hi, fb) => { const n = Number(v); return isFinite(n) && n >= lo && n <= hi ? n : fb; };
  function sanitizeServices(list) {
    const seen = new Set(), out = [];
    (Array.isArray(list) ? list : []).forEach((x) => {
      if (!x || typeof x !== 'object') return;
      const id = txt(String(x.id == null ? '' : x.id), 40, '').replace(/[^\w-]/g, '');
      const name = bi(x.name, 60, { ar: '', en: '' });
      const dur = num(x.dur, 5, 600, 0), price = num(x.price, 0, 1e7, null);
      if (!id || seen.has(id) || (!name.ar && !name.en) || !dur || price === null) return;
      seen.add(id);
      out.push({ id, name, price, dur: Math.round(dur), cat: bi(x.cat, 40, { ar: '', en: '' }), active: x.active !== false });
    });
    return out;
  }
  function sanitizeStaff(list, serviceIds) {
    const seen = new Set(), out = [];
    (Array.isArray(list) ? list : []).forEach((p) => {
      if (!p || typeof p !== 'object') return;
      const id = txt(String(p.id == null ? '' : p.id), 40, '').replace(/[^\w-]/g, '');
      const name = txt(p.name, 60, '').trim();
      if (!id || !name || seen.has(id)) return;
      seen.add(id);
      out.push({
        id, name,
        services: (Array.isArray(p.services) ? p.services : []).map(String).filter((x) => !serviceIds || serviceIds.has(x)),
        offDays: (Array.isArray(p.offDays) ? p.offDays : []).map(Number).filter((n) => Number.isInteger(n) && n >= 0 && n <= 6),
        timeOff: (Array.isArray(p.timeOff) ? p.timeOff : []).filter((d) => typeof d === 'string' && isValidDate(d))
      });
    });
    return out;
  }
  function sanitizeHours(h) {
    const out = defaultHours(), src = h && typeof h === 'object' ? h : {};
    for (let i = 0; i < 7; i++) {
      const x = src[i];
      if (!x || typeof x !== 'object') continue;
      const from = isValidTime(x.from) ? x.from : out[i].from, to = isValidTime(x.to) ? x.to : out[i].to;
      out[i] = toMin(to) > toMin(from) ? { open: !!x.open, from, to } : { open: false, from: out[i].from, to: out[i].to };
    }
    return out;
  }
  function sanitizeSettings(raw) {
    const d = defaultState().settings, s = raw && typeof raw === 'object' ? raw : {};
    const o = Object.assign({}, d);
    o.name = txt(s.name, 80, d.name).trim() || d.name;
    ['tagline', 'about', 'address', 'depositNote'].forEach((k) => { o[k] = bi(s[k], 300, d[k]); });
    const lg = s.logo && typeof s.logo === 'object' ? s.logo : {};
    o.logo = lg.type === 'image' && typeof lg.value === 'string' && /^data:image\/(png|jpeg|webp|svg\+xml|gif);base64,[A-Za-z0-9+\/=]+$/.test(lg.value) && lg.value.length < 400000
      ? { type: 'image', value: lg.value } : { type: 'letter', value: (txt(lg.value, 4, '') && lg.type === 'letter') ? lg.value : Array.from(o.name)[0] || 'ن' };
    o.accent = sanitizeColor(s.accent, d.accent); o.ink = sanitizeColor(s.ink, d.ink); o.paper = sanitizeColor(s.paper, d.paper);
    const cu = s.currency && typeof s.currency === 'object' ? s.currency : {};
    o.currency = { code: txt(cu.code, 8, d.currency.code), symbol: bi(cu.symbol, 8, d.currency.symbol), position: cu.position === 'before' ? 'before' : 'after' };
    o.lang = s.lang === 'en' ? 'en' : 'ar'; o.digits = s.digits === 'arabic' ? 'arabic' : 'latin';
    o.countryCode = String(s.countryCode == null ? d.countryCode : s.countryCode).replace(/\D/g, '').slice(0, 4) || d.countryCode;
    o.phone = String(s.phone == null ? d.phone : s.phone).replace(/\D/g, '').slice(0, 15);
    o.step = [10, 15, 20, 30, 45, 60].includes(Number(s.step)) ? Number(s.step) : num(s.step, 5, 120, d.step);
    o.lead = num(s.lead, 0, 24 * 60 * 30, d.lead); o.advanceDays = Math.round(num(s.advanceDays, 1, 365, d.advanceDays));
    o.cancelHours = num(s.cancelHours, 0, 720, d.cancelHours); o.reminderHours = num(s.reminderHours, 0, 720, d.reminderHours);
    o.hours = sanitizeHours(s.hours);
    o.closedDates = (Array.isArray(s.closedDates) ? s.closedDates : []).filter((x) => typeof x === 'string' && isValidDate(x)).slice(0, 400);
    o.breakFrom = isValidTime(s.breakFrom) ? s.breakFrom : ''; o.breakTo = isValidTime(s.breakTo) ? s.breakTo : '';
    o.pin = /^\d{4,8}$/.test(String(s.pin || '')) ? String(s.pin) : '';
    o.riskNoShows = Math.round(num(s.riskNoShows, 1, 99, d.riskNoShows)); o.depositAmount = num(s.depositAmount, 0, 1e7, d.depositAmount);
    const tp = s.templates && typeof s.templates === 'object' ? s.templates : {};
    o.templates = {};
    Object.keys(d.templates).forEach((k) => { o.templates[k] = bi(tp[k], 600, d.templates[k]); });
    return o;
  }
  function sanitizeBookings(list, state) {
    const seen = new Set(), out = [];
    (Array.isArray(list) ? list : []).forEach((b) => {
      if (!b || typeof b !== 'object') return;
      const id = txt(String(b.id == null ? '' : b.id), 40, '').replace(/[^\w-]/g, '');
      if (!id || seen.has(id) || !isValidDate(String(b.date)) || !isValidTime(String(b.start)) || !STATUSES.includes(b.status)) return;
      const serviceIds = (Array.isArray(b.serviceIds) ? b.serviceIds : []).map(String);
      seen.add(id);
      out.push({
        id, no: Math.round(num(b.no, 0, 1e9, 0)), clientName: txt(b.clientName, 80, '').trim() || '?', phone: String(b.phone || '').replace(/\D/g, '').slice(0, 15),
        serviceIds, staffId: String(b.staffId == null ? '' : b.staffId), date: b.date, start: b.start, dur: num(b.dur, 1, 1440, 30), price: num(b.price, 0, 1e9, 0),
        status: b.status, notes: txt(b.notes, 300, ''), createdAt: num(b.createdAt, 0, 8.64e15, 0),
        clientConfirmed: !!b.clientConfirmed, remindedAt: num(b.remindedAt, 0, 8.64e15, null), confirmSentAt: num(b.confirmSentAt, 0, 8.64e15, null),
        depositPaid: !!b.depositPaid, depositAsked: !!b.depositAsked, ...(b.demo === true ? { demo: true } : {})
      });
    });
    return out;
  }
  /** Rebuild a safe state from untrusted data (a backup file or old storage). Never throws. */
  function sanitizeState(raw) {
    const r = raw && typeof raw === 'object' ? raw : {};
    const services = sanitizeServices(r.services), ids = new Set(services.map((x) => x.id));
    const staff = sanitizeStaff(r.staff, ids);
    const bookings = sanitizeBookings(r.bookings);
    const maxNo = bookings.reduce((m, b) => Math.max(m, b.no), 0);
    const out = { v: 1, settings: sanitizeSettings(r.settings), services, staff, bookings, seq: Math.max(maxNo, Math.round(num(r.seq, 0, 1e9, 0))) };
    if (r.demo === true) out.demo = true;
    if (r.mixedLegacyDemo === true || (r.demo === true && r.demoTagged !== true)) out.mixedLegacyDemo = true;
    if (r.demoTagged === true) out.demoTagged = true;
    return out;
  }

  // ---------- backup / import ----------
  function exportBackup(state) { return JSON.stringify({ app: '7agz', version: 1, exportedAt: new Date().toISOString(), state }, null, 2); }

  function validateState(s) {
    if (!s || typeof s !== 'object') return 'not an object';
    if (!s.settings || typeof s.settings !== 'object') return 'settings missing';
    if (!Array.isArray(s.services) || !Array.isArray(s.staff) || !Array.isArray(s.bookings)) return 'lists missing';
    if (!s.settings.hours) return 'hours missing';
    for (const x of s.services) if (!x || !x.id || !x.name || isNaN(Number(x.price)) || !(Number(x.dur) > 0)) return 'bad service';
    for (const x of s.staff) if (!x || !x.id || !x.name) return 'bad staff';
    return null;
  }
  function importBackup(text) {
    let o;
    try { o = JSON.parse(text); } catch (e) { return { ok: false, error: 'json' }; }
    if (o && o.app === '7agz' && o.version !== undefined && o.version !== 1) return { ok: false, error: 'version' };
    const st = o && o.app === '7agz' ? o.state : o;
    if (st && st.v !== undefined && st.v !== 1) return { ok: false, error: 'version' };
    if (!st || typeof st !== 'object' || !st.settings || typeof st.settings !== 'object' || !Array.isArray(st.services) || !Array.isArray(st.staff) || !Array.isArray(st.bookings)) return { ok: false, error: 'lists missing' };
    const merged = sanitizeState(st);
    if (!merged.services.length) return { ok: false, error: 'bad service' };
    if (!merged.staff.length) return { ok: false, error: 'bad staff' };
    return { ok: true, state: merged };
  }

  /** Branding-only export (white-label kit): no bookings, no PIN. */
  function exportBrand(state) {
    const st = JSON.parse(JSON.stringify(state.settings)); delete st.pin;
    return JSON.stringify({ app: '7agz-brand', version: 1, settings: st, services: state.services, staff: state.staff.map((p) => ({ id: p.id, name: p.name, services: p.services, offDays: p.offDays, timeOff: [] })) }, null, 2);
  }
  function importBrand(state, text) {
    let o; try { o = JSON.parse(text); } catch (e) { return { ok: false, error: 'json' }; }
    if (!o || o.app !== '7agz-brand' || (o.version !== undefined && o.version !== 1) || !o.settings || !Array.isArray(o.services)) return { ok: false, error: 'format' };
    const pin = state.settings.pin;
    const services = sanitizeServices(o.services);
    if (!services.length) return { ok: false, error: 'bad service' };
    state.settings = Object.assign(sanitizeSettings(o.settings), { pin });
    state.services = services;
    const staff = sanitizeStaff(o.staff, new Set(services.map((x) => x.id)));
    if (staff.length) state.staff = staff;
    return { ok: true };
  }

  function sanitizeColor(c, fallback) { return /^#[0-9a-fA-F]{6}$/.test(c || '') ? c : fallback; }

  /** relative luminance contrast helper to choose readable text on the accent */
  function readableOn(hex) {
    const n = parseInt(hex.slice(1), 16); const r = (n >> 16) & 255, g = (n >> 8) & 255, b = n & 255;
    const lin = (v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); };
    const L = 0.2126 * lin(r) + 0.7152 * lin(g) + 0.0722 * lin(b);
    return L > 0.4 ? '#161616' : '#ffffff';
  }


  // ---------- demo data ----------
  function seedDemo(state, now) {
    now = now || new Date();
    const today = dateStr(now);
    const people = [
      ['سارة أحمد', 'Sara Ahmed', '201001112233'], ['هنا محمود', 'Hana Mahmoud', '201112223344'], ['كريم سمير', 'Karim Samir', '201223334455'],
      ['منى عادل', 'Mona Adel', '201556667788'], ['يوسف علي', 'Youssef Ali', '201098765432'], ['نور حسن', 'Nour Hassan', '201234567891']
    ];
    const times = ['10:00', '11:30', '13:00', '15:30', '17:00', '18:30'];
    const svc = [['s1'], ['s1', 's2'], ['s3'], ['s5'], ['s2'], ['s4']];
    let n = 0;
    for (let off = -21; off <= 3; off++) {
      const date = addDays(today, off);
      if (!dayWindow(state.settings, date)) continue;
      const count = 2 + (Math.abs(off) % 3);
      for (let k = 0; k < count; k++) {
        n++;
        const who = people[(n * 7 + k) % people.length];
        const staffId = state.staff[(n + k) % state.staff.length].id;
        const r = addBooking(state, { clientName: who[1], phone: who[2], serviceIds: svc[(n + k * 2) % svc.length], staffId, date, start: times[(n * 3 + k * 2) % times.length] }, { now });
        if (!r.ok) continue;
        const b = r.booking;
        b.demo = true;
        if (date < today) {
          const roll = (n * 13 + k * 5) % 10;
          b.status = who[2] === '201112223344' && roll < 6 ? 'noshow' : roll === 0 ? 'cancelled' : roll === 1 && who[2] !== '201112223344' ? 'noshow' : 'done';
        } else if (date === today) {
          const past = stamp(date, b.start) + b.dur * 60000 < now.getTime();
          b.status = past ? 'done' : 'confirmed';
          b.clientConfirmed = !past && k % 2 === 0;
        } else { b.clientConfirmed = k % 2 === 1; }
      }
    }
    state.demo = true;
    state.demoTagged = true;
    return state;
  }

  function clearDemo(state) {
    state.bookings = state.bookings.filter((b) => b.demo !== true);
    state.demo = false;
    return state;
  }

  const api = {
    clearDemo,
    pad, toMin, fromMin, dateStr, parseDate, addDays, weekday, isValidDate, isValidTime, stamp, uid,
    defaultState, defaultHours, DEFAULT_TEMPLATES, normalizePhone, validPhone, shopPhoneOk, serviceName, totals, staffCanDo,
    dayWindow, staffFree, availableSlots, checkBooking, addBooking, setStatus, reschedule, STATUSES,
    clients, riskLevel, clientRisk, stats, reminderQueue, needsOutcome, fill, money, messageFor, waLink, toICS, bookingsCSV, csvCell,
    publicSnapshot, packSnapshot, unpackSnapshot, encodeRequest, decodeRequest, exportBackup, importBackup, validateState,
    exportBrand, importBrand, sanitizeState, sanitizeSettings, seedDemo, sanitizeColor, readableOn, b64u
  };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.Core = api;
})(typeof window !== 'undefined' ? window : globalThis);
