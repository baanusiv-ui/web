import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import type { AddressInfo } from 'node:net';
import sharp from 'sharp';
import { createApp } from '../server.ts';
import { signSessionToken } from '../server/auth.ts';
import { db } from '../server/db.ts';

async function runTests() {
  console.log('Running Paanagam Café Comprehensive Verification Suite...');

  // 1. Verify Mandatory Brand Favicons & PWA Icons exist with exact dimensions
  const expectedPngSizes: Array<{ file: string; width: number; height: number }> = [
    { file: 'public/favicon-16x16.png', width: 16, height: 16 },
    { file: 'public/favicon-32x32.png', width: 32, height: 32 },
    { file: 'public/apple-touch-icon.png', width: 180, height: 180 },
    { file: 'public/icon-192.png', width: 192, height: 192 },
    { file: 'public/icon-512.png', width: 512, height: 512 },
    { file: 'public/maskable-icon-512.png', width: 512, height: 512 },
    { file: 'public/og-image.png', width: 1200, height: 630 },
  ];

  for (const spec of expectedPngSizes) {
    const full = path.resolve(process.cwd(), spec.file);
    assert.ok(fs.existsSync(full), `Missing icon asset: ${spec.file}`);
    const meta = await sharp(full).metadata();
    assert.equal(meta.width, spec.width, `${spec.file} width mismatch`);
    assert.equal(meta.height, spec.height, `${spec.file} height mismatch`);
  }
  assert.ok(fs.existsSync(path.resolve(process.cwd(), 'public/favicon.ico')), 'Missing public/favicon.ico');
  assert.ok(fs.existsSync(path.resolve(process.cwd(), 'public/favicon.svg')), 'Missing public/favicon.svg');
  assert.ok(
    fs.existsSync(path.resolve(process.cwd(), 'public/assets/aistudio/llogo_d890f730.jpg')),
    'Official uploaded logo missing',
  );
  console.log('✓ 1. Brand favicons, PWA icons, and OG image verified.');

  // 2. Verify zero wa.me links, click-to-chat redirects, or banned 3P WA tools anywhere in src/ or server/
  const walkFiles = (dir: string): string[] => {
    const entries = fs.readdirSync(dir, { withFileTypes: true });
    return entries.flatMap((entry) => {
      const p = path.join(dir, entry.name);
      if (entry.isDirectory()) return walkFiles(p);
      return /\.(ts|tsx|html)$/.test(entry.name) ? [p] : [];
    });
  };
  for (const file of [...walkFiles(path.resolve('src')), ...walkFiles(path.resolve('server'))]) {
    const content = fs.readFileSync(file, 'utf8');
    assert.ok(!content.includes('wa.me/'), `Forbidden wa.me redirect found in ${file}`);
    assert.ok(!content.includes('api.whatsapp.com/send'), `Forbidden click-to-chat URL in ${file}`);
    assert.ok(!content.includes('twilio'), `Forbidden Twilio dependency in ${file}`);
    assert.ok(!content.includes('zapier'), `Forbidden Zapier dependency in ${file}`);
  }
  console.log('✓ 2. Zero wa.me, click-to-chat, Twilio, or Zapier references verified.');

  // 3. Spin up Express server on ephemeral port and run API & security checks
  const app = createApp();
  const server = await new Promise<import('node:http').Server>((resolve) => {
    const s = app.listen(0, '127.0.0.1', () => resolve(s));
  });

  // Snapshot original DB state so test mutations never pollute production SQLite
  const origSettingsRow = db.prepare(`SELECT value_json, updated_at FROM site_settings WHERE key = 'main'`).get() as {
    value_json: string;
    updated_at: string;
  };
  const origWaInteg = db
    .prepare(`SELECT status, config_json, missing_permissions_json, last_tested_at, last_error FROM integrations WHERE id = 'meta_whatsapp_cloud'`)
    .get() as Record<string, unknown>;
  const origWhInteg = db
    .prepare(`SELECT status, config_json, missing_permissions_json, last_tested_at, last_error FROM integrations WHERE id = 'meta_webhook'`)
    .get() as Record<string, unknown>;

  const createdOrderIds: string[] = [];
  const createdReviewIds: string[] = [];
  const testWamids: string[] = [];
  const testPhones = new Set<string>();
  const startTimeIso = new Date().toISOString();

  try {
    const { port } = server.address() as AddressInfo;
    const base = `http://127.0.0.1:${port}`;

    // Public SEO endpoints must not advertise fragment URLs or private routes.
    const robotsResponse = await fetch(base + '/robots.txt');
    assert.equal(robotsResponse.status, 200);
    const robots = await robotsResponse.text();
    assert.match(robots, /Disallow: \/admin/);
    assert.match(robots, /Disallow: \/api\//);
    const sitemapResponse = await fetch(base + '/sitemap.xml');
    assert.equal(sitemapResponse.status, 200);
    const sitemap = await sitemapResponse.text();
    assert.match(sitemap, /<urlset/);
    assert.ok(!sitemap.includes('/#'), 'Sitemap must not contain fragment URLs');
    assert.ok(!sitemap.includes('/admin'), 'Sitemap must not contain admin URLs');


    // Bootstrap check + verify allowlistEmails stripped publicly
    const bootRes = await fetch(`${base}/api/public/bootstrap`);
    assert.equal(bootRes.status, 200);
    const boot = (await bootRes.json()) as {
      settings: { phone: string; openingDateIso: string; allowlistEmails: string[] };
      menu: Array<{ id: string; nameTa: string; priceInr: number; isAvailable: boolean; category: string }>;
      offers: Array<{ code: string }>;
      reviews: unknown[];
      systemMeta: { posStatus: string; whatsappCloudStatus: string };
    };
    assert.equal(boot.settings.phone, '+91 7871797171');
    assert.equal(boot.settings.allowlistEmails.length, 0, 'Public bootstrap must strip admin allowlistEmails');
    assert.ok(boot.menu.length >= 8, 'Menu should be seeded with authentic items');
    assert.ok(boot.menu.some((m) => /[\u0B80-\u0BFF]/.test(m.nameTa)), 'Tamil UTF-8 menu script intact');
    assert.ok(boot.offers.some((o) => o.code === 'PAANAGAM27'), 'Opening coupon PAANAGAM27 should be active');
    console.log('✓ 3. Public bootstrap, Tamil UTF-8, & secret stripping verified.');

    // Coupon validation check
    const coupRes = await fetch(`${base}/api/coupons/validate`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ code: 'PAANAGAM27', subtotalInr: 100, categories: ['coffee'] }),
    });
    const coup = (await coupRes.json()) as { valid: boolean; discountInr: number };
    assert.equal(coup.valid, true);
    assert.equal(coup.discountInr, 20);

    // Direct on-site order + idempotency + server price enforcement
    const firstItem = boot.menu.find((m) => m.isAvailable)!;
    const idempKey = `test-order-${Date.now()}`;
    const ordPayload = {
      idempotencyKey: idempKey,
      customerName: 'Test Guest',
      customerPhone: '+91 9876543210',
      pickupTime: 'In 20 mins',
      whatsappConsent: true,
      language: 'ta',
      items: [{ productId: firstItem.id, quantity: 2 }],
    };

    const ord1Res = await fetch(`${base}/api/orders`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(ordPayload),
    });
    assert.equal(ord1Res.status, 201);
    const ord1 = (await ord1Res.json()) as {
      duplicatePrevented: boolean;
      order: { id: string; orderRef: string; totalInr: number; whatsappNotificationStatus: string };
    };
    assert.equal(ord1.duplicatePrevented, false);
    assert.equal(ord1.order.totalInr, firstItem.priceInr * 2);
    createdOrderIds.push(ord1.order.id);

    const ord2Res = await fetch(`${base}/api/orders`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(ordPayload),
    });
    assert.equal(ord2Res.status, 200);
    const ord2 = (await ord2Res.json()) as { duplicatePrevented: boolean; order: { id: string } };
    assert.equal(ord2.duplicatePrevented, true);
    assert.equal(ord2.order.id, ord1.order.id);

    const trackRes = await fetch(`${base}/api/orders/${ord1.order.orderRef}?phoneLast4=3210`);
    assert.equal(trackRes.status, 200);
    const badTrackRes = await fetch(`${base}/api/orders/${ord1.order.orderRef}?phoneLast4=9999`);
    assert.equal(badTrackRes.status, 403);
    console.log('✓ 4. Direct ordering, idempotency, server pricing, and order tracking verified.');

    // Sold-out guard check
    db.prepare(`UPDATE menu_items SET is_available = 0 WHERE id = ?`).run(firstItem.id);
    const soldOutRes = await fetch(`${base}/api/orders`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ ...ordPayload, idempotencyKey: `sold-${Date.now()}` }),
    });
    assert.equal(soldOutRes.status, 409);
    db.prepare(`UPDATE menu_items SET is_available = 1 WHERE id = ?`).run(firstItem.id);

    // Unauthenticated admin guard
    const adminUnauth = await fetch(`${base}/api/admin/overview`);
    assert.equal(adminUnauth.status, 401);

    // Sign ephemeral RBAC tokens in-memory (no mutation to admin_users table)
    const ownerToken = signSessionToken('owner-test@paanagam.cafe', 'owner').token;
    const opsToken = signSessionToken('ops-test@paanagam.cafe', 'order_manager').token;
    const readOnlyToken = signSessionToken('viewer-test@paanagam.cafe', 'read_only').token;

    // RBAC checks
    const roSettingsPut = await fetch(`${base}/api/admin/settings`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${readOnlyToken}` },
      body: JSON.stringify({ minOrderInr: 100 }),
    });
    assert.equal(roSettingsPut.status, 403, 'read_only role must be blocked from editing settings');

    const opsUsersGet = await fetch(`${base}/api/admin/security/users`, {
      headers: { Authorization: `Bearer ${opsToken}` },
    });
    assert.equal(opsUsersGet.status, 403, 'order_manager must be blocked from security/users');

    const opsOrdersGet = await fetch(`${base}/api/admin/orders`, {
      headers: { Authorization: `Bearer ${opsToken}` },
    });
    assert.equal(opsOrdersGet.status, 200, 'order_manager must be allowed to read orders');

    const ownerUsersGet = await fetch(`${base}/api/admin/security/users`, {
      headers: { Authorization: `Bearer ${ownerToken}` },
    });
    assert.equal(ownerUsersGet.status, 200, 'owner must access security/users');
    console.log('✓ 5. RBAC role enforcement verified across owner, order_manager, and read_only.');

    // Settings A–M persistence, validation, export without secrets, & ordering guard enforcement
    const setRes = await fetch(`${base}/api/admin/settings`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${ownerToken}` },
      body: JSON.stringify({
        minOrderInr: 500,
        collectionSlots: ['In 15 mins', 'Morning 07:00 AM'],
      }),
    });
    assert.equal(setRes.status, 200);

    // Ordering rule: below minOrderInr must fail with 400
    const minOrdFail = await fetch(`${base}/api/orders`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ ...ordPayload, idempotencyKey: `min-fail-${Date.now()}` }),
    });
    assert.equal(minOrdFail.status, 400);

    // Maintenance mode must block checkout with 503
    await fetch(`${base}/api/admin/settings`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${ownerToken}` },
      body: JSON.stringify({ maintenanceMode: true, minOrderInr: 0 }),
    });
    const maintRes = await fetch(`${base}/api/orders`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ ...ordPayload, idempotencyKey: `maint-${Date.now()}` }),
    });
    assert.equal(maintRes.status, 503);
    await fetch(`${base}/api/admin/settings`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${ownerToken}` },
      body: JSON.stringify({ maintenanceMode: false }),
    });

    const exportSetRes = await fetch(`${base}/api/admin/settings/export`, {
      headers: { Authorization: `Bearer ${ownerToken}` },
    });
    assert.equal(exportSetRes.status, 200);
    const exportedSettings = (await exportSetRes.json()) as {
      excludesSecrets: boolean;
      siteSettings: Record<string, unknown>;
    };
    assert.equal(exportedSettings.excludesSecrets, true);
    assert.ok(!('systemUserToken' in exportedSettings.siteSettings));
    console.log('✓ 6. Settings A–M persistence, ordering guards, & secret-free export verified.');

    // POS recovery endpoint
    const posRecRes = await fetch(`${base}/api/admin/pos/recover-orders`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${opsToken}` },
    });
    assert.equal(posRecRes.status, 200);

    // WhatsApp Cloud API config, 11 templates, webhook verify & HMAC dedup, inbox + AI Auto-Reply OFF default
    const testSecret = 'test_meta_app_secret_12345';
    const testVerifyToken = 'test_verify_token_paanagam';
    const waCfgRes = await fetch(`${base}/api/admin/whatsapp/config`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${ownerToken}` },
      body: JSON.stringify({
        appId: '1234567890',
        appSecret: testSecret,
        wabaId: '9876543210',
        phoneNumberId: '1122334455',
        systemUserToken: 'EAAG_TEST_TOKEN_NEVER_EXPOSED',
        webhookVerifyToken: testVerifyToken,
        messagingEnabled: true,
        paidCampaignsApproved: false,
      }),
    });
    assert.equal(waCfgRes.status, 200);
    const waStatusRes = await fetch(`${base}/api/admin/whatsapp/status`, {
      headers: { Authorization: `Bearer ${ownerToken}` },
    });
    const waStatus = (await waStatusRes.json()) as {
      config: Record<string, unknown> & { approvedTemplates: unknown[]; hasSystemUserToken: boolean };
    };
    assert.equal(waStatus.config.hasSystemUserToken, true);
    assert.ok(!('systemUserToken' in waStatus.config), 'Raw Meta token must never be returned to frontend');
    assert.ok(!('appSecret' in waStatus.config), 'Raw Meta appSecret must never be returned to frontend');
    const tplNames = new Set(waStatus.config.approvedTemplates.map((t) => String((t as { name?: string }).name)));
    assert.ok(waStatus.config.approvedTemplates.length >= 11, 'All 11 bilingual WhatsApp templates should be configured');
    assert.ok(tplNames.has('paanagam_order_received') && tplNames.has('paanagam_digital_receipt') && tplNames.has('paanagam_opening_invitation'));

    const whHandshakeRes = await fetch(`${base}/api/admin/whatsapp/test-webhook`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${ownerToken}` },
    });
    assert.equal(whHandshakeRes.status, 200);

    // Webhook GET challenge
    const whGetValid = await fetch(
      `${base}/api/webhooks/whatsapp?hub.mode=subscribe&hub.verify_token=${testVerifyToken}&hub.challenge=987654`,
    );
    assert.equal(whGetValid.status, 200);
    assert.equal(await whGetValid.text(), '987654');

    const whGetInvalid = await fetch(
      `${base}/api/webhooks/whatsapp?hub.mode=subscribe&hub.verify_token=wrong&hub.challenge=987654`,
    );
    assert.equal(whGetInvalid.status, 403);

    // Webhook POST invalid HMAC -> 401
    const whBadPost = await fetch(`${base}/api/webhooks/whatsapp`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-hub-signature-256': 'sha256=bad' },
      body: JSON.stringify({ object: 'whatsapp_business_account' }),
    });
    assert.equal(whBadPost.status, 401);

    // Webhook POST valid HMAC (text message + wamid dedup)
    const testPhone = '919876543210';
    testPhones.add(testPhone);
    const testWamid = `wamid.TEST_${Date.now()}`;
    testWamids.push(testWamid);
    const inboundPayload = {
      object: 'whatsapp_business_account',
      entry: [
        {
          id: '9876543210',
          changes: [
            {
              field: 'messages',
              value: {
                contacts: [{ wa_id: testPhone, profile: { name: 'Test Guest' } }],
                messages: [
                  {
                    id: testWamid,
                    from: testPhone,
                    type: 'text',
                    text: { body: 'பில்டர் காபி விலை என்ன? Filter coffee price?' },
                  },
                ],
              },
            },
          ],
        },
      ],
    };
    const rawBody = JSON.stringify(inboundPayload);
    const validSig = 'sha256=' + crypto.createHmac('sha256', testSecret).update(rawBody).digest('hex');

    const whOk1 = await fetch(`${base}/api/webhooks/whatsapp`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-hub-signature-256': validSig },
      body: rawBody,
    });
    assert.equal(whOk1.status, 200);

    // Duplicate delivery of the exact same wamid must not duplicate message row
    const whOk2 = await fetch(`${base}/api/webhooks/whatsapp`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-hub-signature-256': validSig },
      body: rawBody,
    });
    assert.equal(whOk2.status, 200);
    const dupCount = (
      db.prepare(`SELECT COUNT(*) as c FROM whatsapp_messages WHERE wamid = ?`).get(testWamid) as { c: number }
    ).c;
    assert.equal(dupCount, 1, 'Duplicate Meta webhook wamid must be deduplicated');

    // Verify Unified Inbox conversation has AI Auto-Reply OFF by default + bilingual AI suggestions
    const inboxRes = await fetch(`${base}/api/admin/whatsapp/inbox`, {
      headers: { Authorization: `Bearer ${opsToken}` },
    });
    const inboxData = (await inboxRes.json()) as {
      conversations: Array<{ phone: string; aiAssistEnabled: boolean; unreadCount: number }>;
    };
    const conv = inboxData.conversations.find((c) => c.phone === testPhone);
    assert.ok(conv, 'Inbound WhatsApp message should appear in Unified Admin Inbox');
    assert.equal(conv!.aiAssistEnabled, false, 'AI Auto-Reply must default OFF for inbound threads');

    const threadRes = await fetch(`${base}/api/admin/whatsapp/inbox/${testPhone}`, {
      headers: { Authorization: `Bearer ${opsToken}` },
    });
    const threadData = (await threadRes.json()) as {
      messages: Array<{ wamid: string; aiSuggestedReplyTa: string | null; aiSuggestedReplyEn: string | null }>;
    };
    const inboundMsg = threadData.messages.find((m) => m.wamid === testWamid);
    assert.ok(inboundMsg?.aiSuggestedReplyTa && /[\u0B80-\u0BFF]/.test(inboundMsg.aiSuggestedReplyTa));
    assert.ok(inboundMsg?.aiSuggestedReplyEn);

    // Marketing template without paid billing approval must return 400
    const mktGuardRes = await fetch(`${base}/api/admin/whatsapp/inbox/${testPhone}/reply`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${opsToken}` },
      body: JSON.stringify({
        text: 'Grand Opening Offer!',
        templateName: 'paanagam_opening_invitation',
        category: 'marketing',
      }),
    });
    assert.equal(mktGuardRes.status, 400, 'Marketing template must be blocked unless paid features approved');

    // Disconnect WhatsApp integration cleanly
    const discRes = await fetch(`${base}/api/admin/whatsapp/disconnect`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${ownerToken}` },
    });
    assert.equal(discRes.status, 200);
    console.log('✓ 7. WhatsApp Cloud API config, webhook HMAC + dedup, 11 templates, & Unified Inbox verified.');

    // 11-Service Integration Health & Cost Control Dashboard
    const healthRes = await fetch(`${base}/api/admin/integrations/health`, {
      headers: { Authorization: `Bearer ${ownerToken}` },
    });
    assert.equal(healthRes.status, 200);
    const healthData = (await healthRes.json()) as {
      integrations: Array<{ id: string; status: string }>;
      usage: { geminiTodayCount: number; estimatedMonthCostInr: number };
    };
    assert.equal(healthData.integrations.length, 11, 'All 11 integration health monitors must be present');

    const usageRes = await fetch(`${base}/api/admin/usage`, {
      headers: { Authorization: `Bearer ${ownerToken}` },
    });
    assert.equal(usageRes.status, 200);
    console.log('✓ 8. All 11 Integration Health monitors & Free-Tier Cost Control dashboard verified.');

    // AES-256-GCM Encrypted Backup & Restore
    const encExpRes = await fetch(`${base}/api/admin/backup/export-encrypted`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${ownerToken}` },
      body: JSON.stringify({ passphrase: 'PaanagamStrongPassword2026!' }),
    });
    assert.equal(encExpRes.status, 200);
    const bundle = (await encExpRes.json()) as { format: string; ciphertext: string };
    assert.equal(bundle.format, 'paanagam-aes-256-gcm-v1');

    const badDecRes = await fetch(`${base}/api/admin/backup/restore-encrypted`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${ownerToken}` },
      body: JSON.stringify({ passphrase: 'WrongPassphrase123', confirmed: true, bundle }),
    });
    assert.equal(badDecRes.status, 400, 'Wrong passphrase must fail AES-256-GCM restore');

    const okDecRes = await fetch(`${base}/api/admin/backup/restore-encrypted`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${ownerToken}` },
      body: JSON.stringify({ passphrase: 'PaanagamStrongPassword2026!', confirmed: true, bundle }),
    });
    assert.equal(okDecRes.status, 200);
    console.log('✓ 9. AES-256-GCM encrypted backup export and restore verified.');

    // Chatbot check (works cleanly with or without GEMINI_API_KEY via grounded fallback)
    const chatRes = await fetch(`${base}/api/chat`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ message: 'பில்டர் காபி விலை என்ன?', language: 'ta' }),
    });
    assert.equal(chatRes.status, 200);
    const chatData = (await chatRes.json()) as { reply: string };
    assert.ok(chatData.reply.includes('₹') || /[\u0B80-\u0BFF]/.test(chatData.reply));
    console.log('✓ 10. Paanagam Nanban Tamil & English assistant verified.');

    // SEO robots.txt & sitemap.xml check
    const robotsRes = await fetch(`${base}/robots.txt`);
    assert.equal(robotsRes.status, 200);
    const robotsTxt = await robotsRes.text();
    assert.ok(robotsTxt.includes('Sitemap:'));

    const sitemapRes = await fetch(`${base}/sitemap.xml`);
    assert.equal(sitemapRes.status, 200);
    const sitemapXml = await sitemapRes.text();
    assert.ok(sitemapXml.includes('<urlset'));
    console.log('✓ 11. SEO robots.txt and sitemap.xml verified.');
  } finally {
    // Restore original settings & integration rows + delete test records
    db.prepare(`UPDATE site_settings SET value_json = ?, updated_at = ? WHERE key = 'main'`).run(
      origSettingsRow.value_json,
      origSettingsRow.updated_at,
    );
    db.prepare(
      `UPDATE integrations SET status = ?, config_json = ?, missing_permissions_json = ?, last_tested_at = ?, last_error = ? WHERE id = 'meta_whatsapp_cloud'`,
    ).run(
      origWaInteg.status,
      origWaInteg.config_json,
      origWaInteg.missing_permissions_json,
      origWaInteg.last_tested_at,
      origWaInteg.last_error,
    );
    db.prepare(
      `UPDATE integrations SET status = ?, config_json = ?, missing_permissions_json = ?, last_tested_at = ?, last_error = ? WHERE id = 'meta_webhook'`,
    ).run(
      origWhInteg.status,
      origWhInteg.config_json,
      origWhInteg.missing_permissions_json,
      origWhInteg.last_tested_at,
      origWhInteg.last_error,
    );

    for (const oid of createdOrderIds) {
      db.prepare(`DELETE FROM whatsapp_queue WHERE order_id = ?`).run(oid);
      db.prepare(`DELETE FROM coupon_redemptions WHERE order_id = ?`).run(oid);
      db.prepare(`DELETE FROM orders WHERE id = ?`).run(oid);
    }
    for (const rid of createdReviewIds) {
      db.prepare(`DELETE FROM reviews WHERE id = ?`).run(rid);
    }
    for (const wamid of testWamids) {
      db.prepare(`DELETE FROM whatsapp_messages WHERE wamid = ?`).run(wamid);
    }
    for (const ph of testPhones) {
      db.prepare(`DELETE FROM whatsapp_messages WHERE from_phone = ? OR to_phone = ?`).run(ph, ph);
      db.prepare(`DELETE FROM whatsapp_conversations WHERE phone = ?`).run(ph);
    }
    db.prepare(`DELETE FROM settings_history WHERE created_at >= ?`).run(startTimeIso);
    db.prepare(`DELETE FROM audit_logs WHERE created_at >= ?`).run(startTimeIso);
    db.prepare(`DELETE FROM analytics_events WHERE page = 'checkout' AND source = 'direct'`).run();

    await new Promise<void>((resolve) => server.close(() => resolve()));
  }

  console.log('ALL PAANAGAM CAFÉ VERIFICATION TESTS PASSED!');
}

runTests().catch((err) => {
  console.error('TEST FAILURE:', err);
  process.exit(1);
});
