/**
 * Native-feeling screen transitions.
 *
 * The router reads the location from this store instead of straight from the
 * browser, so when the URL changes the old screen is still on the page for
 * one more moment. That moment is what the browser's View Transitions API
 * snapshots: the old screen picture then animates out while the new one
 * animates in, the way an iPhone app moves between screens.
 *
 *   tab → tab           instant (like a native tab bar)
 *   into a flow         slides up from the bottom (Post a shift, clock-in, reviews)
 *   leaving a flow      slides back down
 *   deeper / back       pushes in from the right / slides out to the right
 *
 * Devices without View Transitions (older iOS) and anyone with Reduce Motion
 * on get the same instant swap as before.
 */
import { flushSync } from 'react-dom';
import { useSyncExternalStore } from 'react';
import { navigate as browserNavigate } from 'wouter/use-browser-location';

type Loc = { path: string; search: string };
type Kind = 'push' | 'pop' | 'modal-open' | 'modal-close' | 'none';

const read = (): Loc => ({ path: location.pathname, search: location.search });
let current: Loc = typeof location !== 'undefined' ? read() : { path: '/', search: '' };
const listeners = new Set<() => void>();
const emit = () => listeners.forEach((l) => l());

/** Bottom-tab screens: switching between them never animates. */
const TAB_ROOTS = new Set(['/home', '/jobs', '/explore', '/messages', '/profile', '/']);
/** Full-screen flows that open over the app like a sheet. */
const FLOW = /^\/(post-shift|post-event|clock|review|pro-upgrade)(\/|$)/;

/**
 * iPhone Safari (not the installed app) animates its own edge-swipe back; a
 * second slide on top of it would play the move twice.
 */
const nativeSwipeBack = typeof navigator !== 'undefined'
  && /iPhone|iPad|iPod/.test(navigator.userAgent)
  && !(navigator as Navigator & { standalone?: boolean }).standalone
  && !(window as Window & { Capacitor?: unknown }).Capacitor;

function kindFor(from: Loc, to: Loc, how: 'push' | 'pop' | 'replace'): Kind {
  if (how === 'replace' || from.path === to.path) return 'none';
  if (how === 'pop' && nativeSwipeBack) return 'none';
  if (TAB_ROOTS.has(from.path) && TAB_ROOTS.has(to.path)) return 'none';
  const fromFlow = FLOW.test(from.path);
  const toFlow = FLOW.test(to.path);
  if (!fromFlow && toFlow) return 'modal-open';
  if (fromFlow && !toFlow) return 'modal-close';
  return how === 'pop' ? 'pop' : 'push';
}

type VT = { finished: Promise<void>; skipTransition: () => void };
let active: VT | null = null;

function apply(next: Loc) {
  current = next;
  flushSync(emit);
}

function onHistory(how: 'push' | 'pop' | 'replace') {
  const next = read();
  if (next.path === current.path && next.search === current.search) return;
  const kind = kindFor(current, next, how);
  const doc = document as Document & { startViewTransition?: (cb: () => void) => VT };
  const reduce = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
  if (kind === 'none' || reduce || !doc.startViewTransition) {
    apply(next);
    return;
  }
  active?.skipTransition();
  const root = document.documentElement;
  root.dataset.nav = kind;
  try {
    const vt = doc.startViewTransition(() => {
      apply(next);
      window.scrollTo(0, 0);
    });
    active = vt;
    void vt.finished.finally(() => {
      if (active === vt) { active = null; delete root.dataset.nav; }
    });
  } catch {
    delete root.dataset.nav;
    apply(next);
  }
}

if (typeof window !== 'undefined') {
  // wouter patches pushState / replaceState to fire these events.
  addEventListener('pushState', () => onHistory('push'));
  addEventListener('replaceState', () => onHistory('replace'));
  addEventListener('popstate', () => onHistory('pop'));
  addEventListener('hashchange', () => onHistory('replace'));
}

const subscribe = (cb: () => void) => { listeners.add(cb); return () => { listeners.delete(cb); }; };

/** wouter `hook`: the path the screens render, updated inside the transition. */
export function useViewLocation(): [string, typeof browserNavigate] {
  const path = useSyncExternalStore(subscribe, () => current.path, () => current.path);
  return [path, browserNavigate];
}

/** wouter `searchHook`: the query string, kept in step with the path. */
export function useViewSearch(): string {
  return useSyncExternalStore(subscribe, () => current.search, () => current.search);
}
