import test from 'node:test';
import assert from 'node:assert/strict';
import {
  isLocalOrPreviewHost,
  isAutomatedBrowser,
  isDirectBounceRisk,
  evaluateAdLoadPolicy,
  createAdBounceGuard,
} from '../src/index.js';

test('blocks localhost and preview hosts', () => {
  assert.equal(isLocalOrPreviewHost('127.0.0.1', 'http:'), true);
  assert.equal(isLocalOrPreviewHost('localhost', 'http:'), true);
  assert.equal(isLocalOrPreviewHost('dopabrain.com', 'file:'), true);
  assert.equal(isLocalOrPreviewHost('dopabrain.com', 'https:'), false);
});

test('blocks automated browsers and headless UAs', () => {
  assert.equal(isAutomatedBrowser({ webdriver: true, userAgent: 'Mozilla/5.0' }), true);
  assert.equal(isAutomatedBrowser({ webdriver: false, userAgent: 'Mozilla/5.0 HeadlessChrome/131.0' }), true);
  assert.equal(isAutomatedBrowser({ webdriver: false, userAgent: 'Playwright' }), true);
  assert.equal(isAutomatedBrowser({ webdriver: false, userAgent: 'Mozilla/5.0 Chrome/131.0' }), false);
});

test('applies desktop vs mobile delay only on referrer-less direct visits', () => {
  const desktopDirect = isDirectBounceRisk({ referrer: '', innerWidth: 1440 });
  assert.deepEqual(desktopDirect, { risky: true, delayMs: 6000, reason: 'direct_desktop_bounce_guard' });

  const mobileDirect = isDirectBounceRisk({ referrer: '', innerWidth: 390, coarsePointer: true });
  assert.deepEqual(mobileDirect, { risky: true, delayMs: 2500, reason: 'direct_mobile_bounce_guard' });

  const search = isDirectBounceRisk({ referrer: 'https://www.bing.com/', innerWidth: 1440 });
  assert.deepEqual(search, { risky: false, delayMs: 0, reason: 'referred_visit' });
});

test('evaluateAdLoadPolicy enforces full precedence chain', () => {
  const local = evaluateAdLoadPolicy({ hostname: '127.0.0.1', referrer: 'https://google.com' });
  assert.equal(local.decision, 'block');
  assert.equal(local.reason, 'local_preview_host');

  const bot = evaluateAdLoadPolicy({
    hostname: 'dopabrain.com',
    navigator: { webdriver: true },
    referrer: 'https://google.com',
  });
  assert.equal(bot.decision, 'block');
  assert.equal(bot.reason, 'automated_browser_guard');

  const spam = evaluateAdLoadPolicy({
    hostname: 'dopabrain.com',
    referrer: 'https://serpcraft.online/ref',
    spamReferrers: ['serpcraft.online'],
  });
  assert.equal(spam.decision, 'block');
  assert.equal(spam.reason, 'spam_referrer_guard');

  const referred = evaluateAdLoadPolicy({
    hostname: 'dopabrain.com',
    referrer: 'https://www.bing.com/',
    navigator: { webdriver: false, userAgent: 'Chrome/131' },
  });
  assert.equal(referred.decision, 'load');
  assert.equal(referred.reason, 'immediate');
});

test('createAdBounceGuard loads once and cleans up safely', () => {
  let count = 0;
  let lastReason = '';
  const guard = createAdBounceGuard({
    onLoad(reason) {
      count += 1;
      lastReason = reason;
    },
  });
  guard.unlock();
  guard.unlock();
  assert.equal(count, 1);
  assert.equal(lastReason, 'user_engagement');
  guard.destroy();
});

test('createAdBounceGuard throws without callback', () => {
  assert.throws(() => createAdBounceGuard({}), TypeError);
});
