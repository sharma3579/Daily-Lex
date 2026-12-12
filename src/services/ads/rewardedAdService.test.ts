import test from 'node:test';
import assert from 'node:assert/strict';
import { ADS_CONFIG } from '../../config/ads';
import {
  classifyMonetagSdkError,
  classifyMonetagSdkResolution,
  createRewardedAdController,
  getPlacementMessage,
} from './rewardedAdService';

test('ADS_CONFIG holds centralized Monetag zone 12472142 and 10s timeout', () => {
  assert.equal(ADS_CONFIG.monetagZoneId, '12472142');
  assert.equal(ADS_CONFIG.monetagSdkGlobalFn, 'show_12472142');
  assert.equal(ADS_CONFIG.loadTimeoutMs, 10_000);
});

test('classifyMonetagSdkResolution rewards only valued/completed resolutions', () => {
  assert.equal(classifyMonetagSdkResolution(undefined), 'completed');
  assert.equal(classifyMonetagSdkResolution(true), 'completed');
  assert.equal(
    classifyMonetagSdkResolution({ reward_event_type: 'valued', done: true }),
    'completed'
  );
  assert.equal(
    classifyMonetagSdkResolution({ reward_event_type: 'non_valued', done: false }),
    'skipped'
  );
  assert.equal(
    classifyMonetagSdkResolution({ reward_event_type: 'non_valued' }),
    'skipped'
  );
  assert.equal(classifyMonetagSdkResolution({ done: false }), 'skipped');
  assert.equal(classifyMonetagSdkResolution({ completed: false }), 'skipped');
  assert.equal(classifyMonetagSdkResolution({ cancelled: true }), 'skipped');
  assert.equal(classifyMonetagSdkResolution(false), 'skipped');
});

test('classifyMonetagSdkError distinguishes early close from ad load failures', () => {
  assert.equal(classifyMonetagSdkError('Closed by user'), 'skipped');
  assert.equal(classifyMonetagSdkError(new Error('Ad skipped early')), 'skipped');
  assert.equal(classifyMonetagSdkError('Empty feed'), 'failed');
  assert.equal(classifyMonetagSdkError(new Error('Timeout')), 'failed');
  assert.equal(classifyMonetagSdkError(new Error('Network offline')), 'failed');
});

test('controller grants completed only after full ad watch', async () => {
  let receivedTimeout: number | undefined;
  const showRewardedAd = createRewardedAdController({
    getShowFn: () => async (opts) => {
      receivedTimeout = opts?.timeout;
      return { reward_event_type: 'valued', done: true };
    },
    ensureSdkLoaded: async () => true,
    hasActiveAdPresentation: () => false,
    getOverlayBaselineCount: () => 0,
    loadTimeoutMs: 500,
    playbackSafetyTimeoutMs: 1000,
  });

  const res = await showRewardedAd(ADS_CONFIG.placements.dailyRewardDouble);
  assert.deepEqual(res, { status: 'completed' });
  assert.equal(receivedTimeout, 1);
});

test('controller returns skipped with friendly message when closed early', async () => {
  const showRewardedAd = createRewardedAdController({
    getShowFn: () => async () => ({ reward_event_type: 'non_valued', done: false }),
    ensureSdkLoaded: async () => true,
    hasActiveAdPresentation: () => false,
    getOverlayBaselineCount: () => 0,
    loadTimeoutMs: 500,
  });

  const res = await showRewardedAd(ADS_CONFIG.placements.practiceFreeHint);
  assert.deepEqual(res, {
    status: 'skipped',
    message: getPlacementMessage('practice_free_hint', 'skipped'),
  });
});

test('controller returns failed when SDK fails to load or rejects with Empty feed', async () => {
  const blockedController = createRewardedAdController({
    getShowFn: () => null,
    ensureSdkLoaded: async () => false,
    hasActiveAdPresentation: () => false,
    getOverlayBaselineCount: () => 0,
    loadTimeoutMs: 100,
  });

  const blockedRes = await blockedController(ADS_CONFIG.placements.dailyRewardDouble);
  assert.deepEqual(blockedRes, {
    status: 'failed',
    message: getPlacementMessage('daily_reward_double', 'failed'),
  });

  const emptyFeedController = createRewardedAdController({
    getShowFn: () => async () => {
      throw new Error('Empty feed');
    },
    ensureSdkLoaded: async () => true,
    hasActiveAdPresentation: () => false,
    getOverlayBaselineCount: () => 0,
    loadTimeoutMs: 100,
  });

  const emptyRes = await emptyFeedController(ADS_CONFIG.placements.practiceFreeHint);
  assert.deepEqual(emptyRes, {
    status: 'failed',
    message: getPlacementMessage('practice_free_hint', 'failed'),
  });
});

test('controller times out hanging preload when no ad overlay appears', async () => {
  const showRewardedAd = createRewardedAdController({
    getShowFn: () => () => new Promise(() => {}),
    ensureSdkLoaded: async () => true,
    hasActiveAdPresentation: () => false,
    getOverlayBaselineCount: () => 0,
    loadTimeoutMs: 40,
    playbackSafetyTimeoutMs: 200,
  });

  const res = await showRewardedAd(ADS_CONFIG.placements.dailyRewardDouble);
  assert.deepEqual(res, {
    status: 'failed',
    message: getPlacementMessage('daily_reward_double', 'failed'),
  });
});

test('controller allows playback past load timeout when an ad overlay is active', async () => {
  const showRewardedAd = createRewardedAdController({
    getShowFn: () => () =>
      new Promise((resolve) => {
        setTimeout(() => resolve({ reward_event_type: 'valued', done: true }), 80);
      }),
    ensureSdkLoaded: async () => true,
    hasActiveAdPresentation: () => true,
    getOverlayBaselineCount: () => 0,
    loadTimeoutMs: 30,
    playbackSafetyTimeoutMs: 400,
  });

  const res = await showRewardedAd(ADS_CONFIG.placements.practiceFreeHint);
  assert.deepEqual(res, { status: 'completed' });
});

test('controller blocks concurrent double-taps while an ad is in flight', async () => {
  let sdkCalls = 0;
  let releaseAd!: () => void;

  const showRewardedAd = createRewardedAdController({
    getShowFn: () => () => {
      sdkCalls += 1;
      return new Promise<void>((resolve) => {
        releaseAd = resolve;
      });
    },
    ensureSdkLoaded: async () => true,
    hasActiveAdPresentation: () => true,
    getOverlayBaselineCount: () => 0,
    loadTimeoutMs: 200,
    playbackSafetyTimeoutMs: 500,
  });

  const firstPromise = showRewardedAd(ADS_CONFIG.placements.dailyRewardDouble);
  await new Promise((r) => setTimeout(r, 10));
  const secondResult = await showRewardedAd(ADS_CONFIG.placements.dailyRewardDouble);

  assert.equal(secondResult.status, 'failed');
  assert.equal(sdkCalls, 1);

  releaseAd();
  const firstResult = await firstPromise;
  assert.deepEqual(firstResult, { status: 'completed' });
});
