import { useId, useMemo, useState, type RefObject } from 'react';
import { AIRCRAFT, CABIN_LABEL, findSeat } from '../domain/aircraft';
import { createBooking, loadFactor, type Booking, type State } from '../domain/booking';
import { adultFare, priceBooking, REFUND_RATE } from '../domain/fares';
import { clock, duration, longDate, money } from '../domain/format';
import { airport } from '../domain/network';
import type { Draft } from './App';
import { RouteLine } from './Chrome';
import { PriceTable } from './PriceTable';

interface Props {
  headingRef: RefObject<HTMLHeadingElement | null>;
  state: State;
  update: (next: State | ((prev: State) => State)) => void;
  holder: string;
  now: number;
  today: string;
  draft: Draft;
  onBack: () => void;
  onBooked: (b: Booking) => void;
}

export function Review({
  headingRef,
  state,
  update,
  holder,
  now,
  today,
  draft,
  onBack,
  onBooked,
}: Props) {
  const flight = draft.flight!;
  const cabin = draft.cabin!;
  const [agreed, setAgreed] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const agreeId = useId();

  const price = useMemo(() => {
    const fare = adultFare(flight, cabin, loadFactor(state, flight, cabin, now), today);
    return priceBooking(
      flight,
      cabin,
      fare,
      draft.passengers.map((p) => ({ type: p.type, seat: findSeat(flight.aircraft, p.seat) })),
    );
  }, [flight, cabin, state, now, today, draft.passengers]);

  function confirm() {
    setBusy(true);
    const res = createBooking(state, {
      flight,
      cabin,
      passengers: draft.passengers,
      holder,
      now: Date.now(),
      today,
    });
    setBusy(false);
    if (!res.ok) {
      setError(res.error);
      return;
    }
    update(res.state);
    onBooked(res.value);
  }

  return (
    <section aria-labelledby="review-title">
      <div className="section-head">
        <div>
          <p className="key">last check</p>
          <h1 id="review-title" ref={headingRef} tabIndex={-1} className="display h2">
            Review and book
          </h1>
        </div>
      </div>

      <div className="review-layout">
        <div className="stack">
          <article className="card">
            <p className="key">
              {flight.number} · {longDate(flight.date)}
            </p>
            <RouteLine
              from={flight.from}
              to={flight.to}
              departs={clock(flight.departs)}
              arrives={clock(flight.arrives)}
              dayOffset={flight.dayOffset}
              duration={duration(flight.durationMin)}
            />
            <p className="flight-meta">
              {airport(flight.from).name} → {airport(flight.to).name} · {CABIN_LABEL[cabin]} ·{' '}
              {AIRCRAFT[flight.aircraft].name}
            </p>
          </article>

          <article className="card">
            <h2 className="h3">Passengers</h2>
            <table className="table">
              <thead>
                <tr>
                  <th scope="col">Name</th>
                  <th scope="col">Type</th>
                  <th scope="col">Passport</th>
                  <th scope="col" className="num">
                    Seat
                  </th>
                </tr>
              </thead>
              <tbody>
                {draft.passengers.map((p, i) => (
                  <tr key={i}>
                    <td>
                      {p.firstName} {p.lastName}
                    </td>
                    <td>{p.type}</td>
                    <td className="mono">{p.passport}</td>
                    <td className="num mono">{p.seat}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </article>
        </div>

        <aside className="card review-side">
          <h2 className="h3">Price</h2>
          <PriceTable price={price} />
          <p className="muted small">
            Cancel any time before departure: taxes back, plus{' '}
            {Math.round(REFUND_RATE[cabin] * 100)}% of the fare. Seat fees aren’t refunded.
          </p>
          <label className="check" htmlFor={agreeId}>
            <input
              id={agreeId}
              type="checkbox"
              checked={agreed}
              onChange={(e) => setAgreed(e.target.checked)}
            />
            <span>
              I understand this is a demo: no payment is taken and no real ticket is issued.
            </span>
          </label>
          {error && (
            <p className="form-error" role="alert">
              {error}
            </p>
          )}
          <div className="actions actions-stack">
            <button
              className="btn btn-primary btn-block"
              onClick={confirm}
              disabled={!agreed || busy}
            >
              Book for {money(price.total)}
            </button>
            <button className="btn btn-ghost btn-block" onClick={onBack}>
              Back to seats
            </button>
          </div>
        </aside>
      </div>
    </section>
  );
}
