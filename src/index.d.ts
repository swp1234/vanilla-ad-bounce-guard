export interface AdBouncePolicyResult {
  decision: 'block' | 'delay' | 'load';
  delayMs: number;
  reason: string;
}

export function isLocalOrPreviewHost(hostname?: string, protocol?: string): boolean;
export function isAutomatedBrowser(nav?: { webdriver?: boolean; userAgent?: string }): boolean;
export function isDirectBounceRisk(ctx?: {
  referrer?: string;
  innerWidth?: number;
  coarsePointer?: boolean;
  desktopDelayMs?: number;
  mobileDelayMs?: number;
}): { risky: boolean; delayMs: number; reason: string };
export function evaluateAdLoadPolicy(env?: {
  hostname?: string;
  protocol?: string;
  referrer?: string;
  innerWidth?: number;
  coarsePointer?: boolean;
  desktopDelayMs?: number;
  mobileDelayMs?: number;
  spamReferrers?: string[];
  navigator?: { webdriver?: boolean; userAgent?: string };
}): AdBouncePolicyResult;
export function createAdBounceGuard(options: {
  onLoad: (reason: string) => void;
  desktopDelayMs?: number;
  mobileDelayMs?: number;
  spamReferrers?: string[];
}): {
  state: AdBouncePolicyResult;
  start(): AdBouncePolicyResult;
  unlock(): void;
  destroy(): void;
};
