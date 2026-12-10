# vanilla-ad-bounce-guard

Zero-dependency vanilla JavaScript guard that protects AdSense and programmatic ad scripts from **localhost preview pollution (`127.0.0.1`)**, **automated/headless browsers**, and **0-second direct bounce traffic**.

## Why

When static sites and web apps load raw third-party ad scripts at `0ms`:
1. Local previews (`127.0.0.1` / `localhost`) and Playwright/Puppeteer tests send wasted ad requests with `$0.00` fill.
2. Direct zero-referrer scraper/bounce sessions inflate requested-ad volume while generating zero viewable impressions, cratering AdSense coverage and RPM.

`vanilla-ad-bounce-guard` gates ad script injection until the visit clears host/automation checks and either carries a valid referrer or demonstrates real user engagement (`scroll`, `click`, `keydown`, `touchstart`, `pointerdown`).

## Install & Use

```js
import { createAdBounceGuard } from 'vanilla-ad-bounce-guard';

const guard = createAdBounceGuard({
  desktopDelayMs: 6000,
  mobileDelayMs: 2500,
  spamReferrers: ['serpcraft.online'],
  onLoad(reason) {
    const s = document.createElement('script');
    s.async = true;
    s.src = 'https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js?client=ca-pub-XXXXXXXXXXXXXXXX';
    s.crossOrigin = 'anonymous';
    document.head.appendChild(s);
  }
});

guard.start();
```

## API

- `evaluateAdLoadPolicy(env)` -> `{ decision: 'block' | 'delay' | 'load', delayMs, reason }`
- `isLocalOrPreviewHost(hostname, protocol)`
- `isAutomatedBrowser(navigator)`
- `isDirectBounceRisk(context)`
- `createAdBounceGuard({ onLoad, desktopDelayMs, mobileDelayMs, spamReferrers })`

## Production Origins

Built during reliability & RPM hardening on:
- [DopaBrain Mental Wellness Lab](https://dopabrain.com/portal/tools/wellness-lab.html)
- [Stress Check](https://dopabrain.com/stress-check/)
- [HSP Sensitivity Test](https://dopabrain.com/hsp-test/)

MIT License — see [LICENSE](./LICENSE).
