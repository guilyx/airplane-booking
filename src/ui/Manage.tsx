import { useEffect, useId, useMemo, useRef, useState, type FormEvent, type RefObject } from 'react';
import { CABIN_LABEL, type Seat } from '../domain/aircraft';
import {
  cancelBooking,
  changeSeat,
  findBooking,
  seatRuleError,
  seatStatus,
  type Booking,
  type State,
} from '../domain/booking';
import { refundFor, REFUND_RATE } from '../domain/fares';
import { clock, duration, longDate, money } from '../domain/format';
import { airport } from '../domain/network';
import { RouteLine } from './Chrome';
import { BoardingPass } from './Done';
import { PriceTable } from './PriceTable';
import { SeatLegend, SeatMap } from './SeatMap';
import { initials } from './Seats';

interface Props {
  headingRef: RefObject<HTMLHeadingElement | null>;
  state: State;
  update: (next: State | ((prev: State) => State)) => void;
  now: number;
  today: string;
  initial: { pnr: string; lastName: string } | null;
  persistent: boolean;
}

export function Manage({ headingRef, state, update, now, today, initial, persistent }: Props) {
  const [pnr, setPnr] = useState(initial?.pnr ?? '');
  const [lastName, setLastName] = useState(initial?.lastName ?? '');
  const [found, setFound] = useState<string | null>(initial ? initial.pnr : null);
  const [error, setError] = useState<string | null>(null);
  const ids = { pnr: useId(), name: useId(), err: useId() };

  const booking = found ? state.bookings.find((b) => b.pnr === found) : undefined;
  const mine = useMemo(
    () => [...state.bookings].sort((a, b) => b.createdAt - a.createdAt),
    [state.bookings],
  );

  function lookup(e: FormEvent) {
    e.preventDefault();
    const hit = findBooking(state, pnr, lastName);
    if (!hit) {
      setFound(null);
      setError('No booking matches that reference and last name. Check both and try again.');
      return;
    }
    setError(null);
    setFound(hit.pnr);
  }

  return (
    <section aria-labelledby="manage-title">
      <div className="section-head">
        <div>
          <p className="key">manage</p>
          <h1 id="manage-title" ref={headingRef} tabIndex={-1} className="display h2">
            {booking ? `Booking ${booking.pnr}` : 'Find your booking'}
          </h1>
        </div>
        {booking && (
          <button className="btn btn-ghost" onClick={() => setFound(null)}>
            Find another
          </button>
        )}
      </div>

      {!booking && (
        <>
          <form
            className="card lookup"
            onSubmit={lookup}
            noValidate
            aria-describedby={error ? ids.err : undefined}
          >
            <div className="field">
              <label htmlFor={ids.pnr}>Booking reference</label>
              <input
                id={ids.pnr}
                className="mono upper"
                value={pnr}
                maxLength={6}
                autoCapitalize="characters"
                spellCheck={false}
                onChange={(e) => setPnr(e.target.value)}
                placeholder="e.g. K7QM2D"
              />
            </div>
            <div className="field">
              <label htmlFor={ids.name}>Last name</label>
              <input
                id={ids.name}
                value={lastName}
                autoComplete="family-name"
                onChange={(e) => setLastName(e.target.value)}
              />
            </div>
            <button className="btn btn-primary" type="submit">
              Find booking
            </button>
            {error && (
              <p id={ids.err} className="form-error full" role="alert">
                {error}
              </p>
            )}
          </form>

          <div className="card">
            <h2 className="h3">On this device</h2>
            {mine.length === 0 ? (
              <p className="muted">
                {persistent
                  ? 'No bookings yet. Book a flight and it will show up here.'
                  : 'Storage is blocked in this browser, so bookings only last for this tab.'}
              </p>
            ) : (
              <ul className="mybookings">
                {mine.map((b) => (
                  <li key={b.pnr}>
                    <button
                      className="mybooking"
                      onClick={() => {
                        setPnr(b.pnr);
                        setLastName(b.passengers[0]!.lastName);
                        setFound(b.pnr);
                        setError(null);
                      }}
                    >
                      <span className="mono">{b.pnr}</span>
                      <span>
                        {b.flight.from} → {b.flight.to}
                      </span>
                      <span className="muted">{longDate(b.flight.date)}</span>
                      <span className={`status status-${b.status}`}>{b.status}</span>
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </>
      )}

      {booking && (
        <BookingDetail booking={booking} state={state} update={update} now={now} today={today} />
      )}
    </section>
  );
}

function BookingDetail({
  booking,
  state,
  update,
  now,
  today,
}: {
  booking: Booking;
  state: State;
  update: (next: State | ((prev: State) => State)) => void;
  now: number;
  today: string;
}) {
  const [changing, setChanging] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [confirming, setConfirming] = useState(false);
  const dialogRef = useRef<HTMLDialogElement>(null);
  const f = booking.flight;
  const cancelled = booking.status === 'cancelled';
  const departed = f.date < today;
  const passenger = booking.passengers.find((p) => p.id === changing);

  useEffect(() => {
    const d = dialogRef.current;
    if (!d) return;
    if (confirming && !d.open) d.showModal?.();
    if (!confirming && d.open) d.close();
  }, [confirming]);

  const status = useMemo(
    () => seatStatus(state, f, now, { pnr: booking.pnr }),
    [state, f, now, booking.pnr],
  );
  const assigned = useMemo(
    () => new Map(booking.passengers.map((p) => [p.seat, initials(p)])),
    [booking.passengers],
  );

  function pick(seat: Seat) {
    if (!passenger) return;
    const res = changeSeat(state, booking.pnr, passenger.id, seat.id, Date.now());
    if (!res.ok) return setMessage(res.error);
    update(res.state);
    setMessage(`${passenger.firstName} moved to ${seat.id}.`);
    setChanging(null);
  }

  function cancel() {
    const res = cancelBooking(state, booking.pnr, Date.now());
    setConfirming(false);
    if (!res.ok) return setMessage(res.error);
    update(res.state);
    setMessage(`Booking cancelled. ${money(res.value.refund ?? 0)} would be refunded.`);
  }

  return (
    <div className="stack">
      <p className="sr-only" role="status" aria-live="polite">
        {message}
      </p>
      {message && (
        <p className="note" aria-hidden="true">
          {message}
        </p>
      )}

      <article className="card">
        <div className="detail-head">
          <p className="key">
            {f.number} · {longDate(f.date)} · {CABIN_LABEL[booking.cabin].toLowerCase()}
          </p>
          <span className={`status status-${booking.status}`}>{booking.status}</span>
        </div>
        <RouteLine
          from={f.from}
          to={f.to}
          departs={clock(f.departs)}
          arrives={clock(f.arrives)}
          dayOffset={f.dayOffset}
          duration={duration(f.durationMin)}
        />
        <p className="flight-meta">
          {airport(f.from).name} → {airport(f.to).name}
        </p>
      </article>

      <article className="card">
        <h2 className="h3">Passengers</h2>
        <ul className="pax-rows">
          {booking.passengers.map((p) => (
            <li key={p.id} className={changing === p.id ? 'is-active' : ''}>
              <span className="pill-initials" aria-hidden="true">
                {initials(p)}
              </span>
              <span className="pax-name">
                {p.firstName} {p.lastName}
                <span className="muted small"> · {p.type}</span>
              </span>
              <span className="mono pax-seat">{p.seat}</span>
              {!cancelled && !departed && (
                <button
                  className="btn btn-ghost btn-small"
                  aria-pressed={changing === p.id}
                  onClick={() => setChanging(changing === p.id ? null : p.id)}
                >
                  {changing === p.id ? 'Done' : 'Change seat'}
                </button>
              )}
            </li>
          ))}
        </ul>
      </article>

      {passenger && (
        <article className="card">
          <h2 className="h3">
            New seat for {passenger.firstName} <span className="muted">(now {passenger.seat})</span>
          </h2>
          <SeatLegend />
          <SeatMap
            flight={f}
            cabin={booking.cabin}
            status={status}
            assigned={assigned}
            blockedReason={(seat) =>
              seatRuleError(seat, booking.cabin, passenger.birthDate, f.date)
            }
            onPick={pick}
            label={`Seat map. Choosing a new seat for ${passenger.firstName} ${passenger.lastName}.`}
          />
        </article>
      )}

      {!cancelled && (
        <div className="passes">
          {booking.passengers.map((p) => (
            <BoardingPass key={p.id} booking={booking} passenger={p} />
          ))}
        </div>
      )}

      <div className="card narrow">
        <h2 className="h3">Price</h2>
        <PriceTable price={booking.price} refund={booking.refund} />
        {!cancelled && !departed && (
          <>
            <p className="muted small">
              Cancelling refunds the taxes and {Math.round(REFUND_RATE[booking.cabin] * 100)}% of
              the fare: {money(refundFor(booking.cabin, booking.price))}.
            </p>
            <button className="btn btn-danger" onClick={() => setConfirming(true)}>
              Cancel booking
            </button>
          </>
        )}
      </div>

      <dialog
        ref={dialogRef}
        className="dialog"
        aria-labelledby="cancel-title"
        onClose={() => setConfirming(false)}
      >
        <h2 id="cancel-title" className="h3">
          Cancel {booking.pnr}?
        </h2>
        <p>
          All {booking.passengers.length}{' '}
          {booking.passengers.length === 1 ? 'passenger' : 'passengers'} lose their seats. You’d get{' '}
          {money(refundFor(booking.cabin, booking.price))} back. This can’t be undone.
        </p>
        <div className="actions">
          <button className="btn btn-ghost" onClick={() => setConfirming(false)} autoFocus>
            Keep booking
          </button>
          <button className="btn btn-danger" onClick={cancel}>
            Cancel booking
          </button>
        </div>
      </dialog>
    </div>
  );
}
