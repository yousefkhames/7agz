const test = require('node:test');
const assert = require('node:assert/strict');
const C = require('../core.js');

const NOW = new Date(2026, 10, 26, 8, 0); // Thu 26 Nov 2026 08:00 local
const mk = () => C.defaultState();
const base = (extra) => Object.assign({ clientName: 'Sara', phone: '201012345678', serviceIds: ['s1'], staffId: 'p1', date: '2026-11-26', start: '12:00' }, extra);

test('time helpers', () => {
  assert.equal(C.toMin('09:30'), 570);
  assert.equal(C.fromMin(570), '09:30');
  assert.equal(C.addDays('2026-11-30', 1), '2026-12-01');
  assert.equal(C.weekday('2026-11-26'), 4);
  assert.ok(C.isValidDate('2026-02-28'));
  assert.ok(!C.isValidDate('2026-02-30'));
  assert.ok(!C.isValidTime('24:00'));
});

test('phone normalisation', () => {
  assert.equal(C.normalizePhone('01012345678', '20'), '201012345678');
  assert.equal(C.normalizePhone('+20 101 234 5678', '20'), '201012345678');
  assert.equal(C.normalizePhone('٠١٠١٢٣٤٥٦٧٨', '20'), '201012345678');
  assert.equal(C.normalizePhone('0096650123456', '20'), '96650123456');
  assert.equal(C.normalizePhone('', '20'), '');
  assert.ok(!C.validPhone('123'));
});

test('slots respect hours, lead time and past', () => {
  const s = mk();
  const slots = C.availableSlots(s, { date: '2026-11-26', serviceIds: ['s1'], staffId: 'any', now: NOW });
  assert.equal(slots[0].start, '10:00'); // 08:00 now + 60min lead, opens 10:00
  assert.equal(slots[slots.length - 1].start, '20:30');
  const late = C.availableSlots(s, { date: '2026-11-26', serviceIds: ['s1'], staffId: 'any', now: new Date(2026, 10, 26, 12, 10) });
  assert.equal(late[0].start, '13:30'); // 12:10 + 60 = 13:10 -> next step 13:30
  assert.deepEqual(C.availableSlots(s, { date: '2026-11-25', serviceIds: ['s1'], staffId: 'any', now: NOW }), []);
  assert.deepEqual(C.availableSlots(s, { date: '2027-03-01', serviceIds: ['s1'], staffId: 'any', now: NOW }), []);
});

test('closed weekday and closed date', () => {
  const s = mk();
  assert.equal(C.weekday('2026-11-27'), 5);
  assert.deepEqual(C.availableSlots(s, { date: '2026-11-27', serviceIds: ['s1'], staffId: 'any', now: NOW }), []);
  s.settings.closedDates.push('2026-11-28');
  assert.deepEqual(C.availableSlots(s, { date: '2026-11-28', serviceIds: ['s1'], staffId: 'any', now: NOW }), []);
});

test('long service needs contiguous time; end of day cut', () => {
  const s = mk();
  const slots = C.availableSlots(s, { date: '2026-11-28', serviceIds: ['s4'], staffId: 'p1', now: NOW }); // 120 min
  assert.equal(slots[slots.length - 1].start, '19:00');
});

test('double booking is blocked, other staff still free', () => {
  const s = mk();
  assert.ok(C.addBooking(s, base(), { now: NOW }).ok);
  const r = C.addBooking(s, base({ start: '12:15' }), { now: NOW });
  assert.ok(!r.ok); assert.ok(r.errors.includes('slot'));
  assert.ok(C.addBooking(s, base({ staffId: 'p2' }), { now: NOW }).ok);
  const any = C.availableSlots(s, { date: '2026-11-26', serviceIds: ['s1'], staffId: 'any', now: NOW });
  assert.equal(any.find((x) => x.start === '12:00'), undefined); // both busy
  const p1 = C.availableSlots(s, { date: '2026-11-26', serviceIds: ['s1'], staffId: 'p1', now: NOW });
  assert.equal(p1.find((x) => x.start === '12:00'), undefined);
  assert.ok(p1.find((x) => x.start === '12:30'));
});

test('cancelled and no-show free the slot', () => {
  const s = mk();
  const b = C.addBooking(s, base(), { now: NOW }).booking;
  C.setStatus(s, b.id, 'cancelled');
  assert.ok(C.addBooking(s, base({ clientName: 'Nour' }), { now: NOW }).ok);
});

test('validation errors', () => {
  const s = mk();
  const r = C.addBooking(s, { clientName: ' ', phone: '12', serviceIds: [], staffId: 'zz', date: 'x', start: 'y' });
  assert.ok(!r.ok);
  for (const k of ['name', 'phone', 'service', 'date', 'time', 'staff']) assert.ok(r.errors.includes(k), k);
});

test('staff skills and days off', () => {
  const s = mk();
  s.staff[0].services = ['s2'];
  assert.ok(!C.staffCanDo(s.staff[0], ['s1']));
  assert.ok(C.staffCanDo(s.staff[1], ['s1']));
  const slots = C.availableSlots(s, { date: '2026-11-28', serviceIds: ['s1'], staffId: 'any', now: NOW });
  assert.ok(slots.every((x) => x.staffId === 'p2'));
  s.staff[1].timeOff.push('2026-11-28');
  assert.deepEqual(C.availableSlots(s, { date: '2026-11-28', serviceIds: ['s1'], staffId: 'any', now: NOW }), []);
});

test('reschedule keeps rules and resets reminder', () => {
  const s = mk();
  const b = C.addBooking(s, base(), { now: NOW }).booking;
  b.remindedAt = 5; b.clientConfirmed = true;
  const r = C.reschedule(s, b.id, '2026-11-28', '15:00');
  assert.ok(r.ok); assert.equal(b.remindedAt, null); assert.equal(b.clientConfirmed, false);
  const c2 = C.addBooking(s, base({ date: '2026-11-28', start: '16:00' }), { now: NOW }).booking;
  assert.ok(!C.reschedule(s, c2.id, '2026-11-28', '15:15').ok);
  assert.ok(!C.reschedule(s, 'nope', '2026-11-28', '15:15').ok);
});

test('clients, risk and stats', () => {
  const s = mk();
  const mkb = (d, st) => { const b = C.addBooking(s, base({ date: d, start: '11:00' }), { now: NOW }).booking; C.setStatus(s, b.id, st); };
  mkb('2026-12-01', 'done'); mkb('2026-12-02', 'noshow'); mkb('2026-12-03', 'noshow');
  const c = C.clients(s)[0];
  assert.equal(c.noShows, 2); assert.equal(c.visits, 1); assert.equal(c.risk, 'high');
  assert.equal(C.clientRisk(s, '201012345678'), 'high');
  assert.equal(C.clientRisk(s, '201099999999'), 'low');
  const st = C.stats(s);
  assert.equal(st.noShowRate, 66.7); assert.equal(st.revenue, 150); assert.equal(st.lost, 300);
  s.settings.riskNoShows = 3; assert.equal(C.clients(s)[0].risk, 'medium');
});

test('reminder queue: window, status, already reminded', () => {
  const s = mk();
  const a = C.addBooking(s, base({ date: '2026-11-26', start: '15:00' }), { now: NOW }).booking;
  const b = C.addBooking(s, base({ date: '2026-11-28', start: '15:00' }), { now: NOW }).booking;
  let q = C.reminderQueue(s, NOW).map((x) => x.id);
  assert.deepEqual(q, [a.id]);
  a.remindedAt = 1; assert.deepEqual(C.reminderQueue(s, NOW), []);
  assert.deepEqual(C.reminderQueue(s, new Date(2026, 10, 27, 16, 0)).map((x) => x.id), [b.id]);
  assert.deepEqual(C.reminderQueue(s, new Date(2026, 10, 28, 16, 0)), []); // past
});

test('messages, money and wa link', () => {
  const s = mk();
  const b = C.addBooking(s, base({ serviceIds: ['s1', 's2'] }), { now: NOW }).booking;
  assert.equal(b.price, 230); assert.equal(b.dur, 50);
  const en = C.messageFor(s, b, 'confirm', 'en');
  assert.match(en, /Sara/); assert.match(en, /Haircut \+ Beard trim/); assert.match(en, /230 EGP/); assert.match(en, /at 12:00/);
  assert.doesNotMatch(en, /\{\w+\}/);
  const ar = C.messageFor(s, b, 'remind', 'ar');
  assert.match(ar, /قص شعر \+ حلاقة دقن/); assert.match(ar, /صالون النخلة/); assert.doesNotMatch(ar, /Nakhla/);
  s.settings.currency.position = 'before'; assert.equal(C.money(s.settings, 5.5, 'en'), 'EGP 5.50');
  const l = C.waLink('201012345678', 'مرحبا & hi');
  assert.ok(l.startsWith('https://wa.me/201012345678?text=')); assert.ok(!l.includes(' '));
  assert.equal(C.fill('{a} {zz}', { a: 1 }), '1 {zz}');
});

test('ICS output is valid-ish and escaped', () => {
  const s = mk();
  const b = C.addBooking(s, base(), { now: NOW }).booking;
  const ics = C.toICS(s, b, 'en');
  assert.match(ics, /^BEGIN:VCALENDAR/); assert.match(ics, /DTSTART:20261126T120000/); assert.match(ics, /DTEND:20261126T123000/);
  assert.ok(ics.includes('\r\n')); assert.match(ics, /END:VCALENDAR$/);
});

test('CSV escapes quotes, commas and formula injection', () => {
  const s = mk();
  C.addBooking(s, base({ clientName: '=HYPERLINK("x")' }), { now: NOW });
  C.addBooking(s, base({ clientName: 'A, "B"', staffId: 'p2' }), { now: NOW });
  const csv = C.bookingsCSV(s, 'en');
  assert.ok(csv.includes("\"'=HYPERLINK(\"\"x\"\")\""));
  assert.ok(csv.includes('"A, ""B"""'));
  assert.ok(csv.startsWith('\ufeff'));
});

test('booking request code round trip', () => {
  const r = base({ notes: 'نص عربي' });
  const code = C.encodeRequest(r);
  const back = C.decodeRequest('hello\n' + code + '\nbye');
  assert.equal(back.clientName, 'Sara'); assert.equal(back.notes, 'نص عربي'); assert.deepEqual(back.serviceIds, ['s1']);
  assert.equal(C.decodeRequest('nothing here'), null);
  assert.equal(C.decodeRequest('7AGZ:%%%'), null);
});

test('snapshot hides private data, includes busy blocks, packs and unpacks', async () => {
  const s = mk(); s.settings.pin = '1234';
  C.addBooking(s, base({ clientName: 'Secret Name' }), { now: NOW });
  const snap = C.publicSnapshot(s, NOW);
  const j = JSON.stringify(snap);
  assert.ok(!j.includes('1234')); assert.ok(!j.includes('Secret Name')); assert.ok(!j.includes('201012345678'));
  assert.equal(snap.busy.length, 1);
  const packed = await C.packSnapshot(snap);
  assert.match(packed, /^[zp]\./);
  const un = await C.unpackSnapshot(packed);
  assert.equal(un.settings.name, s.settings.name);
  assert.equal(await C.unpackSnapshot('z.garbage!!'), null);
  assert.equal(await C.unpackSnapshot('q.abc'), null);
  // the snapshot honours busy blocks for availability
  const cust = { settings: un.settings, services: un.services, staff: un.staff, bookings: [], busy: un.busy };
  const slots = C.availableSlots(cust, { date: '2026-11-26', serviceIds: ['s1'], staffId: 'p1', now: NOW });
  assert.equal(slots.find((x) => x.start === '12:00'), undefined);
});

test('backup export/import and brand kit', () => {
  const s = mk(); s.settings.pin = '9999';
  C.addBooking(s, base(), { now: NOW });
  const back = C.importBackup(C.exportBackup(s));
  assert.ok(back.ok); assert.equal(back.state.bookings.length, 1);
  assert.ok(!C.importBackup('{bad').ok);
  assert.ok(!C.importBackup('{"app":"7agz","state":{"settings":{}}}').ok);
  const kit = C.exportBrand(s); assert.ok(!kit.includes('9999'));
  const t = mk(); t.settings.pin = '1';
  s.settings.name = 'Brand X'; s.services.push({ id: 'z', name: { ar: 'أ', en: 'A' }, price: 1, dur: 10, cat: { ar: '', en: '' }, active: true });
  assert.ok(C.importBrand(t, C.exportBrand(s)).ok);
  assert.equal(t.settings.name, 'Brand X'); assert.equal(t.settings.pin, '1'); assert.equal(t.services.length, 6);
  assert.ok(!C.importBrand(t, '{"app":"x"}').ok);
});

test('colour helpers', () => {
  assert.equal(C.sanitizeColor('#abc', '#000000'), '#000000');
  assert.equal(C.sanitizeColor('#A1B2C3', '#000000'), '#A1B2C3');
  assert.equal(C.readableOn('#ffffff'), '#161616');
  assert.equal(C.readableOn('#102030'), '#ffffff');
});

test('seedDemo creates valid history with a high-risk client and no overlaps', () => {
  const s = mk(); C.seedDemo(s, NOW);
  assert.ok(s.bookings.length > 30);
  assert.ok(C.clients(s).some((c) => c.risk === 'high'));
  const st = C.stats(s); assert.ok(st.done > 10 && st.noshow >= 1);
  for (const b of s.bookings) {
    if (b.status === 'cancelled' || b.status === 'noshow') continue;
    for (const o of s.bookings) {
      if (o === b || o.staffId !== b.staffId || o.date !== b.date || o.status === 'cancelled' || o.status === 'noshow') continue;
      assert.ok(!(C.toMin(b.start) < C.toMin(o.start) + o.dur && C.toMin(o.start) < C.toMin(b.start) + b.dur), 'overlap');
    }
  }
  assert.ok(C.reminderQueue(s, NOW).length >= 1);
});

test('needsOutcome lists finished appointments with no recorded result', () => {
  const s = mk();
  const a = C.addBooking(s, base({ date: '2026-11-26', start: '10:00' }), { now: NOW }).booking; // ends 10:30
  const b = C.addBooking(s, base({ date: '2026-11-26', start: '14:00' }), { now: NOW }).booking;
  const c = C.addBooking(s, base({ date: '2026-11-25', start: '10:00' }), { now: NOW }).booking; C.setStatus(s, c.id, 'done');
  const at = new Date(2026, 10, 26, 11, 0);
  assert.deepEqual(C.needsOutcome(s, at).map((x) => x.id), [a.id]);
  assert.deepEqual(C.needsOutcome(s, new Date(2026, 10, 26, 9, 0)), []);
  C.setStatus(s, a.id, 'noshow'); assert.deepEqual(C.needsOutcome(s, at), []);
});

test('daily break blocks slots that overlap it', () => {
  const s = mk(); s.settings.breakFrom = '14:00'; s.settings.breakTo = '15:00';
  const t = C.availableSlots(s, { date: '2026-11-28', serviceIds: ['s3'], staffId: 'p1', now: NOW }).map((x) => x.start); // 90 min colour
  assert.ok(t.includes('12:30')); assert.ok(!t.includes('13:00')); assert.ok(!t.includes('14:30')); assert.ok(t.includes('15:00'));
  s.settings.breakFrom = 'bad'; assert.ok(C.availableSlots(s, { date: '2026-11-28', serviceIds: ['s3'], staffId: 'p1', now: NOW }).map((x) => x.start).includes('13:00'));
});

test('bad import: hostile or broken backups cannot brick the app', () => {
  const junk = { app: '7agz', state: { settings: { hours: 5, pin: '12', accent: 'red', name: 5 }, services: [{ id: 'a', name: 'X', price: 5, dur: 20 }, null, { id: 'b' }], staff: [null, { id: 'p', name: 'Q', services: 'x', offDays: [9, 'a', 2] }], bookings: [null, { id: 1 }, { id: 'ok1', date: '2026-11-30', start: '10:00', status: 'confirmed', serviceIds: 'zzz', clientName: '<b>x</b>' }, { id: 'bad', date: '2026-13-40', start: '10:00', status: 'confirmed' }] } };
  const r = C.importBackup(JSON.stringify(junk));
  assert.equal(r.ok, true);
  assert.equal(r.state.services.length, 1); assert.deepEqual(r.state.staff[0].offDays, [2]); assert.deepEqual(r.state.staff[0].services, []);
  assert.equal(r.state.bookings.length, 1); assert.deepEqual(r.state.bookings[0].serviceIds, []);
  assert.equal(r.state.settings.pin, ''); assert.equal(r.state.settings.accent, C.defaultState().settings.accent);
  assert.equal(C.importBackup('{"app":"7agz","state":{"settings":{},"services":[],"staff":[],"bookings":[]}}').ok, false);
  const d = C.seedDemo(C.defaultState(), new Date(2026, 10, 26));
  const back = C.importBackup(C.exportBackup(d)); assert.equal(back.ok, true);
  assert.equal(back.state.bookings.length, d.bookings.length); assert.equal(back.state.demo, true);
  assert.equal(C.shopPhoneOk({ phone: '201000000000' }), false); assert.equal(C.shopPhoneOk({ phone: '201112223334' }), true);
});
test('importBrand rejects empty or junk services', () => {
  const st = C.defaultState();
  assert.equal(C.importBrand(st, JSON.stringify({ app: '7agz-brand', settings: {}, services: [null, { id: 'x' }] })).ok, false);
  assert.equal(st.services.length, 5);
});
