// One lease per screen. Cancellation also applies to promises that resolve late.
export function createMediaGuard() {
  let current: (() => void) | null = null;
  function claim() {
    if (current) return null;
    const finalizers: Array<() => void> = [];
    const active = () => current === release;
    function release() {
      if (!active()) return false;
      current = null;
      for (const fn of finalizers.reverse()) {
        try { fn(); } catch { /* Continue releasing the remaining resources. */ }
      }
      return true;
    }
    function disposeWith(cleanup: () => void) {
      if (!active()) { cleanup(); return false; }
      finalizers.push(cleanup);
      return true;
    }
    current = release;
    return { active, release, disposeWith };
  }
  return { claim, cancel: () => current?.(), busy: () => current !== null };
}
