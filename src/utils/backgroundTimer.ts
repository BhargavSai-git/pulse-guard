/**
 * Creates a background-resilient periodic ticker backed by an inline Web Worker.
 * Unlike main-thread `setInterval` / `requestAnimationFrame`, dedicated Web Workers
 * are not paused as aggressively when a browser tab moves to the background.
 * Falls back to `window.setInterval` if Workers are unavailable.
 */
export function createBackgroundTicker(
  onTick: () => void,
  intervalMs = 300
): { stop: () => void } {
  if (typeof Worker !== 'undefined' && typeof Blob !== 'undefined' && typeof URL !== 'undefined') {
    try {
      const source = `
        let timer = null;
        self.onmessage = (e) => {
          if (e.data && e.data.type === 'start') {
            if (timer !== null) clearInterval(timer);
            timer = setInterval(() => self.postMessage('tick'), e.data.intervalMs);
          } else if (e.data && e.data.type === 'stop') {
            if (timer !== null) clearInterval(timer);
            timer = null;
          }
        };
      `;
      const blob = new Blob([source], { type: 'application/javascript' });
      const blobUrl = URL.createObjectURL(blob);
      const worker = new Worker(blobUrl);
      worker.onmessage = () => onTick();
      worker.postMessage({ type: 'start', intervalMs });

      return {
        stop: () => {
          try {
            worker.postMessage({ type: 'stop' });
            worker.terminate();
          } finally {
            URL.revokeObjectURL(blobUrl);
          }
        },
      };
    } catch {
      // Fall through to window interval
    }
  }

  const id = window.setInterval(onTick, intervalMs);
  return {
    stop: () => window.clearInterval(id),
  };
}
