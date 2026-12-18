import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import {
  SPLASH_MIN_DURATION_MS,
  SPLASH_TIMEOUT_MS,
  SPLASH_FADE_OUT_MS,
  computeSplashProgress,
} from './DailyLexSplashScreen';

test('DailyLexSplashScreen timing constants enforce 2.5s minimum and 10s timeout', () => {
  assert.equal(SPLASH_MIN_DURATION_MS, 2500, 'Minimum splash screen duration must be 2.5s');
  assert.equal(SPLASH_TIMEOUT_MS, 10000, 'Watchdog timeout must be 10s');
  assert.equal(SPLASH_FADE_OUT_MS, 300, 'Fade out transition must be 300ms');
});

test('computeSplashProgress ramps smoothly to 90% over 2.5s, crawls while waiting, and completes only when ready', () => {
  // Mid-splash even if data is ready early: do NOT complete before 2.5s
  const earlyReady = computeSplashProgress({
    elapsedMs: 1250,
    minDurationMs: 2500,
    timeoutMs: 10000,
    isDataReady: true,
    hasError: false,
  });
  assert.equal(earlyReady.progress, 45);
  assert.equal(earlyReady.shouldComplete, false);
  assert.equal(earlyReady.shouldShowError, false);

  // At 2.5s when data IS ready: hits 100% and completes
  const readyAtMin = computeSplashProgress({
    elapsedMs: 2500,
    minDurationMs: 2500,
    timeoutMs: 10000,
    isDataReady: true,
    hasError: false,
  });
  assert.equal(readyAtMin.progress, 100);
  assert.equal(readyAtMin.shouldComplete, true);
  assert.equal(readyAtMin.shouldShowError, false);

  // At 2.5s when data is NOT ready: crawls at 90% and waits
  const waitingAtMin = computeSplashProgress({
    elapsedMs: 2500,
    minDurationMs: 2500,
    timeoutMs: 10000,
    isDataReady: false,
    hasError: false,
  });
  assert.equal(waitingAtMin.progress, 90);
  assert.equal(waitingAtMin.shouldComplete, false);
  assert.equal(waitingAtMin.shouldShowError, false);

  // Halfway through crawl window (6250ms): crawls gently between 90% and 95%
  const crawling = computeSplashProgress({
    elapsedMs: 6250,
    minDurationMs: 2500,
    timeoutMs: 10000,
    isDataReady: false,
    hasError: false,
  });
  assert.equal(crawling.progress, 92.5);
  assert.equal(crawling.shouldComplete, false);
  assert.equal(crawling.shouldShowError, false);

  // At 10s timeout when still not ready: triggers friendly error
  const timedOut = computeSplashProgress({
    elapsedMs: 10000,
    minDurationMs: 2500,
    timeoutMs: 10000,
    isDataReady: false,
    hasError: false,
  });
  assert.equal(timedOut.shouldShowError, true);
  assert.equal(timedOut.shouldComplete, false);

  // Early failure triggers error immediately
  const earlyError = computeSplashProgress({
    elapsedMs: 300,
    minDurationMs: 2500,
    timeoutMs: 10000,
    isDataReady: false,
    hasError: true,
  });
  assert.equal(earlyError.shouldShowError, true);
  assert.equal(earlyError.shouldComplete, false);
});

test('DailyLexSplashScreen markup complies with design specs, Stitch radii, retry restart, and bans technical messages', () => {
  const filePath = resolve(process.cwd(), 'src/components/DailyLexSplashScreen.tsx');
  const source = readFileSync(filePath, 'utf-8');

  // Verify test id and retry restart hook
  assert.match(source, /data-testid="dailylex-splash-screen"/);
  assert.match(source, /retryAttempt/);
  assert.match(source, /\[minDurationMs, timeoutMs, retryAttempt\]/);

  const logoPath = resolve(process.cwd(), 'src/components/DailyLexLogo.tsx');
  const logoSource = readFileSync(logoPath, 'utf-8');
  const titlePath = resolve(process.cwd(), 'src/components/TitleScreen.tsx');
  const titleSource = readFileSync(titlePath, 'utf-8');

  // Verify DailyLex brand logo and exact Stitch radii via shared DailyLexLogo
  assert.match(source, /DailyLex/);
  assert.match(source, /<DailyLexLogo\s*\/>/);
  assert.match(titleSource, /<DailyLexLogo\s*\/>/);
  assert.match(logoSource, /data-testid="dailylex-logo"/);
  assert.match(logoSource, /rounded-\[16px\]/);
  assert.match(logoSource, /rounded-\[6px\]/);
  assert.match(logoSource, /bg-\[#10B981\][\s\S]*?>\s*D\s*<\/div>/);
  assert.match(logoSource, /bg-\[#F59E0B\][\s\S]*?>\s*L\s*<\/div>/);
  assert.equal((logoSource.match(/bg-\[#2D3449\]/g) ?? []).length, 2);
  assert.match(source, /rounded-\[16px\]/);
  assert.match(source, /rounded-\[12px\]/);

  // Verify five LOADS letter tiles with dynamic slate-to-color wave classes
  assert.match(source, />\s*L\s*<\/div>/);
  assert.match(source, />\s*O\s*<\/div>/);
  assert.match(source, />\s*A\s*<\/div>/);
  assert.match(source, />\s*D\s*<\/div>/);
  assert.match(source, />\s*S\s*<\/div>/);
  assert.match(source, /animate-tile-wave-green/);
  assert.match(source, /animate-tile-wave-amber/);
  assert.match(source, /animate-tile-wave-slate/);
  assert.match(source, /tile-bevel/);

  // Verify progress bar and muted copy
  assert.match(source, /role="progressbar"/);
  assert.match(source, /Getting today’s puzzle ready/);
  assert.match(source, /One word\. One day\./);

  // Verify strict absence of technical messages
  assert.doesNotMatch(source, /Syncing your profile/i);
  assert.doesNotMatch(source, /Verifying your Telegram account/i);
  assert.doesNotMatch(source, /Loading today's puzzle/i);

  // Verify friendly error message and retry button
  assert.match(source, /Could not load game\. Please check your connection\./);
  assert.match(source, /Try again/);
  assert.match(source, /data-testid="splash-retry-btn"/);
});

test('App.tsx integrates DailyLexSplashScreen and restores TelegramRequiredModal for auth_required', () => {
  const filePath = resolve(process.cwd(), 'src/App.tsx');
  const source = readFileSync(filePath, 'utf-8');

  assert.match(source, /import\s*\{\s*DailyLexSplashScreen\s*\}\s*from\s*'\.\/components\/DailyLexSplashScreen'/);
  assert.match(source, /import\s*\{\s*TelegramRequiredModal\s*\}\s*from\s*'\.\/components\/TelegramRequiredModal'/);
  assert.match(source, /if\s*\(\s*authStatus\s*===\s*'auth_required'\s*\)/);
  assert.match(source, /<TelegramRequiredModal/);
  assert.match(source, /isSplashDismissed/);
  assert.match(source, /<DailyLexSplashScreen/);
  assert.match(source, /onComplete=\{\(\)\s*=>\s*setIsSplashDismissed\(true\)\}/);
  assert.doesNotMatch(source, /<AuthGateScreen/);
});
