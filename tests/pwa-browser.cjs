const { chromium } = require('playwright');
const assert = require('node:assert/strict');
const origin = 'http://127.0.0.1:4173';
(async () => {
  const browser = await chromium.launch({headless:true});
  try {
    const context = await browser.newContext();
    const page = await context.newPage();
    for (const route of ['/', '/menu', '/contact', '/api/public/bootstrap']) {
      const response = await page.goto(origin + route);
      assert.equal(response.status(), 200, route);
      assert.equal(response.fromServiceWorker(), false);
    }
    assert.equal(await page.evaluate(async () => (await navigator.serviceWorker.getRegistrations()).length), 0);
    assert.deepEqual(await page.evaluate(() => caches.keys()), []);
    await page.evaluate(async () => {
      await caches.open('workbox-precache-v2-' + location.origin + '/');
      await caches.open('google-fonts-cache');
      await caches.open('gstatic-fonts-cache');
      await caches.open('unrelated-cache');
      await navigator.serviceWorker.register('/sw.js');
    });
    await page.waitForFunction(async () => {
      const keys = await caches.keys();
      return keys.length === 1 && keys[0] === 'unrelated-cache' &&
        (await navigator.serviceWorker.getRegistrations()).length === 0;
    }, null, {timeout:30000});
    await page.reload();
    await context.setOffline(true);
    for (const route of ['/', '/menu', '/contact', '/admin', '/api/public/bootstrap', '/?admin=1']) {
      await assert.rejects(page.goto(origin + route), /ERR_INTERNET_DISCONNECTED|ERR_FAILED/);
    }
    await context.setOffline(false);
    assert.equal((await page.goto(origin + '/')).status(), 200);
    assert.equal((await context.request.get(origin + '/api/public/bootstrap')).status(), 200);
    console.log('Online-first navigation, targeted cache retirement and recovery passed');
  } finally { await browser.close(); }
})().catch(error => { console.error(error); process.exitCode = 1; });
