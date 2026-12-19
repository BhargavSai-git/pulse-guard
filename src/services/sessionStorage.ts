import type { SessionRecord, StressEvent } from '../types/stress';

const SESSIONS_KEY = 'pulseguard_sessions_v1';
const EVENTS_KEY = 'pulseguard_events_v1';
const MAX_SESSIONS = 30;

export function loadSessions(): SessionRecord[] {
  try {
    const raw = localStorage.getItem(SESSIONS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function saveSession(record: SessionRecord): SessionRecord[] {
  const existing = loadSessions().filter((s) => s.id !== record.id);
  const updated = [record, ...existing].slice(0, MAX_SESSIONS);
  try {
    localStorage.setItem(SESSIONS_KEY, JSON.stringify(updated));
  } catch {
    // Ignore storage quota errors in private browsing
  }
  return updated;
}

export function loadSavedEvents(): StressEvent[] {
  try {
    const raw = localStorage.getItem(EVENTS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function saveEvents(events: StressEvent[]): void {
  try {
    localStorage.setItem(EVENTS_KEY, JSON.stringify(events.slice(0, 100)));
  } catch {
    // Ignore storage quota errors
  }
}

export function clearAllStoredData(): void {
  try {
    localStorage.removeItem(SESSIONS_KEY);
    localStorage.removeItem(EVENTS_KEY);
  } catch {
    // Ignore
  }
}

function triggerDownload(filename: string, content: string, mimeType: string): void {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(url);
}

export function exportSessionsAsJSON(sessions: SessionRecord[], events: StressEvent[]): void {
  const payload = {
    exportedAt: new Date().toISOString(),
    privacyNote: 'Local telemetry summary only. Zero video frames or images stored.',
    sessions,
    recentEvents: events,
  };
  triggerDownload(
    `pulseguard-report-${new Date().toISOString().slice(0, 10)}.json`,
    JSON.stringify(payload, null, 2),
    'application/json'
  );
}

function escapeCsvCell(value: string | number): string {
  const raw = String(value);
  const safe = /^[=+\-@\t\r]/.test(raw) ? `'${raw}` : raw;
  return /[",\n\r]/.test(safe) ? `"${safe.replace(/"/g, '""')}"` : safe;
}

export function exportSessionsAsCSV(sessions: SessionRecord[]): void {
  const headers = [
    'Session ID',
    'Started At',
    'Duration (s)',
    'Source',
    'Window (s)',
    'Avg Stress',
    'Peak Stress',
    'High Stress Duration (s)',
    'Events Count',
    'Top Triggers',
  ];

  const rows = sessions.map((s) =>
    [
      s.id,
      new Date(s.startedAt).toISOString(),
      s.durationSec,
      s.sourceType,
      s.windowSeconds,
      s.avgStressScore,
      s.peakStressScore,
      s.highStressDurationSec,
      s.eventsCount,
      s.topTriggers.map((t) => `${t.label} (${t.count})`).join('; '),
    ].map(escapeCsvCell)
  );

  const csv = [headers.map(escapeCsvCell).join(','), ...rows.map((r) => r.join(','))].join('\n');
  triggerDownload(
    `pulseguard-sessions-${new Date().toISOString().slice(0, 10)}.csv`,
    csv,
    'text/csv;charset=utf-8;'
  );
}
