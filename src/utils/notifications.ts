import type { SignalId } from '../types/stress';

export type NotificationPermissionState = 'default' | 'granted' | 'denied' | 'unsupported';

export interface StressRemedy {
  id: string;
  title: string;
  duration: string;
  summary: string;
  steps: string[];
  forSignals: SignalId[];
}

export const ALL_REMEDIES: StressRemedy[] = [
  {
    id: 'cognitive-reset',
    title: 'Box Breathing & Jaw Release',
    duration: '60s',
    summary: 'Calms acute cognitive overload and lowers brow/jaw tension.',
    steps: [
      'Lower your hands from your face and rest them palms-down.',
      'Unclench your jaw and let your tongue rest softly.',
      'Inhale 4s, hold 4s, exhale slowly for 6s (repeat 4 times).',
    ],
    forSignals: ['HAND_ON_FOREHEAD', 'HEAD_IN_HANDS', 'BROW_FURROW', 'TENSE_EXPRESSION'],
  },
  {
    id: 'neck-shoulder-release',
    title: 'Neck & Shoulder Decompression',
    duration: '45s',
    summary: 'Relieves stiff-neck strain and elevated trapezius tension.',
    steps: [
      'Drop both shoulders away from your ears on a long exhale.',
      'Slowly roll your shoulders backward 5 times.',
      'Gently tilt right ear to right shoulder for 10s, then switch sides.',
    ],
    forSignals: ['NECK_RUB', 'SHOULDER_TENSION'],
  },
  {
    id: 'eye-20-20-20',
    title: '20-20-20 Eye Strain Relief',
    duration: '30s',
    summary: 'Refreshes dry, fatigued eyes from sustained screen focus.',
    steps: [
      'Look at an object at least 20 feet away for 20 seconds.',
      'Close your eyes softly for 5 seconds, then blink slowly 5 times.',
      'Slightly dim screen glare or lean back an extra hand-width.',
    ],
    forSignals: ['EYE_FATIGUE'],
  },
  {
    id: 'posture-reset',
    title: 'Desk Posture & Spine Reset',
    duration: '45s',
    summary: 'Reverses forward hunch and head-down desk slump.',
    steps: [
      'Plant both feet flat and slide your hips to the back of the chair.',
      'Stack ears over shoulders and lift your chest gently.',
      'Stand up and stretch arms overhead for 10s if possible.',
    ],
    forSignals: ['DESK_SLUMP', 'FORWARD_HUNCH'],
  },
  {
    id: 'grounding-fidget',
    title: 'Grounding & Hydration Pause',
    duration: '45s',
    summary: 'Interrupts restless finger-drumming and agitated movement.',
    steps: [
      'Pause typing and press both palms flat on the desk for 5s.',
      'Take 3 slow sips of water away from the keyboard.',
      'Do one slow shoulder drop before returning to a single task.',
    ],
    forSignals: ['HIGH_FIDGETING'],
  },
];

/**
 * Returns remedies prioritized for the employee's currently detected signals.
 * Falls back to the top 3 core workstation resets when no signals are active.
 */
export function getRemediesForSignals(activeIds: SignalId[], limit = 3): StressRemedy[] {
  if (activeIds.length === 0) {
    return ALL_REMEDIES.slice(0, limit);
  }
  const activeSet = new Set(activeIds);
  const matched = ALL_REMEDIES.filter((r) => r.forSignals.some((s) => activeSet.has(s)));
  const rest = ALL_REMEDIES.filter((r) => !matched.includes(r));
  return [...matched, ...rest].slice(0, limit);
}

/**
 * Formats a concise, actionable notification body pairing the alert trigger
 * with the top matching stress-relief remedy.
 */
export function buildNotificationRemedySummary(
  activeIds: SignalId[],
  recommendation: string
): string {
  const [topRemedy] = getRemediesForSignals(activeIds, 1);
  const stepHint = topRemedy ? ` Remedy (${topRemedy.title}): ${topRemedy.steps[0]}` : '';
  return `${recommendation}${stepHint} Tap to start a 60s guided reset.`;
}

export function getNotificationPermission(): NotificationPermissionState {
  if (typeof window === 'undefined' || !('Notification' in window)) {
    return 'unsupported';
  }
  return Notification.permission;
}

export async function requestNotificationPermission(): Promise<NotificationPermissionState> {
  if (typeof window === 'undefined' || !('Notification' in window)) {
    return 'unsupported';
  }
  try {
    const result = await Notification.requestPermission();
    return result;
  } catch {
    return 'denied';
  }
}

export interface StressNotificationOptions {
  title: string;
  body: string;
  tag?: string;
  onClick?: () => void;
}

/**
 * Sends a browser notification safely across desktop and mobile browsers,
 * falling back to ServiceWorkerRegistration.showNotification when required.
 */
export function sendStressNotification(options: StressNotificationOptions): boolean {
  if (getNotificationPermission() !== 'granted') return false;

  const tag = options.tag ?? 'pulseguard-stress-alert';
  try {
    const notification = new Notification(options.title, {
      body: options.body,
      tag,
      renotify: true,
    } as NotificationOptions);
    notification.onclick = () => {
      try {
        window.focus();
      } catch {
        // Ignore window.focus restrictions
      }
      options.onClick?.();
      notification.close();
    };
    return true;
  } catch {
    // Android Chrome requires ServiceWorkerRegistration.showNotification
    if (typeof navigator !== 'undefined' && 'serviceWorker' in navigator) {
      void navigator.serviceWorker
        .getRegistration()
        .then((reg) => {
          if (reg) {
            return reg.showNotification(options.title, {
              body: options.body,
              tag,
            });
          }
          return undefined;
        })
        .catch(() => undefined);
    }
    return false;
  }
}
