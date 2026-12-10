/**
 * Zero-dependency client-side guard that keeps ad scripts off localhost
 * previews, automated/headless browsers, and zero-second direct bounce hits.
 */

const LOCAL_HOSTS = new Set(['localhost', '127.0.0.1', '0.0.0.0', '::1', '']);
const AUTOMATED_UA_RE = /HeadlessChrome|PhantomJS|Playwright|Puppeteer|Selenium/i;
const INTERACTION_EVENTS = ['scroll', 'click', 'keydown', 'touchstart', 'pointerdown'];

/**
 * Returns true if the current hostname represents a local preview or file origin.
 * @param {string} [hostname]
 * @param {string} [protocol]
 * @returns {boolean}
 */
export function isLocalOrPreviewHost(hostname = '', protocol = 'https:') {
  if (protocol === 'file:') return true;
  const normalized = String(hostname || '').trim().toLowerCase();
  return LOCAL_HOSTS.has(normalized) || normalized.endsWith('.local');
}

/**
 * Returns true for browser automation sessions (navigator.webdriver or headless UAs).
 * @param {{ webdriver?: boolean, userAgent?: string }} [nav]
 * @returns {boolean}
 */
export function isAutomatedBrowser(nav = {}) {
  if (nav && nav.webdriver === true) return true;
  const ua = String((nav && nav.userAgent) || '');
  return AUTOMATED_UA_RE.test(ua);
}

/**
 * Checks whether the current hit is a zero-referrer Direct landing and returns
 * the recommended bounce-hold window (desktop vs mobile).
 * @param {{ referrer?: string, innerWidth?: number, coarsePointer?: boolean, desktopDelayMs?: number, mobileDelayMs?: number }} [ctx]
 * @returns {{ risky: boolean, delayMs: number, reason: string }}
 */
export function isDirectBounceRisk(ctx = {}) {
  const ref = String(ctx.referrer || '').trim();
  if (ref) return { risky: false, delayMs: 0, reason: 'referred_visit' };
  const isMobile = Boolean(ctx.coarsePointer) || (typeof ctx.innerWidth === 'number' && ctx.innerWidth > 0 && ctx.innerWidth < 768);
  const desktopDelayMs = typeof ctx.desktopDelayMs === 'number' ? ctx.desktopDelayMs : 6000;
  const mobileDelayMs = typeof ctx.mobileDelayMs === 'number' ? ctx.mobileDelayMs : 2500;
  return {
    risky: true,
    delayMs: isMobile ? mobileDelayMs : desktopDelayMs,
    reason: isMobile ? 'direct_mobile_bounce_guard' : 'direct_desktop_bounce_guard',
  };
}

/**
 * Evaluates whether an ad script should be blocked, delayed, or loaded immediately.
 * @param {object} [env]
 * @returns {{ decision: 'block' | 'delay' | 'load', delayMs: number, reason: string }}
 */
export function evaluateAdLoadPolicy(env = {}) {
  if (isLocalOrPreviewHost(env.hostname, env.protocol)) {
    return { decision: 'block', delayMs: 0, reason: 'local_preview_host' };
  }
  if (isAutomatedBrowser(env.navigator)) {
    return { decision: 'block', delayMs: 0, reason: 'automated_browser_guard' };
  }
  const spamHosts = Array.isArray(env.spamReferrers) ? env.spamReferrers : [];
  const ref = String(env.referrer || '').toLowerCase();
  if (ref && spamHosts.some((host) => ref.includes(String(host).toLowerCase()))) {
    return { decision: 'block', delayMs: 0, reason: 'spam_referrer_guard' };
  }
  const bounce = isDirectBounceRisk({
    referrer: env.referrer,
    innerWidth: env.innerWidth,
    coarsePointer: env.coarsePointer,
    desktopDelayMs: env.desktopDelayMs,
    mobileDelayMs: env.mobileDelayMs,
  });
  if (bounce.risky && bounce.delayMs > 0) {
    return { decision: 'delay', delayMs: bounce.delayMs, reason: bounce.reason };
  }
  return { decision: 'load', delayMs: 0, reason: 'immediate' };
}

/**
 * Creates a browser controller that invokes `onLoad(reason)` only after passing
 * bot checks and either real user interaction or bounce-window survival.
 * @param {{ onLoad: (reason: string) => void, desktopDelayMs?: number, mobileDelayMs?: number, spamReferrers?: string[] }} options
 */
export function createAdBounceGuard(options) {
  if (!options || typeof options.onLoad !== 'function') {
    throw new TypeError('createAdBounceGuard requires an onLoad callback');
  }

  let loaded = false;
  let timerId = null;

  const state = evaluateAdLoadPolicy({
    hostname: typeof window !== 'undefined' && window.location ? window.location.hostname : '',
    protocol: typeof window !== 'undefined' && window.location ? window.location.protocol : 'https:',
    referrer: typeof document !== 'undefined' ? document.referrer : '',
    innerWidth: typeof window !== 'undefined' ? window.innerWidth : 1280,
    coarsePointer: typeof window !== 'undefined' && typeof window.matchMedia === 'function'
      ? window.matchMedia('(pointer: coarse)').matches
      : false,
    navigator: typeof navigator !== 'undefined' ? navigator : {},
    desktopDelayMs: options.desktopDelayMs,
    mobileDelayMs: options.mobileDelayMs,
    spamReferrers: options.spamReferrers,
  });

  function cleanup() {
    if (timerId !== null) {
      clearTimeout(timerId);
      timerId = null;
    }
    if (typeof window !== 'undefined') {
      for (const evt of INTERACTION_EVENTS) {
        window.removeEventListener(evt, unlock, { passive: true });
      }
    }
  }

  function trigger(reason) {
    if (loaded) return false;
    loaded = true;
    cleanup();
    options.onLoad(reason);
    return true;
  }

  function unlock() {
    trigger('user_engagement');
  }

  function start() {
    if (state.decision === 'block') return state;
    if (state.decision === 'load') {
      trigger(state.reason);
      return state;
    }
    if (typeof window !== 'undefined') {
      for (const evt of INTERACTION_EVENTS) {
        window.addEventListener(evt, unlock, { once: true, passive: true });
      }
      timerId = setTimeout(() => trigger(state.reason), state.delayMs);
    }
    return state;
  }

  return { state, start, unlock, destroy: cleanup };
}
