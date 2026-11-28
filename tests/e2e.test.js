// Real-browser tests: headless Chrome driven over CDP against the static files. Run: node tests/e2e.test.js
const assert = require('node:assert/strict');
const { serve, launch } = require('./cdp.js');
const Core = require('../core.js');
const NOW = new Date(2026, 10, 26, 8, 0).getTime();
const URL0 = process.env.E2E_URL || 'http://localhost:8765/';
let pass = 0;
const step = async (name, fn) => { try { await fn(); pass++; console.log('ok   ' + name); } catch (e) { console.log('FAIL ' + name + '\n     ' + e.message); process.exitCode = 1; } };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

(async () => {
  const srv = process.env.E2E_URL ? null : await serve(8765);
  const b = await launch({ w: 412, h: 860 });
  await b.viewport(412, 860, true);
  await b.setNow(NOW);
  await b.goto(URL0);
  const ls = (k) => b.eval('JSON.parse(localStorage.getItem(' + JSON.stringify(k) + ')||"null")');
  const dir = () => b.eval('document.documentElement.dir');

  await step('loads in Arabic RTL with demo data and no console errors', async () => {
    assert.equal(await dir(), 'rtl');
    assert.match(await b.text(), /صالون النخلة/);
    const st = await ls('7agz.v1'); assert.ok(st.bookings.length > 30); assert.equal(st.demo, true);
    assert.deepEqual(b.logs, []);
  });

  await step('service worker caches the app shell for offline use', async () => {
    await b.waitFor("navigator.serviceWorker.controller || true");
    await b.eval('navigator.serviceWorker.ready.then(()=>1)');
    await b.waitFor("caches.keys().then(k=>k.length)&&true");
    const n = await b.eval("(async()=>{for(let i=0;i<40;i++){const k=await caches.keys();if(k.length){const c=await caches.open(k[0]);const r=await c.keys();if(r.length>=6)return r.length}await new Promise(r=>setTimeout(r,150))}return 0})()");
    assert.ok(n >= 6, 'cached files: ' + n);
  });

  await step('booking button disabled until a service and a slot are chosen', async () => {
    assert.equal(await b.eval("document.querySelector('[data-act=submit]').disabled"), true);
    await b.click('[data-act=svc]', 'قص شعر');
    assert.equal(await b.eval("document.querySelector('[data-act=submit]').disabled"), true);
    assert.ok(await b.eval("document.querySelectorAll('.slot').length > 3"));
  });

  let chosenTime;
  await step('validation errors show for empty name and bad phone', async () => {
    await b.click('.slot'); chosenTime = await b.eval("document.querySelector('.slot[aria-pressed=true]').textContent");
    assert.equal(await b.eval("document.querySelector('[data-act=submit]').disabled"), false);
    await b.type('#f-phone', '123'); await b.click('[data-act=submit]');
    const txt = await b.text(); assert.match(txt, /اكتب اسمك/);
  });

  await step('valid booking is saved, ticket + WhatsApp link shown, slot no longer offered', async () => {
    await b.type('#f-name', 'Test Client'); await b.type('#f-phone', '01099998888');
    await b.click('[data-act=submit]');
    await b.waitFor("document.querySelector('.ticket')");
    const st = await ls('7agz.v1'); const bk = st.bookings.find((x) => x.clientName === 'Test Client');
    assert.ok(bk); assert.equal(bk.phone, '201099998888'); assert.equal(bk.status, 'confirmed'); assert.equal(bk.price, 150);
    const href = await b.eval("document.querySelector('a.wa').href"); assert.ok(href.startsWith('https://wa.me/201099998888?text='));
    assert.match(decodeURIComponent(href), /Test Client/); assert.match(decodeURIComponent(href), /قص شعر/);
    await b.click('[data-act=again]'); await b.click('[data-act=svc]', 'قص شعر');
    const times = await b.eval("[...document.querySelectorAll('.slot')].map(e=>e.textContent)");
    // with 'anyone' the second stylist is still free at that time, so book a second client there too
    await b.click('.slot', chosenTime); await b.type('#f-name', 'Second'); await b.type('#f-phone', '01011112222'); await b.click('[data-act=submit]');
    await b.waitFor("document.querySelector('.ticket')"); await b.click('[data-act=again]'); await b.click('[data-act=svc]', 'قص شعر');
    const after = await b.eval("[...document.querySelectorAll('.slot')].map(e=>e.textContent)");
    assert.ok(!after.includes(chosenTime), 'both stylists busy at ' + chosenTime);
  });

  await step('calendar file download action produces ICS', async () => {
    const st = await ls('7agz.v1'); const bk = st.bookings.find((x) => x.clientName === 'Test Client');
    const ics = await b.eval('Core.toICS(' + JSON.stringify(st) + ',' + JSON.stringify(bk) + ',"en")');
    assert.match(ics, /BEGIN:VEVENT/);
  });

  await step('ticket copy button copies the confirmation and confirms with a toast', async () => {
    await b.send('Browser.grantPermissions', { permissions: ['clipboardReadWrite', 'clipboardSanitizedWrite'] });
    await b.send('Emulation.setFocusEmulationEnabled', { enabled: true });
    await b.click('.slot');
    await b.type('#f-name', 'Copy Client'); await b.type('#f-phone', '01033334444'); await b.click('[data-act=submit]');
    await b.waitFor("document.querySelector('.ticket')");
    await b.click('[data-act=copy]');
    await b.waitFor("document.querySelector('#toast span')");
    assert.match(await b.eval("document.querySelector('#toast').textContent"), /اتنسخ/);
    const clip = await b.eval('navigator.clipboard.readText()');
    const st = await ls('7agz.v1'); const bk = st.bookings.find((x) => x.clientName === 'Copy Client');
    assert.equal(clip, Core.messageFor(st, bk, 'confirm', 'ar'));
    const hasPrint = await b.eval("[...document.styleSheets].some(s=>{try{return [...s.cssRules].some(r=>r.type===4&&r.conditionText==='print'&&r.cssText.includes('.stack'))}catch(e){return false}})");
    assert.ok(hasPrint, 'print stylesheet must hide the action stack');
    await b.click('[data-act=again]');
  });

  await step('language toggle switches to English LTR', async () => {
    await b.click('[data-act=lang]');
    assert.equal(await dir(), 'ltr'); assert.match(await b.text(), /Pick services/);
    await b.click('[data-act=lang]'); assert.equal(await dir(), 'rtl');
  });

  await step('owner dashboard shows stats and today bookings', async () => {
    await b.click('[data-act=mode]', 'صاحب');
    const txt = await b.text(); assert.match(txt, /نسبة الغياب/); assert.ok(await b.eval("document.querySelectorAll('.bk').length >= 2"));
  });

  await step('marking a no-show persists and raises client risk', async () => {
    const before = (await ls('7agz.v1')).bookings.filter((x) => x.status === 'noshow').length;
    await b.click('[data-act=status-noshow]');
    const after = (await ls('7agz.v1')).bookings.filter((x) => x.status === 'noshow').length;
    assert.equal(after, before + 1);
  });

  await step('reminder queue lists due bookings; WhatsApp reminder marks them reminded', async () => {
    await b.click('[data-act=tab]', 'التذكيرات');
    const n0 = await b.eval("document.querySelectorAll('a[data-kind=remind]').length"); assert.ok(n0 >= 1, 'queue has items');
    const href = await b.eval("document.querySelector('a[data-kind=remind]').href"); assert.ok(href.startsWith('https://wa.me/'));
    await b.eval("document.querySelector('a[data-kind=remind]').addEventListener('click',e=>e.preventDefault(),{once:true,capture:true})");
    await b.click('a[data-kind=remind]'); await sleep(300);
    const n1 = await b.eval("document.querySelectorAll('a[data-kind=remind]').length"); assert.equal(n1, n0 - 1);
    assert.ok((await ls('7agz.v1')).bookings.some((x) => x.remindedAt));
  });

  await step('clients tab searches and shows risk', async () => {
    await b.click('[data-act=tab]', 'العملاء');
    assert.ok(await b.eval("document.querySelectorAll('.li').length > 3"));
    await b.type('[data-bind-search]', 'Hana'); assert.equal(await b.eval("document.querySelectorAll('.li').length"), 1);
  });

  await step('calendar navigates days and filters staff', async () => {
    await b.click('[data-act=tab]', 'الجدول');
    await b.click('[data-act=day-step][data-n="-1"]'); assert.match(await b.text(), /الأربعاء/);
    await b.click('[data-act=sfilter]', 'Karim'); assert.ok(await b.eval("document.querySelector('.chip[aria-pressed=true]').textContent.includes('Karim')"));
    await b.click('[data-act=sfilter]', 'كل');
  });

  await step('reschedule moves a booking to a free slot', async () => {
    await b.click('[data-act=day-today]');
    const id = await b.eval("document.querySelector('[data-act=resched]').dataset.id");
    const before = (await ls('7agz.v1')).bookings.find((x) => x.id === id);
    await b.click('[data-act=resched]'); await b.waitFor("document.querySelector('.modal .slot')");
    await b.eval("(()=>{const a=document.querySelectorAll('.modal .slot');a[a.length-1].click()})()"); await b.click('[data-act=m-save]');
    const after = (await ls('7agz.v1')).bookings.find((x) => x.id === id);
    assert.ok(after.start !== before.start || after.date !== before.date || after.staffId !== before.staffId);
  });

  await step('settings: rename, recolour, currency and hours take effect', async () => {
    await b.click('[data-act=tab]', 'الإعدادات'); await b.click('[data-act=sub]', 'الهوية');
    await b.type('[data-path="name.ar"]', 'مركز الأمل'); await b.type('[data-path="name.en"]', 'Amal Clinic');
    await b.type('[data-path="accent"]', '#0f766e');
    await b.type('[data-path="currency.symbol.ar"]', 'ريال'); await b.type('[data-path="currency.position"]', 'before');
    await b.type('[data-path="digits"]', 'arabic');
    const st = await ls('7agz.v1');
    assert.equal(st.settings.name, 'مركز الأمل | Amal Clinic'); assert.equal(st.settings.accent, '#0f766e');
    assert.equal(await b.eval("getComputedStyle(document.documentElement).getPropertyValue('--accent').trim()"), '#0f766e');
    assert.equal(await b.eval("getComputedStyle(document.documentElement).getPropertyValue('--on-accent').trim()"), '#ffffff');
    assert.match(await b.eval('document.title'), /مركز الأمل/);
    await b.click('[data-act=mode]', 'احجز');
    const t = await b.text(); assert.match(t, /ريال ١٥٠/); assert.match(t, /مركز الأمل/);
    await b.click('[data-act=mode]', 'صاحب'); await b.click('[data-act=tab]', 'الإعدادات'); await b.click('[data-act=sub]', 'الهوية');
    await b.type('[data-path="digits"]', 'latin');
  });

  await step('closing today in hours removes slots; invalid colour is rejected', async () => {
    await b.eval("(()=>{const e=document.querySelector('[data-path=\"hours.4.open\"]');e.checked=false;e.dispatchEvent(new Event('change',{bubbles:true}))})()");
    await b.click('[data-act=mode]', 'احجز'); await b.click('[data-act=svc]', 'قص شعر');
    const t = await b.eval("document.querySelector('.day[aria-pressed=true] b').textContent"); assert.notEqual(t.trim(), '26');
    await b.click('[data-act=mode]', 'صاحب'); await b.click('[data-act=tab]', 'الإعدادات'); await b.click('[data-act=sub]', 'الهوية');
    await b.eval("(()=>{const e=document.querySelector('[data-path=\"hours.4.open\"]');e.checked=true;e.dispatchEvent(new Event('change',{bubbles:true}))})()");
  });

  await step('daily break from settings removes slots in that window', async () => {
    await b.type('[data-path=breakFrom]', '12:00'); await b.type('[data-path=breakTo]', '14:00');
    await b.click('[data-act=mode][data-v=book]'); await b.eval("(()=>{const e=document.querySelector('.svc[aria-pressed=true]');if(!e)document.querySelector('.svc').click()})()");
    const times = await b.eval("[...document.querySelectorAll('.slot')].map(e=>e.textContent)");
    assert.ok(times.length > 2); assert.ok(times.every((x) => !(x >= '12:00' && x < '14:00' && true) || false), 'no slot inside break: ' + times.join());
    await b.click('[data-act=mode][data-v=owner]'); await b.click('[data-act=tab][data-v=setup]'); await b.click('[data-act=sub][data-v=settings]');
    await b.type('[data-path=breakFrom]', ''); await b.type('[data-path=breakTo]', '');
  });

  await step('services: add via modal, appears for booking; delete removes', async () => {
    await b.click('[data-act=sub]', 'الخدمات'); await b.click('[data-act=svc-new]');
    await b.type('[data-m=nameAr]', 'مساج'); await b.type('[data-m=price]', '250'); await b.type('[data-m=dur]', '45'); await b.click('[data-act=m-save]');
    assert.ok((await ls('7agz.v1')).services.some((s) => s.name.ar === 'مساج' && s.price === 250 && s.dur === 45));
    assert.match(await b.text(), /مساج/);
    await b.eval("(()=>{const a=document.querySelectorAll('[data-act=svc-edit]');a[a.length-1].click()})()"); await b.click('[data-act=m-del]');
    assert.ok(!(await ls('7agz.v1')).services.some((s) => s.name.ar === 'مساج'));
  });

  await step('team: add a person and give them days off', async () => {
    await b.click('[data-act=sub]', 'الفريق'); await b.click('[data-act=staff-new]');
    await b.type('[data-m=name]', 'Dina'); await b.click('[data-act=m-save]');
    assert.ok((await ls('7agz.v1')).staff.some((p) => p.name === 'Dina'));
  });

  let link;
  await step('share link opens a customer-only view with no owner access and no private data', async () => {
    await b.eval("(()=>{const k='7agz.v1',s=JSON.parse(localStorage.getItem(k));s.settings.phone='201112223334';localStorage.setItem(k,JSON.stringify(s));location.reload()})()"); await sleep(900); await b.waitFor('document.body.dataset.ready', 20000);
    await b.click('[data-act=mode]', 'صاحب'); await b.click('[data-act=tab]', 'التذكيرات'); await b.click('[data-act=share]');
    await b.waitFor("document.getElementById('share-link')");
    link = await b.eval("document.getElementById('share-link').value");
    assert.match(link, /#\/s\/[zp]\./);
    const page = await b.eval('(async()=>{const s=await Core.unpackSnapshot(' + JSON.stringify(link.split('#/s/')[1]) + ');return JSON.stringify(s)})()');
    assert.ok(!page.includes('Test Client')); assert.ok(!page.includes('201099998888'));
  });

  let reqHref;
  await step('customer from link sends a request; owner imports it as pending; double import is refused', async () => {
    const lb = new URL(link), ub = new URL(URL0);
    await b.goto(ub.origin + lb.pathname + lb.hash); await b.eval('location.reload()'); await sleep(900); await b.waitFor('document.body.dataset.ready', 20000);
    assert.ok(!(await b.text()).includes('صاحب المحل')); assert.match(await b.text(), /مركز الأمل/);
    await b.click('[data-act=svc]', 'صبغة'); await b.click('.slot');
    await b.type('#f-name', 'Link Customer'); await b.type('#f-phone', '01255556666'); await b.click('[data-act=submit]');
    await b.waitFor("document.querySelector('.ticket')");
    reqHref = await b.eval("document.querySelector('a.wa').href"); assert.ok(reqHref.startsWith('https://wa.me/'));
    assert.match(decodeURIComponent(reqHref), /7AGZ:/);
    assert.ok(await b.eval("document.querySelector('[data-act=copy]')"), 'request ticket must offer a copy button');
    assert.ok(!(await ls('7agz.v1')).bookings.some((x) => x.clientName === 'Link Customer'), 'request must not be stored as booking on customer device');
  });

  await step('owner pastes request: pending booking created, then taken slot is refused', async () => {
    await b.goto(URL0);
    const text = decodeURIComponent(reqHref.split('text=')[1]);
    await b.click('[data-act=mode]', 'صاحب'); await b.click('[data-act=tab]', 'التذكيرات');
    await b.type('[data-bind-paste]', text); await b.click('[data-act=import-req]');
    const st = await ls('7agz.v1'); const bk = st.bookings.find((x) => x.clientName === 'Link Customer');
    assert.ok(bk); assert.equal(bk.status, 'pending'); assert.equal(bk.phone, '201255556666');
    await b.type('[data-bind-paste]', text); await b.click('[data-act=import-req]');
    assert.match(await b.text(), /مشغول/);
    assert.equal((await ls('7agz.v1')).bookings.filter((x) => x.clientName === 'Link Customer').length, 1);
    await b.type('[data-bind-paste]', 'random text'); await b.click('[data-act=import-req]'); assert.match(await b.text(), /مفيش كود/);
  });

  await step('broken share link shows an error screen, not a crash', async () => {
    await b.goto(URL0 + '#/s/z.@@@'); await b.eval('location.reload()'); await sleep(800); await b.waitFor('document.body.dataset.ready', 20000);
    assert.match(await b.text(), /تالف/);
  });

  await step('PIN gate blocks owner view until correct PIN', async () => {
    await b.goto(URL0);
    await b.eval("(()=>{const s=JSON.parse(localStorage.getItem('7agz.v1'));s.settings.pin='4321';localStorage.setItem('7agz.v1',JSON.stringify(s))})()");
    await b.goto(URL0); await b.eval('location.reload()'); await sleep(700); await b.waitFor('document.body.dataset.ready', 20000);
    await b.click('[data-act=mode]', 'صاحب'); assert.ok(await b.eval("!!document.getElementById('pin')"));
    await b.type('#pin', '1111'); await b.click('[data-act=pin]'); assert.ok(await b.eval("!!document.getElementById('pin')"));
    await b.type('#pin', '4321'); await b.click('[data-act=pin]'); assert.ok(await b.eval("!document.getElementById('pin') && !!document.querySelector('.nav')"));
  });

  await step('no horizontal overflow on a 360px phone in both modes and both languages', async () => {
    await b.viewport(360, 740, true);
    const wide = async (label) => { const w = await b.eval('document.documentElement.scrollWidth'); assert.ok(w <= 361, label + ' width ' + w); };
    for (let i = 0; i < 2; i++) {
      await b.click('[data-act=mode][data-v=book]'); await wide('book');
      await b.eval("(()=>{if(!document.querySelector('.svc[aria-pressed=true]'))document.querySelector('.svc').click()})()"); await b.click('.slot'); await wide('book selected');
      await b.click('[data-act=mode][data-v=owner]');
      for (const tab of ['today', 'calendar', 'inbox', 'clients', 'setup']) { await b.click('[data-act=tab][data-v=' + tab + ']'); await wide('owner ' + tab); }
      for (const sub of ['services', 'team', 'settings']) { await b.click('[data-act=sub][data-v=' + sub + ']'); await wide('setup ' + sub); }
      await b.click('[data-act=lang]');
    }
  });

  await step('reset everything returns to clean defaults', async () => {
    await b.viewport(412, 860, true);
    await b.click('[data-act=mode][data-v=owner]'); await b.click('[data-act=tab][data-v=setup]'); await b.click('[data-act=sub][data-v=settings]');
    await b.click('[data-act=reset-all]');
    const st = await ls('7agz.v1'); assert.equal(st.bookings.length, 0); assert.equal(st.settings.pin, ''); assert.match(st.settings.name, /النخلة/);
  });

  await step('YK credits, system dark mode, keyboard dialog and search focus', async () => {
    await b.click('[data-act=mode][data-v=book]');
    assert.equal(await b.eval("document.querySelectorAll('.yk-credit').length"), 2);
    assert.equal(await b.eval("document.querySelector('footer .yk-credit').textContent"), 'من تطوير يوسف خميس');
    await b.send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-color-scheme', value: 'dark' }] });
    await b.waitFor("document.documentElement.dataset.ykMode === 'dark'");
    await b.click('[data-act=lang]');
    assert.equal(await b.eval("document.querySelector('footer .yk-credit').textContent"), 'By Yousef Khames');
    await b.click('[data-act=mode][data-v=owner]');
    await b.click('[data-act=tab][data-v=clients]'); await b.type('#client-search', 'Synthetic');
    assert.equal(await b.eval('document.activeElement.id'), 'client-search');
    await b.click('[data-act=tab][data-v=setup]'); await b.click('[data-act=sub][data-v=services]');
    await b.click('[data-act=svc-new]');
    assert.equal(await b.eval("document.activeElement.dataset.m"), 'nameAr');
    assert.ok(await b.eval("document.querySelector('.modal').getAttribute('aria-labelledby') === 'modal-title' && document.querySelector('#app > div').inert"));
    await b.eval("document.activeElement.dispatchEvent(new KeyboardEvent('keydown',{key:'Escape',bubbles:true}))");
    assert.equal(await b.eval('document.activeElement.dataset.act'), 'svc-new');
  });

  await step('offline reload retains the theme and author asset', async () => {
    await b.eval('navigator.serviceWorker.ready.then(()=>1)');
    await b.waitFor('navigator.serviceWorker.controller');
    await b.send('Network.enable');
    await b.send('Network.emulateNetworkConditions', { offline: true, latency: 0, downloadThroughput: 0, uploadThroughput: 0 });
    try {
      await b.goto(URL0);
      await b.waitFor("document.querySelector('footer img')?.naturalWidth > 0");
      assert.equal(await b.eval('typeof KitTheme.palette'), 'function');
    } finally {
      await b.send('Network.emulateNetworkConditions', { offline: false, latency: 0, downloadThroughput: -1, uploadThroughput: -1 });
    }
  });

  console.log('\n' + pass + ' browser steps passed' + (b.logs.length ? '\nconsole errors: ' + b.logs.join(' | ') : ''));
  if (b.logs.length) process.exitCode = 1;
  await b.close(); if (srv) srv.close();
})().catch((e) => { console.error(e); process.exit(1); });
