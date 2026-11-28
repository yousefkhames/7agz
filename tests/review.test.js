const test = require('node:test');
const assert = require('node:assert/strict');
const C = require('../core');
const theme = require('../assets/kit-theme');

const now = new Date(2026, 10, 26, 8);
const request = (state, serviceId = state.services[0].id) => ({
  clientName: 'Synthetic booking', phone: '000000000', serviceIds: [serviceId],
  staffId: state.staff[0].id, date: C.dateStr(now), start: '10:00'
});

test('booking input rejects unknown, duplicate, disabled and unsupported services', () => {
  const s = C.defaultState();
  const r = request(s);
  for (const serviceIds of [null, 's1', ['not-in-catalog'], [r.serviceIds[0], r.serviceIds[0]]]) {
    assert.ok(C.checkBooking(s, { ...r, serviceIds }).includes('service'));
  }
  s.services[0].active = false;
  assert.ok(C.checkBooking(s, r).includes('service'));
  s.services[0].active = true;
  s.staff[0].services = [s.services[1].id];
  assert.ok(C.checkBooking(s, r).includes('staff'));
});

test('clear demo after reload keeps untagged records and the ticket counter', () => {
  const s = C.seedDemo(C.defaultState(), now);
  const saved = C.sanitizeState({ ...s, bookings: [...s.bookings, { ...request(s), no: 501, id: 'saved', dur: 30, status: 'confirmed' }] });
  assert.ok(saved.bookings.some((b) => b.demo));
  C.clearDemo(saved);
  assert.deepEqual(saved.bookings.map((b) => b.id), ['saved']);
  assert.equal(saved.seq, 501);
});

test('optionally labelled legacy demo record sets a mixed-data warning without guessing', () => {
  const s = C.seedDemo(C.defaultState(), now);
  delete s.demoTagged;
  s.bookings.forEach((b) => delete b.demo);
  const clean = C.sanitizeState(s);
  assert.equal(clean.mixedLegacyDemo, true);
  C.clearDemo(clean);
  assert.equal(clean.bookings.length, s.bookings.length);
  assert.match(C.bookingsCSV(clean, 'en'), /unclassified/);
});

test('accepts legacy state but rejects an explicit unsupported schema', () => {
  const s = C.defaultState();
  assert.ok(C.importBackup(JSON.stringify(s)).ok);
  for (const input of [{ ...s, v: 99 }, { app: '7agz', state: s, version: 99 }]) {
    assert.equal(C.importBackup(JSON.stringify(input)).error, 'version');
  }
});

test('oversized pasted codes are rejected and normal codes round-trip', () => {
  assert.equal(C.decodeRequest('7AGZ:' + 'A'.repeat(8193)), null);
  assert.equal(C.decodeRequest(' '.repeat(24001)), null);
  const r = request(C.defaultState());
  assert.deepEqual(C.decodeRequest(C.encodeRequest(r)), { ...r, notes: '' });
});

test('theme preserves shopper colours where readable and rejects external logo paths', () => {
  for (const dark of [false, true]) {
    const p = theme.palette({ ink: '#FFFFFF', paper: '#FFFFFF', accent: '#777777' }, dark);
    assert.ok(theme.contrast(p.ink, p.paper) >= 4.5);
    assert.ok(theme.contrast(p.onAccent, p.accent) >= 4.5);
  }
  assert.equal(theme.logoPath('./assets/shop.svg'), './assets/shop.svg');
  for (const value of ['/unsafe.svg', 'https://invalid.example/shop.svg', '//invalid.example/shop.svg', '../other.svg', 'javascript:foo']) {
    assert.equal(theme.logoPath(value), '');
  }
});
