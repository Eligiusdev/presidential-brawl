type RetryEnvironment = {
  events: EventTarget;
  isOnline: () => boolean;
  now: () => number;
};

const retryDelayMs = 750;

/** One cancellable attempt. An offline device waits for the network, not repeated handshakes. */
export function scheduleRoomResume(
  deadline: number,
  attempt: () => void,
  expire: () => void,
  env: RetryEnvironment = { events: window, isOnline: () => navigator.onLine !== false, now: Date.now },
): () => void {
  let settled = false;
  let retry: ReturnType<typeof setTimeout> | undefined;
  let expiry: ReturnType<typeof setTimeout> | undefined;
  const cancel = () => {
    settled = true;
    clearTimeout(retry);
    clearTimeout(expiry);
    env.events.removeEventListener('online', onOnline);
  };
  function end() {
    if (settled) return;
    cancel();
    expire();
  }
  function onOnline() {
    if (settled) return;
    if (env.now() >= deadline) { end(); return; }
    if (!env.isOnline()) return;
    cancel();
    attempt();
  }
  env.events.addEventListener('online', onOnline);
  expiry = setTimeout(end, Math.max(0, deadline - env.now()));
  if (env.isOnline()) retry = setTimeout(onOnline, retryDelayMs);
  return cancel;
}
