/**
 * The top progress bar's state, kept outside React so anything can start it:
 * a link click, a filter chip, a page of results. A server round trip on a
 * phone can take a second or two, and until it lands the old page is still on
 * screen — without this, a tap looks like nothing happened.
 */

export type ProgressState = {
  /** 0–100. */
  value: number;
  /** The run is over: the bar has reached the end and is on its way out. */
  fading: boolean;
};

type Listener = () => void;

/** One object per change, so `useSyncExternalStore` sees a new snapshot. */
let state: ProgressState | null = null;
const listeners = new Set<Listener>();
let ramp: ReturnType<typeof setInterval> | undefined;
let arrive: ReturnType<typeof setTimeout> | undefined;
let clear: ReturnType<typeof setTimeout> | undefined;
let giveUp: ReturnType<typeof setTimeout> | undefined;

/** How long the bar takes to slide to 100%, and then to fade. Keep in step
 *  with the transition on the bar itself. */
const ARRIVE_MS = 260;
const FADE_MS = 260;

function set(next: ProgressState | null) {
  state = next;
  for (const listener of listeners) listener();
}

function stopTimers() {
  if (ramp) clearInterval(ramp);
  if (arrive) clearTimeout(arrive);
  if (clear) clearTimeout(clear);
  if (giveUp) clearTimeout(giveUp);
  ramp = undefined;
  arrive = undefined;
  clear = undefined;
  giveUp = undefined;
}

export function subscribeProgress(listener: Listener) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export function getProgress(): ProgressState | null {
  return state;
}

/** The server render has no bar; this keeps hydration quiet. */
export function getServerProgress(): ProgressState | null {
  return null;
}

/**
 * Climbs quickly at first and then crawls: nobody knows how long the request
 * will take, so the bar promises progress without ever promising an end.
 */
export function startProgress() {
  if (ramp) return; // already running
  stopTimers(); // a run that was still fading out is taken over

  set({ value: 8, fading: false });

  ramp = setInterval(() => {
    if (!state) return;
    const step = state.value < 40 ? 7 : state.value < 70 ? 2.5 : state.value < 88 ? 0.8 : 0.15;
    set({ value: Math.min(94, state.value + step), fading: false });
  }, 180);

  // A navigation that never lands — or one that lands on the same URL, where
  // nothing re-renders — must not leave the bar stuck near the top.
  giveUp = setTimeout(finishProgress, 10000);
}

/**
 * Ends the run in three beats: slide to 100, hold while that slide plays, then
 * fade. A page that loads in 80ms still shows the bar finish its sweep —
 * cutting it off mid-track reads as a glitch, not as speed.
 */
export function finishProgress() {
  if (!state) return;
  if (state.fading) return; // already on the way out

  stopTimers();
  set({ value: 100, fading: false });

  arrive = setTimeout(() => {
    if (!state) return;
    set({ value: 100, fading: true });
    clear = setTimeout(() => set(null), FADE_MS);
  }, ARRIVE_MS);
}
