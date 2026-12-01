export type ScreenWakeStatus = 'inactive' | 'requesting' | 'active' | 'unsupported' | 'unavailable' | 'hidden';

export interface ScreenWakeLockHandle {
  readonly released: boolean;
  release(): Promise<void>;
  addEventListener(type: 'release', listener: () => void): void;
  removeEventListener(type: 'release', listener: () => void): void;
}

type ScreenWakeLockOptions = {
  request: (() => Promise<ScreenWakeLockHandle>) | null;
  isVisible: () => boolean;
  onStatus: (status: ScreenWakeStatus) => void;
};

/** Manage an advisory screen wake lock for one measurement session at a time.
 * The caller forwards visibility/focus changes to refresh(). No media playback,
 * extra permissions, timers, or attempts to override browser policy are used.
 */
export function createScreenWakeLock(options: ScreenWakeLockOptions) {
  let desired = false;
  let disposed = false;
  let generation = 0;
  let recoveryUsed = false;
  let status: ScreenWakeStatus = 'inactive';
  let held: {handle: ScreenWakeLockHandle; onRelease: () => void} | null = null;
  let pending: {generation: number; promise: Promise<void>} | null = null;

  const isCurrent = (attempt: number) => !disposed && desired && generation === attempt;
  const emit = (next: ScreenWakeStatus) => {
    if (disposed || status === next) return;
    status = next;
    options.onStatus(next);
  };

  const releaseQuietly = (handle: ScreenWakeLockHandle) => {
    if (handle.released) return;
    try { void handle.release().catch(() => {}); } catch { /* Cleanup must not revive the session. */ }
  };

  const releaseHeld = () => {
    const previous = held;
    held = null;
    if (!previous) return;
    previous.handle.removeEventListener('release', previous.onRelease);
    releaseQuietly(previous.handle);
  };

  const acquire = (attempt: number): Promise<void> => {
    if (!isCurrent(attempt)) return Promise.resolve();
    if (!options.isVisible()) {
      releaseHeld();
      emit('hidden');
      return Promise.resolve();
    }
    const request = options.request;
    if (!request) {
      emit('unsupported');
      return Promise.resolve();
    }
    if (held && !held.handle.released) {
      emit('active');
      return Promise.resolve();
    }
    if (held) releaseHeld();
    if (pending?.generation === attempt) return pending.promise;

    // Keep requests separate by generation: an old request cannot block a new
    // measurement, and its eventual result will be released rather than adopted.
    const flight = {generation: attempt, promise: Promise.resolve()};
    pending = flight;
    emit('requesting');
    let requested: Promise<ScreenWakeLockHandle>;
    try {
      // Invoke synchronously so start() can be called directly from a user tap.
      requested = request();
    } catch {
      if (pending === flight) pending = null;
      if (isCurrent(attempt)) emit(options.isVisible() ? 'unavailable' : 'hidden');
      return flight.promise;
    }

    flight.promise = Promise.resolve(requested).then(handle => {
      if (pending === flight) pending = null;
      if (!isCurrent(attempt) || !options.isVisible()) {
        releaseQuietly(handle);
        if (isCurrent(attempt)) emit('hidden');
        return;
      }
      if (handle.released) {
        emit('unavailable');
        return;
      }

      const onRelease = () => {
        if (held?.handle !== handle) return;
        held = null;
        handle.removeEventListener('release', onRelease);
        if (!isCurrent(attempt)) return;
        if (!options.isVisible()) {
          emit('hidden');
          return;
        }
        emit('unavailable');
        // One automatic visible-release recovery per session. A browser that
        // keeps revoking the lock must not trigger an endless request loop.
        if (!recoveryUsed) {
          recoveryUsed = true;
          void acquire(attempt);
        }
      };

      held = {handle, onRelease};
      handle.addEventListener('release', onRelease);
      if (handle.released) onRelease();
      else emit('active');
    }).catch(() => {
      if (pending === flight) pending = null;
      if (isCurrent(attempt)) emit(options.isVisible() ? 'unavailable' : 'hidden');
    });
    return flight.promise;
  };

  return {
    start(): Promise<void> {
      if (disposed) return Promise.resolve();
      if (!desired) {
        desired = true;
        generation += 1;
        recoveryUsed = false;
      }
      return acquire(generation);
    },
    refresh(): Promise<void> {
      return acquire(generation);
    },
    stop(): void {
      if (disposed) return;
      desired = false;
      generation += 1;
      pending = null;
      releaseHeld();
      emit('inactive');
    },
    dispose(): void {
      if (disposed) return;
      // No more callbacks after the owning screen unmounts.
      disposed = true;
      desired = false;
      generation += 1;
      pending = null;
      releaseHeld();
    },
  };
}
