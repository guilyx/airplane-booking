import { useMemo, useState, type RefObject } from 'react';
import { allSeats, CABIN_LABEL, findSeat, type Seat } from '../domain/aircraft';
import { holdSeat, releaseSeat, seatRuleError, seatStatus, type State } from '../domain/booking';
import { seatFee } from '../domain/fares';
import { money } from '../domain/format';
import type { Draft } from './App';
import { SeatLegend, SeatMap } from './SeatMap';

interface Props {
  headingRef: RefObject<HTMLHeadingElement | null>;
  state: State;
  update: (next: State | ((prev: State) => State)) => void;
  holder: string;
  now: number;
  draft: Draft;
  onChange: (passengers: Draft['passengers']) => void;
  onBack: () => void;
  onDone: () => void;
}

export function initials(p: { firstName: string; lastName: string }): string {
  return `${p.firstName.trim()[0] ?? ''}${p.lastName.trim()[0] ?? ''}`.toUpperCase() || '?';
}

export function Seats({
  headingRef,
  state,
  update,
  holder,
  now,
  draft,
  onChange,
  onBack,
  onDone,
}: Props) {
  const flight = draft.flight!;
  const cabin = draft.cabin!;
  const passengers = draft.passengers;
  const [active, setActive] = useState(() =>
    Math.max(
      0,
      passengers.findIndex((p) => !p.seat),
    ),
  );
  const [message, setMessage] = useState<string | null>(null);

  const status = useMemo(
    () => seatStatus(state, flight, now, { holder }),
    [state, flight, holder, now],
  );
  const assigned = useMemo(
    () => new Map(passengers.filter((p) => p.seat).map((p) => [p.seat, initials(p)])),
    [passengers],
  );
  const current = passengers[active]!;

  function pick(seat: Seat) {
    if (seat.cabin !== cabin) return;
    const ownerIndex = passengers.findIndex((p) => p.seat === seat.id);
    if (ownerIndex === active) {
      // Tap your own seat again to give it up.
      update((s) => releaseSeat(s, flight.id, seat.id, holder));
      onChange(passengers.map((p, i) => (i === active ? { ...p, seat: '' } : p)));
      setMessage(`Seat ${seat.id} released.`);
      return;
    }
    if (ownerIndex >= 0) {
      setActive(ownerIndex);
      setMessage(
        `Seat ${seat.id} belongs to ${passengers[ownerIndex]!.firstName}. Switched to them.`,
      );
      return;
    }
    const rule = seatRuleError(seat, cabin, current.birthDate, flight.date);
    if (rule) return setMessage(rule);
    const res = holdSeat(state, flight, seat.id, holder, Date.now());
    if (!res.ok) return setMessage(res.error);
    let next = res.state;
    if (current.seat) next = releaseSeat(next, flight.id, current.seat, holder);
    update(next);
    const updated = passengers.map((p, i) => (i === active ? { ...p, seat: seat.id } : p));
    onChange(updated);
    const fee = seatFee(seat);
    setMessage(
      `${current.firstName}: seat ${seat.id}${fee ? `, ${money(fee)}` : ''}. Held for 10 minutes.`,
    );
    const nextEmpty = updated.findIndex((p) => !p.seat);
    if (nextEmpty >= 0) setActive(nextEmpty);
  }

  /** Free, no-fee seats, the whole party in one row when possible, window first. */
  function autoAssign() {
    const t = Date.now();
    const st = seatStatus(state, flight, t, { holder });
    const free = allSeats(flight.aircraft).filter(
      (s) =>
        s.cabin === cabin &&
        (st.get(s.id) === 'free' || st.get(s.id) === 'mine') &&
        seatFee(s) === 0 &&
        !s.exit,
    );
    const need = passengers.filter((p) => !p.seat);
    if (need.length === 0) return;
    const byRow = new Map<number, Seat[]>();
    for (const s of free) byRow.set(s.row, [...(byRow.get(s.row) ?? []), s]);
    const rowFit = [...byRow.values()].find(
      (seats) => seats.filter((s) => !assigned.has(s.id)).length >= need.length,
    );
    const pool = (rowFit ?? free).filter((s) => !assigned.has(s.id));
    if (pool.length < need.length)
      return setMessage('Not enough free standard seats. Pick from the map.');
    let next = state;
    let k = 0;
    const updated = passengers.map((p) => {
      if (p.seat) return p;
      const seat = pool[k++]!;
      const res = holdSeat(next, flight, seat.id, holder, t);
      if (res.ok) next = res.state;
      return { ...p, seat: seat.id };
    });
    update(next);
    onChange(updated);
    setMessage(
      `Assigned ${updated
        .filter((p) => p.seat)
        .map((p) => p.seat)
        .join(', ')}.`,
    );
  }

  const fees = passengers.reduce(
    (sum, p) => sum + (p.seat ? seatFee(findSeat(flight.aircraft, p.seat)!) : 0),
    0,
  );
  const allSeated = passengers.every((p) => p.seat);

  return (
    <section aria-labelledby="seats-title">
      <div className="section-head">
        <div>
          <p className="key">
            {flight.number} · {CABIN_LABEL[cabin].toLowerCase()}
          </p>
          <h1 id="seats-title" ref={headingRef} tabIndex={-1} className="display h2">
            Pick your seats
          </h1>
        </div>
      </div>

      <div className="seats-layout">
        <aside className="card seats-side">
          <h2 className="h3">Seating for</h2>
          <ul className="pax-pills" role="list">
            {passengers.map((p, i) => (
              <li key={i}>
                <button
                  className={`pill${i === active ? ' is-active' : ''}`}
                  aria-pressed={i === active}
                  onClick={() => setActive(i)}
                >
                  <span className="pill-initials" aria-hidden="true">
                    {initials(p)}
                  </span>
                  <span className="pill-name">
                    {p.firstName} {p.lastName}
                  </span>
                  <span className="pill-seat mono">{p.seat || '—'}</span>
                </button>
              </li>
            ))}
          </ul>
          <p className="muted small">
            Use the map, or the arrow keys once a seat has focus. Enter picks it. Pick your own seat
            again to give it up.
          </p>
          <button className="btn btn-ghost btn-block" onClick={autoAssign} disabled={allSeated}>
            Assign free seats for me
          </button>
          <SeatLegend />
        </aside>

        <div className="card seats-foot">
          <dl className="mini-total">
            <dt>Seat fees</dt>
            <dd className="tabular">{money(fees)}</dd>
          </dl>
          <p className="sr-only" role="status" aria-live="polite">
            {message}
          </p>
          {message && (
            <p className="note" aria-hidden="true">
              {message}
            </p>
          )}
          <div className="actions actions-stack">
            <button className="btn btn-primary btn-block" onClick={onDone} disabled={!allSeated}>
              {allSeated
                ? 'Review booking'
                : `${passengers.filter((p) => !p.seat).length} still to seat`}
            </button>
            <button className="btn btn-ghost btn-block" onClick={onBack}>
              Back
            </button>
          </div>
        </div>

        <div className="card seats-map">
          <SeatMap
            flight={flight}
            cabin={cabin}
            status={status}
            assigned={assigned}
            blockedReason={(seat) => seatRuleError(seat, cabin, current.birthDate, flight.date)}
            onPick={pick}
            label={`Seat map, ${CABIN_LABEL[cabin]}. Choosing for ${current.firstName} ${current.lastName}.`}
          />
        </div>
      </div>
    </section>
  );
}
