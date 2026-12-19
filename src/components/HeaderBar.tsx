import { Activity, History, SlidersHorizontal, Users } from 'lucide-react';

export type ActiveTab = 'monitor' | 'team' | 'history';

interface HeaderBarProps {
  activeTab: ActiveTab;
  onTabChange: (tab: ActiveTab) => void;
  modelStatus: 'idle' | 'loading' | 'ready' | 'error';
  onOpenTuning: () => void;
  onGoHome: () => void;
}

export function HeaderBar({
  activeTab,
  onTabChange,
  modelStatus,
  onOpenTuning,
  onGoHome,
}: HeaderBarProps) {
  return (
    <header className="sticky top-0 z-30 border-b border-white/[0.08] bg-zinc-950/60 pt-[env(safe-area-inset-top)] backdrop-blur-2xl">
      <div className="mx-auto flex h-14 max-w-7xl items-center justify-between gap-2 px-3 sm:h-16 sm:gap-4 sm:px-6">
        {/* Brand (Back to Showcase) */}
        <button
          type="button"
          onClick={onGoHome}
          className="flex shrink-0 items-center gap-2 rounded-2xl transition hover:opacity-85"
          title="Back to PulseGuard Showcase"
          aria-label="Back to PulseGuard Showcase"
        >
          <div className="flex h-8 w-8 items-center justify-center rounded-xl border border-white/15 bg-white/[0.08] shadow-inner sm:h-9 sm:w-9 sm:rounded-2xl">
            <Activity className="h-4 w-4 text-zinc-100" />
          </div>
          <span className="hidden text-[15px] font-semibold tracking-tight text-white sm:inline">
            PulseGuard
          </span>
        </button>

        {/* Liquid Glass Pill Navigation */}
        <nav className="liquid-pill flex min-w-0 items-center gap-0.5 rounded-full p-1 sm:gap-1">
          <button
            type="button"
            onClick={() => onTabChange('monitor')}
            className={`flex items-center gap-1 rounded-full px-2.5 py-1.5 text-xs font-medium whitespace-nowrap transition sm:gap-1.5 sm:px-4 sm:text-[13px] ${
              activeTab === 'monitor'
                ? 'bg-white/[0.14] text-white shadow-[inset_0_1px_0_rgba(255,255,255,0.22)]'
                : 'text-zinc-400 hover:text-zinc-200'
            }`}
          >
            <Activity className="h-3.5 w-3.5 shrink-0" />
            Monitor
          </button>
          <button
            type="button"
            onClick={() => onTabChange('team')}
            className={`flex items-center gap-1 rounded-full px-2.5 py-1.5 text-xs font-medium whitespace-nowrap transition sm:gap-1.5 sm:px-4 sm:text-[13px] ${
              activeTab === 'team'
                ? 'bg-white/[0.14] text-white shadow-[inset_0_1px_0_rgba(255,255,255,0.22)]'
                : 'text-zinc-400 hover:text-zinc-200'
            }`}
          >
            <Users className="h-3.5 w-3.5 shrink-0" />
            Team
          </button>
          <button
            type="button"
            onClick={() => onTabChange('history')}
            className={`flex items-center gap-1 rounded-full px-2.5 py-1.5 text-xs font-medium whitespace-nowrap transition sm:gap-1.5 sm:px-4 sm:text-[13px] ${
              activeTab === 'history'
                ? 'bg-white/[0.14] text-white shadow-[inset_0_1px_0_rgba(255,255,255,0.22)]'
                : 'text-zinc-400 hover:text-zinc-200'
            }`}
          >
            <History className="h-3.5 w-3.5 shrink-0" />
            History
          </button>
        </nav>

        {/* Settings Pill */}
        <button
          type="button"
          onClick={onOpenTuning}
          className="liquid-pill inline-flex shrink-0 items-center gap-1.5 rounded-full px-2.5 py-1.5 text-xs font-medium text-zinc-200 transition hover:bg-white/[0.1] hover:text-white sm:gap-2 sm:px-3.5"
          title="Settings, Background Mode & Alerts"
          aria-label="Open Settings"
        >
          <SlidersHorizontal className="h-3.5 w-3.5 text-zinc-400" />
          <span className="hidden sm:inline">Settings</span>
          <span
            className={`h-1.5 w-1.5 rounded-full ${
              modelStatus === 'ready'
                ? 'bg-emerald-300/90'
                : modelStatus === 'loading'
                  ? 'animate-pulse bg-amber-200/90'
                  : 'bg-rose-300/90'
            }`}
          />
        </button>
      </div>
    </header>
  );
}
