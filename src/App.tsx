import { lazy, Suspense, useCallback, useEffect, useState } from 'react';
import { ShieldCheck } from 'lucide-react';
import { HeaderBar, type ActiveTab } from './components/HeaderBar';
import { ShowcasePage } from './components/ShowcasePage';
import { StressMeterPanel } from './components/StressMeterPanel';
import { TimelineAndEvents } from './components/TimelineAndEvents';
import { VideoStage, type VideoViewMode } from './components/VideoStage';
import { useStressMonitor } from './hooks/useStressMonitor';

const TeamOverviewTab = lazy(() =>
  import('./components/TeamOverviewTab').then((m) => ({ default: m.TeamOverviewTab }))
);
const SessionHistoryTab = lazy(() =>
  import('./components/SessionHistoryTab').then((m) => ({ default: m.SessionHistoryTab }))
);
const ExplainabilityDrawer = lazy(() =>
  import('./components/ExplainabilityDrawer').then((m) => ({ default: m.ExplainabilityDrawer }))
);
const GuidedBreakModal = lazy(() =>
  import('./components/GuidedBreakModal').then((m) => ({ default: m.GuidedBreakModal }))
);

function isMonitorHash(): boolean {
  if (typeof window === 'undefined') return false;
  return window.location.hash.startsWith('#/monitor');
}

export function App() {
  const [route, setRoute] = useState<'showcase' | 'monitor'>(() =>
    isMonitorHash() ? 'monitor' : 'showcase'
  );

  useEffect(() => {
    const onHashChange = () => {
      setRoute(isMonitorHash() ? 'monitor' : 'showcase');
    };
    window.addEventListener('hashchange', onHashChange);
    return () => window.removeEventListener('hashchange', onHashChange);
  }, []);

  const launchMonitor = useCallback(() => {
    window.location.hash = '#/monitor';
    setRoute('monitor');
    window.scrollTo({ top: 0, behavior: 'auto' });
  }, []);

  const goToShowcase = useCallback(() => {
    window.location.hash = '#/';
    setRoute('showcase');
    window.scrollTo({ top: 0, behavior: 'auto' });
  }, []);

  if (route === 'showcase') {
    return <ShowcasePage onLaunchMonitor={launchMonitor} />;
  }

  return <MonitorApp onGoHome={goToShowcase} />;
}

function MonitorApp({ onGoHome }: { onGoHome: () => void }) {
  const [activeTab, setActiveTab] = useState<ActiveTab>('monitor');
  const [tuningOpen, setTuningOpen] = useState(false);
  const [breakModalOpen, setBreakModalOpen] = useState(false);

  const monitor = useStressMonitor({
    onOpenBreakModal: () => setBreakModalOpen(true),
  });

  const viewMode: VideoViewMode = !monitor.showLandmarks
    ? 'video-only'
    : monitor.traceOnly
      ? 'trace-only'
      : 'camera-trace';

  const handleViewModeChange = (mode: VideoViewMode) => {
    if (mode === 'camera-trace') {
      monitor.setShowLandmarks(true);
      monitor.setTraceOnly(false);
    } else if (mode === 'trace-only') {
      monitor.setShowLandmarks(true);
      monitor.setTraceOnly(true);
    } else {
      monitor.setShowLandmarks(false);
      monitor.setTraceOnly(false);
    }
  };

  const handleGoHome = () => {
    if (monitor.sourceType !== 'none') {
      monitor.stopMonitor();
    }
    onGoHome();
  };

  return (
    <div className="flex min-h-screen flex-col text-zinc-100">
      <HeaderBar
        activeTab={activeTab}
        onTabChange={setActiveTab}
        modelStatus={monitor.modelStatus}
        onOpenTuning={() => setTuningOpen(true)}
        onGoHome={handleGoHome}
      />

      <main className="mx-auto w-full max-w-7xl flex-1 px-3 py-4 sm:px-6 sm:py-6">
        <div className={activeTab === 'monitor' ? 'space-y-4 sm:space-y-5' : 'hidden'}>
          <div className="grid grid-cols-1 gap-4 sm:gap-5 lg:grid-cols-12">
            <div className="lg:col-span-7 xl:col-span-8">
              <VideoStage
                videoRef={monitor.videoRef}
                canvasRef={monitor.canvasRef}
                sourceType={monitor.sourceType}
                isPaused={monitor.isPaused}
                isAway={monitor.isAway}
                modelStatus={monitor.modelStatus}
                modelMessage={monitor.modelMessage}
                errorMessage={monitor.errorMessage}
                viewMode={viewMode}
                onChangeViewMode={handleViewModeChange}
                isCalibrating={monitor.isCalibrating}
                calibrationSecondsLeft={monitor.calibrationSecondsLeft}
                showCalibrationPrompt={monitor.showCalibrationPrompt}
                onDismissCalibrationPrompt={monitor.dismissCalibrationPrompt}
                baseline={monitor.baseline}
                diagnostics={monitor.diagnostics}
                assessment={monitor.assessment}
                onStartWebcam={monitor.startWebcam}
                onUploadVideo={monitor.loadVideoFile}
                onGoToDemo={handleGoHome}
                onTogglePause={monitor.togglePause}
                onStop={monitor.stopMonitor}
                onStartCalibration={monitor.startCalibration}
                backgroundEnabled={monitor.backgroundEnabled}
                isRunningInBackground={monitor.isRunningInBackground}
                onToggleBackground={() => monitor.setBackgroundEnabled(!monitor.backgroundEnabled)}
                pipSupported={monitor.pipSupported}
                isPipActive={monitor.isPipActive}
                onTogglePip={() => void monitor.togglePictureInPicture()}
              />
            </div>

            <div className="lg:col-span-5 xl:col-span-4">
              <StressMeterPanel
                assessment={monitor.assessment}
                windowSeconds={monitor.windowSeconds}
                isAway={monitor.isAway}
                onDismissAlert={monitor.dismissAlert}
                onStartGuidedBreak={() => setBreakModalOpen(true)}
                notificationsEnabled={monitor.notificationsEnabled}
                notificationPermission={monitor.notificationPermission}
                onToggleNotifications={() => void monitor.toggleNotifications()}
              />
            </div>
          </div>

          <TimelineAndEvents
            timeline={monitor.timeline}
            events={monitor.events}
            windowSeconds={monitor.windowSeconds}
          />
        </div>

        <Suspense
          fallback={
            <div className="liquid-glass rounded-3xl p-8 text-center text-xs text-zinc-400">
              Loading view...
            </div>
          }
        >
          {activeTab === 'team' && (
            <TeamOverviewTab
              liveAssessment={monitor.assessment}
              liveActive={monitor.sourceType !== 'none'}
              liveHistory={monitor.timeline.map((t) => t.stressScore)}
            />
          )}

          {activeTab === 'history' && (
            <SessionHistoryTab
              sessions={monitor.sessions}
              events={monitor.events}
              onClearHistory={monitor.clearHistory}
            />
          )}
        </Suspense>
      </main>

      <footer className="border-t border-white/[0.06] px-4 py-3.5 pb-[max(0.875rem,env(safe-area-inset-bottom))] text-center text-[11px] text-zinc-500">
        <span className="inline-flex flex-wrap items-center justify-center gap-1.5">
          <ShieldCheck className="h-3.5 w-3.5 shrink-0 text-emerald-300/70" />
          Processed locally on your device — zero video frames are recorded or uploaded.
        </span>
      </footer>

      <Suspense fallback={null}>
        {tuningOpen && (
          <ExplainabilityDrawer
            open={tuningOpen}
            onClose={() => setTuningOpen(false)}
            diagnostics={monitor.diagnostics}
            baseline={monitor.baseline}
            windowSeconds={monitor.windowSeconds}
            onWindowChange={monitor.setWindowSeconds}
            sensitivity={monitor.sensitivity}
            onChangeSensitivity={monitor.setSensitivity}
            soundChimeEnabled={monitor.soundChimeEnabled}
            onToggleSoundChime={() => monitor.setSoundChimeEnabled((v) => !v)}
            hapticsSupported={monitor.hapticsSupported}
            hapticsEnabled={monitor.hapticsEnabled}
            onToggleHaptics={() => monitor.setHapticsEnabled(!monitor.hapticsEnabled)}
            backgroundEnabled={monitor.backgroundEnabled}
            onToggleBackground={() => monitor.setBackgroundEnabled(!monitor.backgroundEnabled)}
            notificationsEnabled={monitor.notificationsEnabled}
            notificationPermission={monitor.notificationPermission}
            onToggleNotifications={() => void monitor.toggleNotifications()}
            onTestNotification={monitor.sendTestNotification}
          />
        )}

        {breakModalOpen && (
          <GuidedBreakModal
            open={breakModalOpen}
            onClose={() => setBreakModalOpen(false)}
            activeSignalIds={monitor.assessment?.activeConfirmedIds ?? []}
          />
        )}
      </Suspense>
    </div>
  );
}

export default App;
