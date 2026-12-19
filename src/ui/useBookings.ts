import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { State } from '../domain/booking';
import { browserStore, type BookingStore } from '../domain/store';

/** App state backed by a BookingStore. Every update is saved; the UI never touches storage directly. */
export function useBookings(store: BookingStore = defaultStore()) {
  const storeRef = useRef(store);
  const [state, setState] = useState<State>(() => storeRef.current.load());
  // Updaters get the latest state, so two quick clicks never overwrite each other.
  const update = useCallback((next: State | ((prev: State) => State)) => {
    setState((prev) => {
      const value = typeof next === 'function' ? next(prev) : next;
      storeRef.current.save(value);
      return value;
    });
  }, []);
  return { state, update, persistent: storeRef.current.persistent };
}

let shared: BookingStore | undefined;
function defaultStore(): BookingStore {
  shared ??= browserStore();
  return shared;
}

/** A per-tab id that owns this visitor's seat holds. */
export function useHolder(): string {
  return useMemo(() => `h-${Math.random().toString(36).slice(2, 10)}`, []);
}

/** Minute-resolution clock so holds and "today" stay fresh without re-rendering every second. */
export function useNow(): number {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const id = window.setInterval(() => setNow(Date.now()), 30_000);
    return () => window.clearInterval(id);
  }, []);
  return now;
}
