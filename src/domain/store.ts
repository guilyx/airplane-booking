import { EMPTY_STATE, type State } from './booking';

/** Where bookings live. The app only talks to this interface. */
export interface BookingStore {
  load(): State;
  save(state: State): void;
  /** False when nothing will survive a reload (private mode, blocked storage). */
  readonly persistent: boolean;
}

export const STORAGE_KEY = 'waypoint-air:v1';

function isState(value: unknown): value is State {
  return (
    typeof value === 'object' &&
    value !== null &&
    Array.isArray((value as State).bookings) &&
    Array.isArray((value as State).holds)
  );
}

export class MemoryStore implements BookingStore {
  readonly persistent: boolean = false;
  private state: State;
  constructor(initial: State = EMPTY_STATE) {
    this.state = initial;
  }
  load(): State {
    return this.state;
  }
  save(state: State): void {
    this.state = state;
  }
}

/** localStorage-backed store. Every access is guarded: storage can throw or vanish, the app must not. */
export class LocalStore implements BookingStore {
  readonly persistent: boolean;
  private fallback = new MemoryStore();
  constructor(
    private storage: Pick<Storage, 'getItem' | 'setItem'> | undefined,
    private key = STORAGE_KEY,
  ) {
    this.persistent = LocalStore.works(storage);
  }

  static works(storage: Pick<Storage, 'getItem' | 'setItem'> | undefined): boolean {
    try {
      if (!storage) return false;
      storage.setItem('__waypoint_probe__', '1');
      return storage.getItem('__waypoint_probe__') === '1';
    } catch {
      return false;
    }
  }

  load(): State {
    if (!this.persistent || !this.storage) return this.fallback.load();
    try {
      const raw = this.storage.getItem(this.key);
      if (!raw) return this.fallback.load();
      const parsed: unknown = JSON.parse(raw);
      return isState(parsed) ? parsed : this.fallback.load();
    } catch {
      return this.fallback.load();
    }
  }

  save(state: State): void {
    this.fallback.save(state);
    if (!this.persistent || !this.storage) return;
    try {
      this.storage.setItem(this.key, JSON.stringify(state));
    } catch {
      // Quota or privacy mode: the in-memory copy still holds this session.
    }
  }
}

export function browserStore(): BookingStore {
  let storage: Storage | undefined;
  try {
    storage = globalThis.localStorage;
  } catch {
    storage = undefined;
  }
  return new LocalStore(storage);
}
