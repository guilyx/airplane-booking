import { useMemo, type RefObject } from 'react';
import { AIRCRAFT, CABIN_LABEL, type Cabin } from '../domain/aircraft';
import { offers, type State } from '../domain/booking';
import { addDays, clock, duration, longDate, money } from '../domain/format';
import { airport, schedule, type Flight } from '../domain/network';
import { RouteLine } from './Chrome';
import type { SearchQuery } from './Search';

interface Props {
  headingRef: RefObject<HTMLHeadingElement | null>;
  state: State;
  now: number;
  today: string;
  query: SearchQuery;
  onChangeDate: (date: string) => void;
  onEdit: () => void;
  onPick: (flight: Flight, cabin: Cabin) => void;
}

export function Results({
  headingRef,
  state,
  now,
  today,
  query,
  onChangeDate,
  onEdit,
  onPick,
}: Props) {
  const party = query.adults + query.children;
  const flights = schedule(query.from, query.to, query.date);
  const a = airport(query.from);
  const b = airport(query.to);

  // A week of dates around the chosen one, each with its lowest economy fare.
  const strip = useMemo(() => {
    const days: { date: string; low: number | null }[] = [];
    for (let i = -3; i <= 3; i++) {
      const date = addDays(query.date, i);
      if (date < today) continue;
      const fares = schedule(query.from, query.to, date).flatMap((f) =>
        offers(state, f, party, now, today)
          .filter((o) => o.bookable)
          .map((o) => o.fare),
      );
      days.push({ date, low: fares.length ? Math.min(...fares) : null });
    }
    return days;
  }, [query, state, now, today, party]);

  return (
    <section aria-labelledby="results-title">
      <div className="section-head">
        <div>
          <p className="key">
            {query.from} → {query.to} · {party} {party === 1 ? 'passenger' : 'passengers'}
          </p>
          <h1 id="results-title" ref={headingRef} tabIndex={-1} className="display h2">
            {a.city} to {b.city}
          </h1>
        </div>
        <button className="btn btn-ghost" onClick={onEdit}>
          Change search
        </button>
      </div>

      <div className="datestrip" role="group" aria-label="Departure date">
        {strip.map((d) => (
          <button
            key={d.date}
            aria-pressed={d.date === query.date}
            className={`date-chip${d.date === query.date ? ' is-active' : ''}`}
            onClick={() => onChangeDate(d.date)}
          >
            <span className="date-chip-day">
              {longDate(d.date).split(' ').slice(0, 3).join(' ')}
            </span>
            <span className="date-chip-fare tabular">
              {d.low === null ? '—' : `from ${money(d.low)}`}
            </span>
          </button>
        ))}
      </div>

      <p className="muted small results-note">
        {longDate(query.date)} · times are local · fares are per adult, before taxes
      </p>

      <ul className="flights">
        {flights.map((f) => {
          const cabins = offers(state, f, party, now, today);
          return (
            <li key={f.id} className="card flight">
              <div className="flight-main">
                <RouteLine
                  from={f.from}
                  to={f.to}
                  departs={clock(f.departs)}
                  arrives={clock(f.arrives)}
                  dayOffset={f.dayOffset}
                  duration={duration(f.durationMin)}
                />
                <p className="flight-meta">
                  <span className="mono">{f.number}</span> · {AIRCRAFT[f.aircraft].name} ·{' '}
                  {f.distanceKm.toLocaleString('en')} km
                </p>
              </div>
              <div className="fares" role="group" aria-label={`Fares for ${f.number}`}>
                {cabins.map((o) => (
                  <button
                    key={o.cabin}
                    className="fare"
                    disabled={!o.bookable}
                    onClick={() => onPick(f, o.cabin)}
                    aria-label={`${CABIN_LABEL[o.cabin]} on ${f.number}, ${o.bookable ? `${money(o.fare)} per adult, ${o.seatsLeft} seats left` : 'not enough seats for your party'}`}
                  >
                    <span className="fare-cabin">{CABIN_LABEL[o.cabin]}</span>
                    <span className="fare-price tabular">
                      {o.bookable ? money(o.fare) : 'Full'}
                    </span>
                    <span className={`fare-left${o.bookable && o.seatsLeft <= 9 ? ' is-low' : ''}`}>
                      {!o.bookable
                        ? o.seatsLeft
                          ? `${o.seatsLeft} left`
                          : 'sold out'
                        : o.seatsLeft <= 9
                          ? `${o.seatsLeft} left`
                          : 'available'}
                    </span>
                  </button>
                ))}
              </div>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
