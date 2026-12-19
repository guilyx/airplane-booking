import { useState, type RefObject } from 'react';
import { CABIN_LABEL } from '../domain/aircraft';
import { boardingInfo, type Booking, type Passenger } from '../domain/booking';
import { clock, longDate } from '../domain/format';
import { hash } from '../domain/rng';
import { airport } from '../domain/network';
import { Mark } from './Chrome';
import { PriceTable } from './PriceTable';

interface Props {
  headingRef: RefObject<HTMLHeadingElement | null>;
  booking: Booking;
  persistent: boolean;
  onManage: () => void;
  onAgain: () => void;
}

export function Done({ headingRef, booking, persistent, onManage, onAgain }: Props) {
  const [copied, setCopied] = useState(false);
  return (
    <section aria-labelledby="done-title">
      <div className="confirm-head">
        <p className="key">
          booked · {booking.passengers.length}{' '}
          {booking.passengers.length === 1 ? 'passenger' : 'passengers'}
        </p>
        <h1 id="done-title" ref={headingRef} tabIndex={-1} className="display">
          You’re going to {airport(booking.flight.to).city}.
        </h1>
        <div className="pnr-row">
          <span className="muted">Booking reference</span>
          <span
            className="pnr mono"
            aria-label={`Booking reference ${booking.pnr.split('').join(' ')}`}
          >
            {booking.pnr}
          </span>
          <button
            className="btn btn-ghost btn-small"
            onClick={() => {
              navigator.clipboard?.writeText(booking.pnr).then(
                () => setCopied(true),
                () => setCopied(false),
              );
            }}
          >
            {copied ? 'Copied' : 'Copy'}
          </button>
        </div>
        <p className="muted">
          {persistent
            ? 'Saved on this device. Use the reference and any passenger’s last name to manage it.'
            : 'Storage is blocked in this browser, so this booking lasts until you close the tab.'}
        </p>
      </div>

      <div className="passes">
        {booking.passengers.map((p) => (
          <BoardingPass key={p.id} booking={booking} passenger={p} />
        ))}
      </div>

      <div className="card narrow">
        <h2 className="h3">Paid (demo)</h2>
        <PriceTable price={booking.price} />
      </div>

      <div className="actions">
        <button className="btn btn-ghost" onClick={onManage}>
          Manage this booking
        </button>
        <button className="btn btn-primary" onClick={onAgain}>
          Book another flight
        </button>
      </div>
    </section>
  );
}

export function BoardingPass({
  booking,
  passenger,
  muted = false,
}: {
  booking: Booking;
  passenger: Passenger;
  muted?: boolean;
}) {
  const f = booking.flight;
  const info = boardingInfo(booking, passenger.seat);
  const a = airport(f.from);
  const b = airport(f.to);
  return (
    <article
      className={`pass${muted ? ' is-void' : ''}`}
      aria-label={`Boarding pass for ${passenger.firstName} ${passenger.lastName}`}
    >
      <div className="pass-main">
        <header className="pass-head">
          <span className="pass-brand">
            <Mark size={20} />
            waypoint air
          </span>
          <span className="pass-cabin">{CABIN_LABEL[booking.cabin]}</span>
        </header>
        <div className="pass-route">
          <div>
            <span className="pass-code">{f.from}</span>
            <span className="pass-city">{a.city}</span>
          </div>
          <svg className="pass-arrow" viewBox="0 0 60 12" aria-hidden="true">
            <path d="M0 6h56M50 1l6 5-6 5" fill="none" stroke="currentColor" strokeWidth="1.2" />
          </svg>
          <div className="right">
            <span className="pass-code">{f.to}</span>
            <span className="pass-city">{b.city}</span>
          </div>
        </div>
        <dl className="pass-grid">
          <div className="span-2">
            <dt>passenger</dt>
            <dd>
              {passenger.lastName.toUpperCase()}/{passenger.firstName.toUpperCase()}
            </dd>
          </div>
          <div>
            <dt>flight</dt>
            <dd className="mono">{f.number}</dd>
          </div>
          <div>
            <dt>date</dt>
            <dd>{longDate(f.date).replace(/^\w+,? /, '')}</dd>
          </div>
          <div>
            <dt>boarding</dt>
            <dd className="mono">{clock(info.boardingTime)}</dd>
          </div>
          <div>
            <dt>departs</dt>
            <dd className="mono">{clock(f.departs)}</dd>
          </div>
        </dl>
      </div>
      <div className="pass-stub">
        <dl className="pass-grid stub">
          <div>
            <dt>gate</dt>
            <dd className="mono">{info.gate}</dd>
          </div>
          <div>
            <dt>group</dt>
            <dd className="mono">{info.group}</dd>
          </div>
          <div>
            <dt>seat</dt>
            <dd className="mono pass-seat">{passenger.seat}</dd>
          </div>
          <div>
            <dt>ref</dt>
            <dd className="mono">{booking.pnr}</dd>
          </div>
        </dl>
        <Barcode text={`${booking.pnr}${passenger.id}${passenger.seat}`} />
      </div>
      {muted && <span className="pass-void">cancelled</span>}
    </article>
  );
}

/** Decorative bars derived from the pass data. Not a scannable code. */
function Barcode({ text }: { text: string }) {
  let h = hash(text);
  const bars: { x: number; w: number }[] = [];
  let x = 0;
  while (x < 116) {
    h = Math.imul(h ^ (h >>> 13), 0x5bd1e995) >>> 0;
    const w = 1 + (h % 3);
    if ((h >>> 3) % 3 !== 0) bars.push({ x, w });
    x += w + 1 + ((h >>> 5) % 2);
  }
  return (
    <svg className="barcode" viewBox="0 0 120 28" preserveAspectRatio="none" aria-hidden="true">
      {bars.map((b, i) => (
        <rect key={i} x={b.x} y={0} width={b.w} height={28} />
      ))}
    </svg>
  );
}
