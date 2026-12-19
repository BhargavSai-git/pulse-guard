import { useState } from 'react';
import {
  Area,
  AreaChart,
  CartesianGrid,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { Bell, Clock } from 'lucide-react';
import type { ObservationWindowSec, StressEvent, TimelinePoint } from '../types/stress';

interface TimelineAndEventsProps {
  timeline: TimelinePoint[];
  events: StressEvent[];
  windowSeconds: ObservationWindowSec;
}

export function TimelineAndEvents({
  timeline,
  events,
  windowSeconds,
}: TimelineAndEventsProps) {
  const [showBreakdown, setShowBreakdown] = useState(false);

  return (
    <div className="grid grid-cols-1 gap-4 sm:gap-5 lg:grid-cols-3">
      {/* Rolling Stress Timeline */}
      <div className="liquid-glass rounded-3xl p-4 sm:p-5 lg:col-span-2">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <h3 className="text-sm font-semibold text-white">Stress Over Time</h3>
            <span className="liquid-pill rounded-full px-2.5 py-0.5 text-[11px] text-zinc-400">
              {windowSeconds}s window
            </span>
          </div>

          <button
            type="button"
            onClick={() => setShowBreakdown((v) => !v)}
            className={`rounded-full border px-3 py-1 text-[11px] font-medium transition ${
              showBreakdown
                ? 'border-white/25 bg-white/[0.12] text-white'
                : 'border-white/[0.08] bg-white/[0.04] text-zinc-400 hover:text-zinc-200'
            }`}
          >
            {showBreakdown ? 'Hide Breakdown' : 'Compare Posture & Gestures'}
          </button>
        </div>

        <div className="h-44 w-full sm:h-52">
          {timeline.length < 2 ? (
            <div className="flex h-full items-center justify-center rounded-2xl border border-dashed border-white/[0.1] text-xs text-zinc-500">
              Start the camera or upload a video to view your stress curve...
            </div>
          ) : (
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={timeline} margin={{ top: 8, right: 8, left: -20, bottom: 0 }}>
                <defs>
                  <linearGradient id="stressGlassGrad" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#e4e4e7" stopOpacity={0.28} />
                    <stop offset="95%" stopColor="#e4e4e7" stopOpacity={0} />
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" stroke="rgba(255,255,255,0.06)" />
                <XAxis
                  dataKey="timeLabel"
                  tick={{ fill: '#71717a', fontSize: 10 }}
                  minTickGap={24}
                />
                <YAxis domain={[0, 100]} tick={{ fill: '#71717a', fontSize: 10 }} />
                <Tooltip
                  contentStyle={{
                    backgroundColor: 'rgba(18, 19, 24, 0.9)',
                    borderColor: 'rgba(255, 255, 255, 0.12)',
                    borderRadius: '1rem',
                    fontSize: '12px',
                    color: '#fafafa',
                    backdropFilter: 'blur(16px)',
                  }}
                />
                <ReferenceLine
                  y={65}
                  stroke="rgba(253, 164, 175, 0.45)"
                  strokeDasharray="4 4"
                  label={{
                    value: 'High (65)',
                    fill: 'rgba(253, 164, 175, 0.8)',
                    fontSize: 10,
                    position: 'insideTopRight',
                  }}
                />
                <Area
                  type="monotone"
                  dataKey="stressScore"
                  name="Stress Score"
                  stroke="#e4e4e7"
                  strokeWidth={2}
                  fill="url(#stressGlassGrad)"
                  isAnimationActive={false}
                />
                {showBreakdown && (
                  <>
                    <Area
                      type="monotone"
                      dataKey="gestureScore"
                      name="Gestures"
                      stroke="#fda4af"
                      strokeWidth={1.3}
                      fill="none"
                      isAnimationActive={false}
                    />
                    <Area
                      type="monotone"
                      dataKey="postureScore"
                      name="Posture"
                      stroke="#bae6fd"
                      strokeWidth={1.3}
                      fill="none"
                      isAnimationActive={false}
                    />
                  </>
                )}
              </AreaChart>
            </ResponsiveContainer>
          )}
        </div>
      </div>

      {/* Recent Activity Feed */}
      <div className="liquid-glass flex flex-col rounded-3xl p-4 sm:p-5">
        <div className="mb-3 flex items-center justify-between">
          <h3 className="flex items-center gap-1.5 text-sm font-semibold text-white">
            <Bell className="h-4 w-4 text-zinc-300" />
            Recent Activity
          </h3>
          {events.length > 0 && (
            <span className="liquid-pill rounded-full px-2 py-0.5 text-[11px] text-zinc-400">
              {events.length}
            </span>
          )}
        </div>

        <div className="flex-1 space-y-2 overflow-y-auto pr-1 max-h-52">
          {events.length === 0 ? (
            <div className="flex h-full min-h-40 items-center justify-center rounded-2xl border border-dashed border-white/[0.1] p-4 text-center text-xs text-zinc-500">
              Sustained gestures and stress alerts will appear here.
            </div>
          ) : (
            events.slice(0, 20).map((ev) => (
              <div
                key={ev.id}
                className={`rounded-2xl border p-3 text-xs ${
                  ev.severity === 'critical'
                    ? 'border-rose-300/25 bg-rose-300/[0.08]'
                    : ev.severity === 'warning'
                      ? 'border-amber-200/25 bg-amber-200/[0.06]'
                      : 'border-white/[0.07] bg-white/[0.03]'
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="font-medium text-zinc-100">{ev.title}</span>
                  <span className="inline-flex shrink-0 items-center gap-1 text-[10px] text-zinc-400">
                    <Clock className="h-3 w-3" />
                    {new Date(ev.timestamp).toLocaleTimeString([], {
                      hour: '2-digit',
                      minute: '2-digit',
                      second: '2-digit',
                    })}
                  </span>
                </div>
                <p className="mt-1 text-[11px] leading-relaxed text-zinc-400">{ev.detail}</p>
              </div>
            ))
          )}
        </div>
      </div>
    </div>
  );
}
