import { useState } from 'react';
import {
  Area,
  AreaChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { ChevronRight, Clock, Download, FileJson, FileSpreadsheet, Trash2, X } from 'lucide-react';
import { exportSessionsAsCSV, exportSessionsAsJSON } from '../services/sessionStorage';
import type { SessionRecord, StressEvent } from '../types/stress';

interface SessionHistoryTabProps {
  sessions: SessionRecord[];
  events: StressEvent[];
  onClearHistory: () => void;
}

export function SessionHistoryTab({
  sessions,
  events,
  onClearHistory,
}: SessionHistoryTabProps) {
  const [selectedSession, setSelectedSession] = useState<SessionRecord | null>(null);

  return (
    <div className="space-y-5">
      <div className="liquid-glass flex flex-col justify-between gap-3 rounded-3xl p-4 sm:flex-row sm:flex-wrap sm:items-center sm:p-5">
        <div>
          <h2 className="text-base font-semibold text-white">Local Session History &amp; Reports</h2>
          <p className="text-xs text-zinc-400">
            Click any completed session to inspect its stress curve and detected events. Zero video frames are ever saved.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => exportSessionsAsCSV(sessions)}
            disabled={sessions.length === 0}
            className="liquid-pill inline-flex items-center gap-1.5 rounded-full px-3.5 py-2 text-xs font-medium text-zinc-100 transition hover:bg-white/[0.1] disabled:opacity-45"
          >
            <FileSpreadsheet className="h-3.5 w-3.5 text-emerald-200" />
            Export CSV
          </button>

          <button
            type="button"
            onClick={() => exportSessionsAsJSON(sessions, events)}
            disabled={sessions.length === 0 && events.length === 0}
            className="liquid-pill inline-flex items-center gap-1.5 rounded-full px-3.5 py-2 text-xs font-medium text-zinc-100 transition hover:bg-white/[0.1] disabled:opacity-45"
          >
            <FileJson className="h-3.5 w-3.5 text-sky-200" />
            Export JSON
          </button>

          <button
            type="button"
            onClick={() => {
              setSelectedSession(null);
              onClearHistory();
            }}
            disabled={sessions.length === 0 && events.length === 0}
            className="inline-flex items-center gap-1.5 rounded-full border border-rose-300/25 bg-rose-300/10 px-3.5 py-2 text-xs font-medium text-rose-100 transition hover:bg-rose-300/20 disabled:opacity-45"
          >
            <Trash2 className="h-3.5 w-3.5" />
            Clear Local Data
          </button>
        </div>
      </div>

      {/* Selected Session Detail Card */}
      {selectedSession && (
        <div className="liquid-glass rounded-3xl p-5">
          <div className="mb-4 flex items-center justify-between gap-2 border-b border-white/[0.08] pb-3">
            <div>
              <h3 className="text-sm font-semibold text-white">
                Session Details · {new Date(selectedSession.startedAt).toLocaleString()}
              </h3>
              <p className="text-xs text-zinc-400">
                Source: <span className="capitalize">{selectedSession.sourceType}</span> · Duration:{' '}
                {selectedSession.durationSec}s · Avg {selectedSession.avgStressScore}/100 · Peak{' '}
                {selectedSession.peakStressScore}/100
              </p>
            </div>
            <button
              type="button"
              onClick={() => setSelectedSession(null)}
              className="rounded-full p-1.5 text-zinc-400 transition hover:bg-white/[0.08] hover:text-white"
            >
              <X className="h-4 w-4" />
            </button>
          </div>

          <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
            <div className="h-44 lg:col-span-2">
              {selectedSession.timeline && selectedSession.timeline.length >= 2 ? (
                <ResponsiveContainer width="100%" height="100%">
                  <AreaChart
                    data={selectedSession.timeline}
                    margin={{ top: 6, right: 8, left: -20, bottom: 0 }}
                  >
                    <CartesianGrid strokeDasharray="3 3" stroke="rgba(255,255,255,0.06)" />
                    <XAxis dataKey="timeLabel" tick={{ fill: '#71717a', fontSize: 10 }} minTickGap={20} />
                    <YAxis domain={[0, 100]} tick={{ fill: '#71717a', fontSize: 10 }} />
                    <Tooltip
                      contentStyle={{
                        backgroundColor: 'rgba(18, 19, 24, 0.9)',
                        borderColor: 'rgba(255, 255, 255, 0.12)',
                        borderRadius: '0.85rem',
                        fontSize: '12px',
                        color: '#fafafa',
                      }}
                    />
                    <Area
                      type="monotone"
                      dataKey="stressScore"
                      name="Stress Score"
                      stroke="#e4e4e7"
                      strokeWidth={1.8}
                      fill="rgba(228,228,231,0.12)"
                      isAnimationActive={false}
                    />
                  </AreaChart>
                </ResponsiveContainer>
              ) : (
                <div className="flex h-full items-center justify-center rounded-2xl border border-dashed border-white/[0.1] text-xs text-zinc-500">
                  Timeline snapshot not captured for this shorter session.
                </div>
              )}
            </div>

            <div className="space-y-2 max-h-44 overflow-y-auto pr-1">
              <p className="text-[11px] font-semibold uppercase tracking-wider text-zinc-400">
                Session Events ({selectedSession.events?.length ?? 0})
              </p>
              {!selectedSession.events || selectedSession.events.length === 0 ? (
                <p className="text-xs text-zinc-500">No sustained stress alerts occurred in this session.</p>
              ) : (
                selectedSession.events.map((ev) => (
                  <div key={ev.id} className="liquid-glass-subtle rounded-2xl p-2.5 text-xs">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-medium text-zinc-100">{ev.title}</span>
                      <span className="inline-flex items-center gap-1 text-[10px] text-zinc-400">
                        <Clock className="h-3 w-3" />
                        {new Date(ev.timestamp).toLocaleTimeString([], {
                          minute: '2-digit',
                          second: '2-digit',
                        })}
                      </span>
                    </div>
                    <p className="mt-0.5 text-[11px] text-zinc-400">{ev.detail}</p>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      )}

      {sessions.length === 0 ? (
        <div className="liquid-glass flex flex-col items-center justify-center rounded-3xl p-12 text-center">
          <Download className="mb-3 h-8 w-8 text-zinc-600" />
          <p className="text-sm font-semibold text-zinc-200">No Completed Sessions Yet</p>
          <p className="mt-1 max-w-md text-xs text-zinc-400">
            Run a webcam, demo scenario, or uploaded video session for at least 5 seconds, then click{' '}
            <strong className="text-zinc-200">Stop</strong> to record a summary here.
          </p>
        </div>
      ) : (
        <div className="liquid-glass overflow-hidden rounded-3xl">
          {/* Mobile Card List */}
          <div className="divide-y divide-white/[0.06] md:hidden">
            {sessions.map((s) => {
              const isSelected = selectedSession?.id === s.id;
              return (
                <button
                  key={s.id}
                  type="button"
                  onClick={() => setSelectedSession(isSelected ? null : s)}
                  className={`flex w-full flex-col gap-2 p-4 text-left text-xs transition ${
                    isSelected ? 'bg-white/[0.08]' : 'hover:bg-white/[0.03]'
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <p className="font-medium text-zinc-100">
                        {new Date(s.startedAt).toLocaleString()}
                      </p>
                      <p className="mt-0.5 text-[11px] capitalize text-zinc-400">
                        {s.sourceType} · {s.durationSec}s
                      </p>
                    </div>
                    <span
                      className={`shrink-0 rounded-full border px-2 py-0.5 font-mono text-[11px] font-semibold ${
                        s.peakStressScore >= 65
                          ? 'border-rose-300/30 bg-rose-300/12 text-rose-100'
                          : s.peakStressScore >= 35
                            ? 'border-amber-200/30 bg-amber-200/10 text-amber-100'
                            : 'border-emerald-300/25 bg-emerald-300/10 text-emerald-100'
                      }`}
                    >
                      Peak {s.peakStressScore}
                    </span>
                  </div>
                  <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-zinc-400">
                    <span>Avg {s.avgStressScore}/100 · High {s.highStressDurationSec}s</span>
                    <span className="inline-flex items-center gap-0.5 text-zinc-300">
                      Details <ChevronRight className="h-3.5 w-3.5" />
                    </span>
                  </div>
                  {s.topTriggers.length > 0 && (
                    <div className="flex flex-wrap gap-1">
                      {s.topTriggers.map((t) => (
                        <span
                          key={t.id}
                          className="rounded-full border border-white/[0.08] bg-white/[0.04] px-2 py-0.5 text-[10px] text-zinc-300"
                        >
                          {t.label} ({t.count})
                        </span>
                      ))}
                    </div>
                  )}
                </button>
              );
            })}
          </div>

          {/* Desktop Table */}
          <div className="hidden overflow-x-auto md:block">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-white/[0.08] bg-white/[0.02] text-zinc-400">
                <tr>
                  <th className="px-5 py-3.5 font-medium">Started</th>
                  <th className="px-4 py-3.5 font-medium">Source</th>
                  <th className="px-4 py-3.5 font-medium">Duration</th>
                  <th className="px-4 py-3.5 font-medium">Avg Stress</th>
                  <th className="px-4 py-3.5 font-medium">Peak Stress</th>
                  <th className="px-4 py-3.5 font-medium">High-Stress Time</th>
                  <th className="px-5 py-3.5 font-medium">Top Triggers</th>
                  <th className="px-4 py-3.5" />
                </tr>
              </thead>
              <tbody className="divide-y divide-white/[0.06] text-zinc-200">
                {sessions.map((s) => {
                  const isSelected = selectedSession?.id === s.id;
                  return (
                    <tr
                      key={s.id}
                      onClick={() => setSelectedSession(isSelected ? null : s)}
                      className={`cursor-pointer transition ${
                        isSelected ? 'bg-white/[0.08]' : 'hover:bg-white/[0.03]'
                      }`}
                    >
                      <td className="px-5 py-3.5 whitespace-nowrap">
                        {new Date(s.startedAt).toLocaleString()}
                      </td>
                      <td className="px-4 py-3.5 capitalize">{s.sourceType}</td>
                      <td className="px-4 py-3.5 font-mono">{s.durationSec}s</td>
                      <td className="px-4 py-3.5 font-mono">{s.avgStressScore}/100</td>
                      <td className="px-4 py-3.5 font-mono">
                        <span
                          className={
                            s.peakStressScore >= 65
                              ? 'font-semibold text-rose-200'
                              : s.peakStressScore >= 35
                                ? 'text-amber-100'
                                : 'text-emerald-200'
                          }
                        >
                          {s.peakStressScore}/100
                        </span>
                      </td>
                      <td className="px-4 py-3.5 font-mono">{s.highStressDurationSec}s</td>
                      <td className="px-5 py-3.5">
                        {s.topTriggers.length === 0 ? (
                          <span className="text-zinc-500">None confirmed</span>
                        ) : (
                          <div className="flex flex-wrap gap-1.5">
                            {s.topTriggers.map((t) => (
                              <span
                                key={t.id}
                                className="rounded-full border border-white/[0.08] bg-white/[0.04] px-2.5 py-0.5 text-[11px] text-zinc-300"
                              >
                                {t.label} ({t.count})
                              </span>
                            ))}
                          </div>
                        )}
                      </td>
                      <td className="px-4 py-3.5 text-right text-zinc-500">
                        <ChevronRight className="inline h-4 w-4" />
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}
