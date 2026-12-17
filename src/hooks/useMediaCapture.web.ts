import { useCallback, useState } from 'react';
import { useFocusEffect } from 'expo-router';
import { createMediaGuard } from '@/services/sensors/mediaGuard';

export function useMediaCapture(setStatus: (status: string) => void) {
  const [guard] = useState(createMediaGuard);
  const [running, setRunning] = useState(false);
  const stop = useCallback(() => {
    if (!guard.busy()) return;
    guard.cancel();
    setRunning(false);
    setStatus('Mätningen avbröts. Inget resultat sparades.');
  }, [guard, setStatus]);

  useFocusEffect(useCallback(() => {
    setRunning(false);
    const hide = () => { if (document.hidden) stop(); };
    document.addEventListener('visibilitychange', hide);
    window.addEventListener('pagehide', stop);
    return () => {
      guard.cancel();
      document.removeEventListener('visibilitychange', hide);
      window.removeEventListener('pagehide', stop);
    };
  }, [guard, stop]));
  function begin() {
    if (document.hidden) return null;
    const lease = guard.claim();
    if (!lease) return null;
    setRunning(true);
    function finish() {
      if (!lease!.release()) return false;
      setRunning(false);
      return true;
    }
    const timer = window.setTimeout(() => {
      if (finish()) setStatus('Det tog för lång tid att starta. Försök igen.');
    }, 30_000);
    lease.disposeWith(() => window.clearTimeout(timer));
    function attach(stream: MediaStream) {
      const tracks = stream.getTracks();
      if (!lease!.disposeWith(() => tracks.forEach(t => {
        t.onended = t.onmute = null;
        t.stop();
      }))) return false;
      if (!tracks.length || tracks.some(track => track.readyState === 'ended')) throw Error('Sensorn stängdes av.');
      for (const t of tracks) t.onended = t.onmute = () => { if (lease!.active()) stop(); };
      return true;
    }
    return { ...lease, finish, attach, started: () => window.clearTimeout(timer) };
  }
  return { begin, stop, running };
}
