import { useCallback, useEffect, useState } from 'react';
import type { State } from '../domain/booking';
import { browserStore, type BookingStore } from '../domain/store';

/** App state backed by a BookingStore. Every update is saved; the UI never touches storage directly. */
export function useBookings(store: BookingStore = defaultStore()) {
  // The first store wins for the life of the component, like a ref, but readable during render.
  const [activeStore] = useState(store);
  const [state, setState] = useState<State>(() => activeStore.load());
  // Updaters get the latest state, so two quick clicks never overwrite each other.
  const update = useCallback(
    (next: State | ((prev: State) => State)) => {
      setState((prev) => {
        const value = typeof next === 'function' ? next(prev) : next;
        activeStore.save(value);
        return value;
      });
    },
    [activeStore],
  );
  return { state, update, persistent: activeStore.persistent };
}

let shared: BookingStore | undefined;
function defaultStore(): BookingStore {
  shared ??= browserStore();
  return shared;
}

/** A per-tab id that owns this visitor's seat holds. */
export function useHolder(): string {
  const [id] = useState(() => `h-${Math.random().toString(36).slice(2, 10)}`);
  return id;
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
