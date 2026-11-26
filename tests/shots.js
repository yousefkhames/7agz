// Generates the README screenshots from the real app (headless Chrome). Run: node tests/shots.js [outdir]
const { serve, launch } = require('./cdp.js');
const out = process.argv[2] || 'docs';
const NOW = new Date(2026, 10, 26, 8, 0).getTime();
(async () => {
  const srv = await serve(8766); const b = await launch({ w: 412, h: 860 });
  await b.viewport(412, 860, true); await b.setNow(NOW); await b.goto('http://localhost:8766/');
  const sel = (q) => b.eval("(()=>{const e=document.querySelector('" + q + "');if(e)e.click()})()");
  await b.eval("document.querySelector('.svc').click()"); await b.eval("document.querySelectorAll('.svc')[2].click()");
  await b.eval("window.scrollTo(0,0)"); await b.shot(out + '/01-book-ar.png');
  await b.eval("document.querySelector('.slot').click()"); await b.type('#f-name', 'سارة أحمد'); await b.type('#f-phone', '01012345678');
  await b.click('[data-act=submit]'); await b.eval('window.scrollTo(0,0)'); await b.shot(out + '/02-ticket.png');
  await b.click('[data-act=lang]'); await b.click('[data-act=again]'); await b.eval("document.querySelector('.svc').click()"); await b.eval("document.querySelector('.slot').click()"); await b.eval("window.scrollTo(0,300)"); await b.shot(out + '/03-book-en.png');
  await b.click('[data-act=lang]'); await b.click('[data-act=mode][data-v=owner]'); await b.eval('window.scrollTo(0,0)'); await b.shot(out + '/04-owner-today.png');
  await b.click('[data-act=tab][data-v=inbox]'); await b.eval('window.scrollTo(0,0)'); await b.shot(out + '/05-reminders.png');
  await b.click('[data-act=tab][data-v=clients]'); await b.eval('window.scrollTo(0,0)'); await b.shot(out + '/06-clients.png');
  await b.click('[data-act=tab][data-v=setup]'); await b.click('[data-act=sub][data-v=settings]'); await b.eval('window.scrollTo(0,0)'); await b.shot(out + '/07-brand-settings.png');
  await b.viewport(1100, 800, false); await b.click('[data-act=tab][data-v=today]'); await b.eval('window.scrollTo(0,0)'); await b.shot(out + '/08-desktop-owner.png');
  console.log(b.logs); await b.close(); srv.close();
})().catch((e) => { console.error(e); process.exit(1); });
