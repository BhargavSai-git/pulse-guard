import { lazy, Suspense } from 'react';
import {
  Activity,
  ArrowRight,
  Bell,
  Clock,
  Cpu,
  Eye,
  EyeOff,
  Hand,
  HeartHandshake,
  Lock,
  ScanFace,
  ShieldCheck,
  Smartphone,
  Sparkles,
  UserCheck,
  Waves,
} from 'lucide-react';
import { getPublicAssetUrl } from '../utils/assetUrl';
import { ALL_REMEDIES } from '../utils/notifications';
import { SIGNAL_DEFINITIONS } from '../vision/signalExtractor';
import type { SignalId } from '../types/stress';

const ShowcaseDemoPlayer = lazy(() =>
  import('./ShowcaseDemoPlayer').then((m) => ({ default: m.ShowcaseDemoPlayer }))
);

interface ShowcasePageProps {
  onLaunchMonitor: () => void;
}

const MODALITY_CARDS: {
  title: string;
  accent: string;
  icon: typeof ScanFace;
  signals: SignalId[];
}[] = [
  {
    title: 'Posture & Spine',
    accent: 'text-sky-200 border-sky-300/20 bg-sky-300/10',
    icon: UserCheck,
    signals: ['DESK_SLUMP', 'FORWARD_HUNCH', 'SHOULDER_TENSION'],
  },
  {
    title: 'Stress Gestures',
    accent: 'text-rose-200 border-rose-300/20 bg-rose-300/10',
    icon: Hand,
    signals: ['HAND_ON_FOREHEAD', 'HEAD_IN_HANDS', 'NECK_RUB'],
  },
  {
    title: 'Face & Eye Fatigue',
    accent: 'text-amber-100 border-amber-200/20 bg-amber-200/10',
    icon: ScanFace,
    signals: ['BROW_FURROW', 'TENSE_EXPRESSION', 'EYE_FATIGUE'],
  },
  {
    title: 'Restless Movement',
    accent: 'text-zinc-200 border-white/15 bg-white/10',
    icon: Waves,
    signals: ['HIGH_FIDGETING'],
  },
];

const PIPELINE_STEPS = [
  {
    num: '01',
    icon: Eye,
    title: 'Local Capture',
    desc: 'Reads your webcam or uploaded clip strictly in browser memory — zero recordings or uploads.',
  },
  {
    num: '02',
    icon: Cpu,
    title: 'MediaPipe Vision',
    desc: 'Tracks 33 pose joints, 478 face mesh vertices, 52 ARKit blendshapes, and both hands in real time.',
  },
  {
    num: '03',
    icon: Clock,
    title: 'Temporal Engine',
    desc: 'Filters out brief movements with a 1.8s hold check, sliding windows, and smart chin-rest filtering.',
  },
  {
    num: '04',
    icon: Bell,
    title: 'Alerts & Relief',
    desc: 'Triggers browser alerts, optional chime, and a 60-second guided breathing & posture reset.',
  },
];

export function ShowcasePage({ onLaunchMonitor }: ShowcasePageProps) {
  return (
    <div className="flex min-h-screen flex-col text-zinc-100">
      {/* Floating Apple-style Frosted Header */}
      <header className="sticky top-0 z-30 border-b border-white/[0.08] bg-zinc-950/60 pt-[env(safe-area-inset-top)] backdrop-blur-2xl">
        <div className="mx-auto flex h-14 max-w-6xl items-center justify-between gap-3 px-4 sm:h-16 sm:px-6">
          <a href="#top" className="flex shrink-0 items-center gap-2.5">
            <div className="flex h-8 w-8 items-center justify-center rounded-xl border border-white/15 bg-white/[0.08] shadow-inner sm:h-9 sm:w-9 sm:rounded-2xl">
              <Activity className="h-4 w-4 text-white" />
            </div>
            <span className="text-[15px] font-semibold tracking-tight text-white">
              PulseGuard
            </span>
          </a>

          <nav className="hidden items-center gap-6 text-[13px] font-medium text-zinc-400 md:flex">
            <a href="#demo" className="transition hover:text-white">3D Demo</a>
            <a href="#signals" className="transition hover:text-white">Signals</a>
            <a href="#how-it-works" className="transition hover:text-white">How It Works</a>
            <a href="#remedies" className="transition hover:text-white">Remedies</a>
          </nav>

          <button
            type="button"
            onClick={onLaunchMonitor}
            className="inline-flex shrink-0 items-center gap-1.5 rounded-full bg-white/95 px-3.5 py-1.5 text-xs font-semibold text-zinc-950 shadow-lg transition hover:bg-white sm:px-4 sm:py-2 sm:text-[13px]"
          >
            Launch App
            <ArrowRight className="h-3.5 w-3.5" />
          </button>
        </div>
      </header>

      <main id="top" className="flex-1">
        {/* Hero Section with Human Wireframe Mesh */}
        <section className="mx-auto max-w-6xl px-4 pb-12 pt-10 sm:px-6 sm:pb-16 sm:pt-16">
          <div className="grid grid-cols-1 items-center gap-10 lg:grid-cols-12 lg:gap-8">
            <div className="text-center lg:col-span-7 lg:text-left">
              <div className="liquid-pill inline-flex items-center gap-2 rounded-full px-3.5 py-1 text-[11px] font-medium text-zinc-300">
                <ShieldCheck className="h-3.5 w-3.5 text-emerald-300" />
                100% On-Device AI · Zero Video Uploads
              </div>

              <h1 className="mx-auto mt-5 max-w-2xl text-4xl font-semibold leading-[1.08] tracking-tight text-white sm:text-5xl lg:mx-0 lg:text-6xl">
                Spot workplace stress before burnout hits.
              </h1>

              <p className="mx-auto mt-5 max-w-xl text-sm leading-relaxed text-zinc-400 sm:text-base lg:mx-0 lg:text-lg">
                PulseGuard reads posture, stress gestures, facial tension, and restless movement
                right in your browser — alerting you gently with guided remedies to reset fast.
              </p>

              <div className="mt-8 flex flex-col items-stretch justify-center gap-3 sm:flex-row sm:items-center lg:justify-start">
                <button
                  type="button"
                  onClick={onLaunchMonitor}
                  className="inline-flex items-center justify-center gap-2 rounded-full bg-white/95 px-6 py-3 text-sm font-semibold text-zinc-950 shadow-[0_0_40px_rgba(255,255,255,0.16)] transition hover:bg-white"
                >
                  Launch Live Monitor
                  <ArrowRight className="h-4 w-4" />
                </button>

                <a
                  href="#demo"
                  className="liquid-pill inline-flex items-center justify-center gap-2 rounded-full px-6 py-3 text-sm font-medium text-zinc-100 transition hover:bg-white/[0.1]"
                >
                  <Sparkles className="h-4 w-4 text-sky-200" />
                  Watch 3D Demo
                </a>
              </div>

              {/* Minimal Metrics Strip */}
              <div className="mx-auto mt-10 grid max-w-lg grid-cols-3 gap-2.5 sm:gap-3.5 lg:mx-0">
                <div className="liquid-glass-subtle rounded-2xl px-3 py-3 sm:rounded-3xl sm:py-3.5">
                  <p className="text-xl font-semibold tracking-tight text-white sm:text-2xl">10</p>
                  <p className="mt-0.5 text-[10px] text-zinc-400 sm:text-xs">Stress Signals</p>
                </div>
                <div className="liquid-glass-subtle rounded-2xl px-3 py-3 sm:rounded-3xl sm:py-3.5">
                  <p className="text-xl font-semibold tracking-tight text-white sm:text-2xl">52</p>
                  <p className="mt-0.5 text-[10px] text-zinc-400 sm:text-xs">Face Blendshapes</p>
                </div>
                <div className="liquid-glass-subtle rounded-2xl px-3 py-3 sm:rounded-3xl sm:py-3.5">
                  <p className="text-xl font-semibold tracking-tight text-emerald-200 sm:text-2xl">0</p>
                  <p className="mt-0.5 text-[10px] text-zinc-400 sm:text-xs">Frames Uploaded</p>
                </div>
              </div>
            </div>

            {/* Biometric Human Face Mesh Visual */}
            <div className="mx-auto w-full max-w-xs sm:max-w-sm lg:col-span-5 lg:max-w-md">
              <div className="relative overflow-hidden rounded-[2rem] border border-white/[0.08] bg-[#07080b] shadow-[0_0_80px_rgba(96,165,250,0.12)]">
                <img
                  src={getPublicAssetUrl('hero-face-mesh.jpg')}
                  alt="Biometric 3D wireframe face mesh tracking visual"
                  className="block aspect-square w-full object-cover"
                />
                <div className="pointer-events-none absolute inset-0 rounded-[2rem] shadow-[inset_0_0_48px_20px_#07080b]" />
              </div>
            </div>
          </div>
        </section>

        {/* Embedded Interactive 3D Demo Showcase */}
        <section id="demo" className="mx-auto max-w-5xl scroll-mt-20 px-4 py-8 sm:px-6 sm:py-12">
          <div className="mb-6 text-center">
            <p className="text-xs font-semibold uppercase tracking-widest text-sky-200/80">
              Interactive Walkthrough
            </p>
            <h2 className="mt-2 text-2xl font-semibold tracking-tight text-white sm:text-4xl">
              See every stress behavior in 3D.
            </h2>
            <p className="mx-auto mt-2 max-w-xl text-xs text-zinc-400 sm:text-sm">
              Watch the 60-second office simulation or tap any phase below to inspect anchored
              finger-drumming, neck rubs, temple massages, yawns, and desk slumps live.
            </p>
          </div>

          <Suspense
            fallback={
              <div className="liquid-glass flex aspect-[4/3] items-center justify-center rounded-[2rem] text-xs text-zinc-400 sm:aspect-video">
                Loading Interactive 3D Demo...
              </div>
            }
          >
            <ShowcaseDemoPlayer />
          </Suspense>
        </section>

        {/* Bento Grid: All 10 Detected Signals */}
        <section id="signals" className="mx-auto max-w-6xl scroll-mt-20 px-4 py-12 sm:px-6 sm:py-16">
          <div className="mb-8 text-center">
            <p className="text-xs font-semibold uppercase tracking-widest text-zinc-400">
              Multi-Modal Detection
            </p>
            <h2 className="mt-2 text-2xl font-semibold tracking-tight text-white sm:text-4xl">
              10 signals. Zero guesswork.
            </h2>
            <p className="mx-auto mt-2 max-w-xl text-xs text-zinc-400 sm:text-sm">
              Brief stretches and casual chin-rests are filtered out automatically so only sustained
              strain patterns trigger alerts.
            </p>
          </div>

          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            {MODALITY_CARDS.map((card) => {
              const Icon = card.icon;
              return (
                <div key={card.title} className="liquid-glass rounded-3xl p-5 sm:p-6">
                  <div className="flex items-center gap-3">
                    <div
                      className={`flex h-9 w-9 items-center justify-center rounded-2xl border ${card.accent}`}
                    >
                      <Icon className="h-4 w-4" />
                    </div>
                    <h3 className="text-base font-semibold text-white">{card.title}</h3>
                  </div>

                  <div className="mt-4 space-y-2.5">
                    {card.signals.map((id) => {
                      const def = SIGNAL_DEFINITIONS[id];
                      const impact =
                        def.weight >= 0.85
                          ? {
                              label: 'High Impact',
                              cls: 'border-rose-300/25 bg-rose-300/10 text-rose-100',
                            }
                          : def.weight >= 0.7
                            ? {
                                label: 'Core Signal',
                                cls: 'border-amber-200/25 bg-amber-200/10 text-amber-100',
                              }
                            : {
                                label: 'Supporting',
                                cls: 'border-white/10 bg-white/[0.06] text-zinc-300',
                              };
                      return (
                        <div
                          key={id}
                          className="liquid-glass-subtle rounded-2xl px-3.5 py-2.5"
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span className="text-xs font-semibold text-zinc-100">
                              {def.label}
                            </span>
                            <span
                              className={`shrink-0 rounded-full border px-2 py-0.5 text-[10px] font-medium ${impact.cls}`}
                            >
                              {impact.label}
                            </span>
                          </div>
                          <p className="mt-0.5 text-[11px] leading-relaxed text-zinc-400">
                            {def.description}
                          </p>
                        </div>
                      );
                    })}
                  </div>
                </div>
              );
            })}
          </div>
        </section>

        {/* How It Works Pipeline */}
        <section
          id="how-it-works"
          className="mx-auto max-w-6xl scroll-mt-20 px-4 py-12 sm:px-6 sm:py-16"
        >
          <div className="mb-8 text-center">
            <p className="text-xs font-semibold uppercase tracking-widest text-zinc-400">
              How It Works
            </p>
            <h2 className="mt-2 text-2xl font-semibold tracking-tight text-white sm:text-4xl">
              From posture cue to calm reset.
            </h2>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {PIPELINE_STEPS.map((step) => {
              const Icon = step.icon;
              return (
                <div key={step.num} className="liquid-glass rounded-3xl p-5">
                  <div className="flex items-center justify-between">
                    <div className="flex h-9 w-9 items-center justify-center rounded-2xl border border-white/15 bg-white/[0.06] text-zinc-100">
                      <Icon className="h-4 w-4" />
                    </div>
                    <span className="font-mono text-xs text-zinc-500">{step.num}</span>
                  </div>
                  <h3 className="mt-4 text-sm font-semibold text-white">{step.title}</h3>
                  <p className="mt-1.5 text-xs leading-relaxed text-zinc-400">{step.desc}</p>
                </div>
              );
            })}
          </div>
        </section>

        {/* Remedies & Platform Features */}
        <section id="remedies" className="mx-auto max-w-6xl scroll-mt-20 px-4 py-12 sm:px-6 sm:py-16">
          <div className="mb-8 text-center">
            <p className="text-xs font-semibold uppercase tracking-widest text-emerald-200/80">
              Built To Help
            </p>
            <h2 className="mt-2 text-2xl font-semibold tracking-tight text-white sm:text-4xl">
              Actionable remedies, anywhere.
            </h2>
          </div>

          <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
            {/* Remedies Card */}
            <div className="liquid-glass rounded-3xl p-5 sm:p-6 lg:col-span-2">
              <div className="flex items-center gap-2.5">
                <HeartHandshake className="h-5 w-5 text-emerald-200" />
                <h3 className="text-base font-semibold text-white">
                  Tailored Micro-Break Remedies
                </h3>
              </div>
              <p className="mt-1.5 text-xs text-zinc-400">
                Every high-stress alert pairs the detected sign with a guided 30–60s reset.
              </p>

              <div className="mt-4 grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                {ALL_REMEDIES.slice(0, 4).map((r) => (
                  <div key={r.id} className="liquid-glass-subtle rounded-2xl p-3.5">
                    <div className="flex items-center justify-between gap-2">
                      <p className="text-xs font-semibold text-zinc-100">{r.title}</p>
                      <span className="shrink-0 rounded-full bg-white/[0.07] px-2 py-0.5 font-mono text-[10px] text-zinc-300">
                        {r.duration}
                      </span>
                    </div>
                    <p className="mt-1 text-[11px] leading-relaxed text-zinc-400">{r.summary}</p>
                  </div>
                ))}
              </div>
            </div>

            {/* Background & Mobile Card */}
            <div className="flex flex-col gap-4">
              <div className="liquid-glass flex-1 rounded-3xl p-5">
                <div className="flex items-center gap-2.5">
                  <EyeOff className="h-4 w-4 text-sky-200" />
                  <h3 className="text-sm font-semibold text-white">Background Mode &amp; Alerts</h3>
                </div>
                <p className="mt-1.5 text-xs leading-relaxed text-zinc-400">
                  Keep tracking when switching tabs with a lightweight Web Worker ticker, optional
                  Picture-in-Picture window, gentle chime, and desktop notifications.
                </p>
              </div>

              <div className="liquid-glass flex-1 rounded-3xl p-5">
                <div className="flex items-center gap-2.5">
                  <Smartphone className="h-4 w-4 text-zinc-200" />
                  <h3 className="text-sm font-semibold text-white">Mobile Ready &amp; Reports</h3>
                </div>
                <p className="mt-1.5 text-xs leading-relaxed text-zinc-400">
                  Responsive across phones and desktops with local session history, team overview,
                  and one-click CSV/JSON exports.
                </p>
              </div>
            </div>
          </div>
        </section>

        {/* Final Privacy + Launch CTA */}
        <section className="mx-auto max-w-4xl px-4 pb-16 pt-6 sm:px-6 sm:pb-24">
          <div className="liquid-glass rounded-[2rem] p-7 text-center sm:p-12">
            <div className="mx-auto mb-4 flex h-12 w-12 items-center justify-center rounded-2xl border border-emerald-300/25 bg-emerald-300/10 text-emerald-200">
              <Lock className="h-5 w-5" />
            </div>
            <h2 className="text-2xl font-semibold tracking-tight text-white sm:text-4xl">
              Your camera stays yours.
            </h2>
            <p className="mx-auto mt-3 max-w-lg text-xs leading-relaxed text-zinc-400 sm:text-sm">
              Every frame is processed locally inside your browser using cached MediaPipe WebAssembly
              models. No cloud backend, no accounts, and zero video uploaded anywhere.
            </p>

            <button
              type="button"
              onClick={onLaunchMonitor}
              className="mt-7 inline-flex items-center justify-center gap-2 rounded-full bg-white/95 px-7 py-3 text-sm font-semibold text-zinc-950 shadow-xl transition hover:bg-white"
            >
              Launch Live Monitor
              <ArrowRight className="h-4 w-4" />
            </button>
          </div>
        </section>
      </main>

      <footer className="border-t border-white/[0.06] px-4 py-4 pb-[max(1rem,env(safe-area-inset-bottom))] text-center text-[11px] text-zinc-500">
        PulseGuard — Privacy-First Workplace Stress &amp; Posture Monitor · Built with React,
        TypeScript, Three.js &amp; MediaPipe
      </footer>
    </div>
  );
}
