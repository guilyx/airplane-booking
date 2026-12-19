import { useId, useState, type FormEvent, type RefObject } from 'react';
import { MAX_PASSENGERS } from '../domain/booking';
import { addDays } from '../domain/format';
import { AIRPORTS, destinationsFrom } from '../domain/network';

export interface SearchQuery {
  from: string;
  to: string;
  date: string;
  adults: number;
  children: number;
}

interface Props {
  headingRef: RefObject<HTMLHeadingElement | null>;
  today: string;
  initial?: SearchQuery | undefined;
  onSearch: (q: SearchQuery) => void;
}

export function Search({ headingRef, today, initial, onSearch }: Props) {
  const [from, setFrom] = useState(initial?.from ?? 'DXB');
  const [to, setTo] = useState(initial?.to ?? 'HND');
  const [date, setDate] = useState(initial?.date ?? addDays(today, 14));
  const [adults, setAdults] = useState(initial?.adults ?? 1);
  const [children, setChildren] = useState(initial?.children ?? 0);
  const [error, setError] = useState<string | null>(null);
  const ids = { from: useId(), to: useId(), date: useId(), err: useId() };

  const destinations = destinationsFrom(from);
  const lastDate = addDays(today, 330);

  function changeFrom(code: string) {
    setFrom(code);
    if (!destinationsFrom(code).some((d) => d.code === to)) setTo(destinationsFrom(code)[0]!.code);
  }

  function swap() {
    if (destinationsFrom(to).some((d) => d.code === from)) {
      setFrom(to);
      setTo(from);
    }
  }

  function submit(e: FormEvent) {
    e.preventDefault();
    if (!date || date < today) return setError('Pick a date from today onwards.');
    if (date > lastDate) return setError('Flights open 330 days ahead. Pick an earlier date.');
    setError(null);
    onSearch({ from, to, date, adults, children });
  }

  return (
    <section className="hero" aria-labelledby="search-title">
      <p className="key">seven cities · one hub · no surprises</p>
      <h1 id="search-title" ref={headingRef} tabIndex={-1} className="display">
        Where to next?
      </h1>
      <p className="lede">
        Search a route, pick your seat on the actual seat map, and get a boarding pass. Prices move
        with how full the cabin is and how soon you fly.
      </p>

      <form
        className="card search"
        onSubmit={submit}
        noValidate
        aria-describedby={error ? ids.err : undefined}
      >
        <div className="search-route">
          <div className="field">
            <label htmlFor={ids.from}>From</label>
            <select id={ids.from} value={from} onChange={(e) => changeFrom(e.target.value)}>
              {AIRPORTS.map((a) => (
                <option key={a.code} value={a.code}>
                  {a.city} · {a.code}
                </option>
              ))}
            </select>
          </div>
          <button
            type="button"
            className="icon-btn swap"
            onClick={swap}
            aria-label="Swap origin and destination"
          >
            <svg
              width="18"
              height="18"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.7"
              aria-hidden="true"
            >
              <path d="M7 4 3 8l4 4M3 8h14M17 20l4-4-4-4M21 16H7" />
            </svg>
          </button>
          <div className="field">
            <label htmlFor={ids.to}>To</label>
            <select id={ids.to} value={to} onChange={(e) => setTo(e.target.value)}>
              {destinations.map((a) => (
                <option key={a.code} value={a.code}>
                  {a.city} · {a.code}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div className="search-meta">
          <div className="field">
            <label htmlFor={ids.date}>Departure</label>
            <input
              id={ids.date}
              type="date"
              value={date}
              min={today}
              max={lastDate}
              onChange={(e) => setDate(e.target.value)}
              required
            />
          </div>
          <Counter
            label="Adults"
            hint="12+"
            value={adults}
            min={1}
            max={MAX_PASSENGERS - children}
            onChange={setAdults}
          />
          <Counter
            label="Children"
            hint="2–11"
            value={children}
            min={0}
            max={MAX_PASSENGERS - adults}
            onChange={setChildren}
          />
        </div>

        {error && (
          <p id={ids.err} className="form-error" role="alert">
            {error}
          </p>
        )}
        <div className="search-foot">
          <p className="muted small">
            Up to {MAX_PASSENGERS} passengers per booking. Infants can’t be booked online yet.
          </p>
          <button className="btn btn-primary" type="submit">
            Search flights
          </button>
        </div>
      </form>

      <RouteMap />
    </section>
  );
}

function Counter({
  label,
  hint,
  value,
  min,
  max,
  onChange,
}: {
  label: string;
  hint: string;
  value: number;
  min: number;
  max: number;
  onChange: (n: number) => void;
}) {
  const id = useId();
  return (
    <div className="field counter" role="group" aria-labelledby={id}>
      <span className="label" id={id}>
        {label} <span className="faint">{hint}</span>
      </span>
      <div className="counter-row">
        <button
          type="button"
          className="icon-btn"
          onClick={() => onChange(value - 1)}
          disabled={value <= min}
          aria-label={`Fewer ${label.toLowerCase()}`}
        >
          −
        </button>
        <output
          className="tabular"
          aria-live="polite"
          aria-label={`${value} ${label.toLowerCase()}`}
        >
          {value}
        </output>
        <button
          type="button"
          className="icon-btn"
          onClick={() => onChange(value + 1)}
          disabled={value >= max}
          aria-label={`More ${label.toLowerCase()}`}
        >
          +
        </button>
      </div>
    </div>
  );
}

/** The network, drawn as plain lines on an equirectangular projection. Decorative. */
function RouteMap() {
  const project = (lat: number, lon: number) =>
    [((lon + 90) / 250) * 600, ((62 - lat) / 70) * 200] as const;
  const pairs = AIRPORTS.flatMap((a) =>
    destinationsFrom(a.code)
      .filter((d) => d.code > a.code)
      .map((d) => [a, d] as const),
  );
  return (
    <figure className="netmap" aria-hidden="true">
      <svg viewBox="0 0 600 200">
        {pairs.map(([a, b]) => {
          const [x1, y1] = project(a.lat, a.lon);
          const [x2, y2] = project(b.lat, b.lon);
          const mx = (x1 + x2) / 2;
          const my = (y1 + y2) / 2 - Math.abs(x2 - x1) * 0.18;
          return <path key={a.code + b.code} d={`M${x1} ${y1} Q${mx} ${my} ${x2} ${y2}`} />;
        })}
        {AIRPORTS.map((a) => {
          const [x, y] = project(a.lat, a.lon);
          return (
            <g key={a.code} className={a.code === 'DXB' ? 'hub' : ''}>
              <circle cx={x} cy={y} r={a.code === 'DXB' ? 4 : 3} />
              <text x={x} y={y - 9} textAnchor="middle">
                {a.code}
              </text>
            </g>
          );
        })}
      </svg>
    </figure>
  );
}
