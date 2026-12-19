import { useEffect, useState } from 'react';
import { AlertCircle, Monitor, Users } from 'lucide-react';
import { createInitialTeamMembers, stepSimulatedTeam } from '../services/teamSimulator';
import type { TeamMemberStatus, TemporalAssessment } from '../types/stress';
import { SIGNAL_DEFINITIONS } from '../vision/signalExtractor';

interface TeamOverviewTabProps {
  liveAssessment: TemporalAssessment | null;
  liveActive: boolean;
  liveHistory: number[];
}

export function TeamOverviewTab({
  liveAssessment,
  liveActive,
  liveHistory,
}: TeamOverviewTabProps) {
  const [simMembers, setSimMembers] = useState<TeamMemberStatus[]>(() =>
    createInitialTeamMembers()
  );

  useEffect(() => {
    const id = setInterval(() => {
      setSimMembers((prev) => stepSimulatedTeam(prev));
    }, 3000);
    return () => clearInterval(id);
  }, []);

  const liveMember: TeamMemberStatus = {
    id: 'live-user',
    name: 'You (Live Camera)',
    role: 'Active Workstation',
    isLive: true,
    stressScore: liveAssessment?.stressScore ?? 0,
    level: liveAssessment?.level ?? 'low',
    emotion: liveAssessment?.emotion ?? 'Calm / Focused',
    activeSignals: (liveAssessment?.activeConfirmedIds ?? []).map(
      (id) => SIGNAL_DEFINITIONS[id].shortLabel
    ),
    history: liveHistory.length > 0 ? liveHistory.slice(-16) : [8, 10, 10],
    lastUpdated: liveAssessment?.timestamp ?? Date.now(),
  };

  const allMembers = [liveMember, ...simMembers];
  const avgTeamStress = Math.round(
    allMembers.reduce((sum, m) => sum + m.stressScore, 0) / allMembers.length
  );
  const highStressCount = allMembers.filter((m) => m.level === 'high').length;

  return (
    <div className="space-y-5">
      {/* Clean 2-Card Glass Summary */}
      <div className="grid grid-cols-2 gap-3 sm:gap-4">
        <div className="liquid-glass rounded-3xl p-4 sm:p-5">
          <div className="flex items-center justify-between text-xs text-zinc-400">
            <span>Team Average Stress</span>
            <Users className="h-4 w-4 text-zinc-300" />
          </div>
          <p className="mt-2 text-2xl font-semibold tracking-tight text-white">
            {avgTeamStress} / 100
          </p>
          <p className="mt-1 text-xs text-zinc-400">1 live feed + 4 simulated IT teammates</p>
        </div>

        <div className="liquid-glass rounded-3xl p-4 sm:p-5">
          <div className="flex items-center justify-between text-xs text-zinc-400">
            <span>High-Stress Alerts</span>
            <AlertCircle className="h-4 w-4 text-rose-200" />
          </div>
          <p className="mt-2 text-2xl font-semibold tracking-tight text-rose-100">
            {highStressCount}
          </p>
          <p className="mt-1 text-xs text-zinc-400">Team members currently ≥ 65 stress score</p>
        </div>
      </div>

      {/* Team Grid */}
      <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
        {allMembers.map((member) => {
          const badgeStyle =
            member.level === 'high'
              ? 'border-rose-300/30 bg-rose-300/12 text-rose-100'
              : member.level === 'moderate'
                ? 'border-amber-200/30 bg-amber-200/10 text-amber-100'
                : 'border-emerald-300/25 bg-emerald-300/10 text-emerald-100';

          const barColor =
            member.level === 'high'
              ? 'bg-rose-300/80'
              : member.level === 'moderate'
                ? 'bg-amber-200/80'
                : 'bg-emerald-300/75';

          return (
            <div
              key={member.id}
              className={`liquid-glass flex flex-col justify-between rounded-3xl p-5 ${
                member.isLive ? 'ring-1 ring-white/20' : ''
              }`}
            >
              <div>
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <div className="flex items-center gap-2">
                      <h3 className="text-sm font-semibold text-white">{member.name}</h3>
                      {member.isLive ? (
                        <span className="inline-flex items-center gap-1 rounded-full border border-white/20 bg-white/10 px-2 py-0.5 text-[10px] font-medium text-white">
                          <Monitor className="h-3 w-3" />
                          {liveActive ? 'LIVE' : 'IDLE'}
                        </span>
                      ) : (
                        <span className="rounded-full border border-white/[0.08] bg-white/[0.04] px-2 py-0.5 text-[10px] text-zinc-400">
                          Demo
                        </span>
                      )}
                    </div>
                    <p className="text-xs text-zinc-400">{member.role}</p>
                  </div>

                  <span
                    className={`rounded-full border px-2.5 py-0.5 text-xs font-semibold ${badgeStyle}`}
                  >
                    {member.stressScore}
                  </span>
                </div>

                <div className="mt-3 flex items-center justify-between text-xs">
                  <span className="text-zinc-400">Mood</span>
                  <span className="font-medium text-zinc-200">{member.emotion}</span>
                </div>

                <div className="liquid-glass-subtle mt-3 flex h-10 items-end gap-1 rounded-2xl p-1.5">
                  {member.history.map((val, idx) => (
                    <div
                      key={idx}
                      className={`flex-1 rounded-sm transition-all ${barColor}`}
                      style={{ height: `${Math.max(12, val)}%`, opacity: 0.4 + idx * 0.035 }}
                    />
                  ))}
                </div>
              </div>

              <div className="mt-3 flex flex-wrap gap-1.5 border-t border-white/[0.08] pt-3">
                {member.activeSignals.length === 0 ? (
                  <span className="text-[11px] text-zinc-500">No stress triggers active</span>
                ) : (
                  member.activeSignals.map((sig) => (
                    <span
                      key={sig}
                      className="rounded-full border border-rose-300/25 bg-rose-300/10 px-2.5 py-0.5 text-[11px] font-medium text-rose-100"
                    >
                      {sig}
                    </span>
                  ))
                )}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
