import { describe, expect, it } from 'vitest';
import { triggerGentleHapticPulse } from '../haptics';
import {
  buildNotificationRemedySummary,
  getRemediesForSignals,
  sendStressNotification,
} from '../notifications';

describe('stress remedies and notifications', () => {
  it('prioritizes remedies matching detected signals', () => {
    const neckRemedies = getRemediesForSignals(['NECK_RUB'], 2);
    expect(neckRemedies[0].id).toBe('neck-shoulder-release');

    const eyeRemedies = getRemediesForSignals(['EYE_FATIGUE'], 2);
    expect(eyeRemedies[0].id).toBe('eye-20-20-20');

    const fidgetRemedies = getRemediesForSignals(['HIGH_FIDGETING'], 2);
    expect(fidgetRemedies[0].id).toBe('grounding-fidget');

    const fallback = getRemediesForSignals([], 3);
    expect(fallback).toHaveLength(3);
  });

  it('builds actionable notification body including a remedy step', () => {
    const body = buildNotificationRemedySummary(
      ['DESK_SLUMP'],
      'Sustained desk slump detected.'
    );
    expect(body).toContain('Sustained desk slump detected.');
    expect(body).toContain('Desk Posture & Spine Reset');
    expect(body).toContain('60s guided reset');
  });

  it('returns false safely when browser Notification permission is unavailable', () => {
    expect(
      sendStressNotification({
        title: 'Test',
        body: 'Test body',
      })
    ).toBe(false);
    expect(typeof triggerGentleHapticPulse()).toBe('boolean');
  });
});
