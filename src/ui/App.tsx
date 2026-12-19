import { useEffect, useRef, useState } from 'react';
import type { Cabin } from '../domain/aircraft';
import { releaseAll, type Booking, type PassengerDraft } from '../domain/booking';
import type { PassengerType } from '../domain/fares';
import type { Flight } from '../domain/network';
import { isoDate } from '../domain/format';
import { useBookings, useHolder, useNow } from './useBookings';
import { Search, type SearchQuery } from './Search';
import { Results } from './Results';
import { Passengers } from './Passengers';
import { Seats } from './Seats';
import { Review } from './Review';
import { Done } from './Done';
import { Manage } from './Manage';
import { Mark, ThemeToggle } from './Chrome';

type Step = 'search' | 'results' | 'passengers' | 'seats' | 'review' | 'done';
const STEPS: { id: Step; label: string }[] = [
  { id: 'search', label: 'Search' },
  { id: 'results', label: 'Flight' },
  { id: 'passengers', label: 'Passengers' },
  { id: 'seats', label: 'Seats' },
  { id: 'review', label: 'Review' },
];

export interface Draft {
  query: SearchQuery;
  flight?: Flight;
  cabin?: Cabin;
  passengers: (PassengerDraft & { seat: string })[];
}

function blankPassengers(types: PassengerType[]): Draft['passengers'] {
  return types.map((type) => ({
    firstName: '',
    lastName: '',
    type,
    birthDate: '',
    passport: '',
    seat: '',
  }));
}

export function App() {
  const { state, update, persistent } = useBookings();
  const holder = useHolder();
  const now = useNow();
  const today = isoDate(new Date(now));
  const [view, setView] = useState<'book' | 'manage'>('book');
  const [step, setStep] = useState<Step>('search');
  const [draft, setDraft] = useState<Draft | null>(null);
  const [confirmed, setConfirmed] = useState<Booking | null>(null);
  const [manageRef, setManageRef] = useState<{ pnr: string; lastName: string } | null>(null);
  const headingRef = useRef<HTMLHeadingElement>(null);

  // Move focus to the step heading on every step change, so screen readers hear where they are.
  useEffect(() => {
    headingRef.current?.focus();
  }, [step, view]);

  const go = (next: Step) => {
    setStep(next);
    window.scrollTo({ top: 0 });
  };

  const startOver = () => {
    update((s) => releaseAll(s, holder));
    setDraft(null);
    setConfirmed(null);
    go('search');
  };

  const stepIndex = STEPS.findIndex((s) => s.id === step);

  return (
    <div className="app">
      <a className="skip" href="#main">
        Skip to content
      </a>
      <header className="topbar">
        <div className="topbar-inner">
          <button
            className="brand"
            onClick={() => {
              setView('book');
            }}
            aria-label="Waypoint Air, book a flight"
          >
            <Mark />
            <span className="wordmark">waypoint air</span>
          </button>
          <nav aria-label="Main">
            <button
              className={`nav-link${view === 'book' ? ' is-active' : ''}`}
              aria-current={view === 'book' ? 'page' : undefined}
              onClick={() => setView('book')}
            >
              book
            </button>
            <button
              className={`nav-link${view === 'manage' ? ' is-active' : ''}`}
              aria-current={view === 'manage' ? 'page' : undefined}
              onClick={() => setView('manage')}
            >
              manage
            </button>
          </nav>
          <ThemeToggle />
        </div>
      </header>

      <main id="main" className="main">
        {view === 'book' && step !== 'done' && step !== 'search' && (
          <ol className="stepper" aria-label="Booking progress">
            {STEPS.map((s, i) => (
              <li
                key={s.id}
                className={i < stepIndex ? 'is-done' : i === stepIndex ? 'is-current' : ''}
                aria-current={i === stepIndex ? 'step' : undefined}
              >
                {i < stepIndex ? (
                  <button className="linkish" onClick={() => go(s.id)}>
                    <span className="step-n">{String(i + 1).padStart(2, '0')}</span> {s.label}
                  </button>
                ) : (
                  <span>
                    <span className="step-n">{String(i + 1).padStart(2, '0')}</span> {s.label}
                  </span>
                )}
              </li>
            ))}
          </ol>
        )}

        {view === 'manage' ? (
          <Manage
            headingRef={headingRef}
            state={state}
            update={update}
            now={now}
            today={today}
            initial={manageRef}
            persistent={persistent}
          />
        ) : step === 'search' ? (
          <Search
            headingRef={headingRef}
            today={today}
            initial={draft?.query}
            onSearch={(query) => {
              const types: PassengerType[] = [
                ...Array(query.adults).fill('adult'),
                ...Array(query.children).fill('child'),
              ];
              update((s) => releaseAll(s, holder));
              setDraft({ query, passengers: blankPassengers(types) });
              go('results');
            }}
          />
        ) : step === 'results' && draft ? (
          <Results
            headingRef={headingRef}
            state={state}
            now={now}
            today={today}
            query={draft.query}
            onChangeDate={(date) => setDraft({ ...draft, query: { ...draft.query, date } })}
            onEdit={() => go('search')}
            onPick={(flight, cabin) => {
              update((s) => releaseAll(s, holder));
              setDraft({
                ...draft,
                flight,
                cabin,
                passengers: draft.passengers.map((p) => ({ ...p, seat: '' })),
              });
              go('passengers');
            }}
          />
        ) : step === 'passengers' && draft?.flight && draft.cabin ? (
          <Passengers
            headingRef={headingRef}
            draft={draft}
            today={today}
            onBack={() => go('results')}
            onDone={(passengers) => {
              setDraft({ ...draft, passengers });
              go('seats');
            }}
          />
        ) : step === 'seats' && draft?.flight && draft.cabin ? (
          <Seats
            headingRef={headingRef}
            state={state}
            update={update}
            holder={holder}
            now={now}
            draft={draft}
            onChange={(passengers) => setDraft({ ...draft, passengers })}
            onBack={() => go('passengers')}
            onDone={() => go('review')}
          />
        ) : step === 'review' && draft?.flight && draft.cabin ? (
          <Review
            headingRef={headingRef}
            state={state}
            update={update}
            holder={holder}
            now={now}
            today={today}
            draft={draft}
            onBack={() => go('seats')}
            onBooked={(booking) => {
              setConfirmed(booking);
              setDraft(null);
              go('done');
            }}
          />
        ) : step === 'done' && confirmed ? (
          <Done
            headingRef={headingRef}
            booking={confirmed}
            persistent={persistent}
            onManage={() => {
              setManageRef({ pnr: confirmed.pnr, lastName: confirmed.passengers[0]!.lastName });
              setView('manage');
            }}
            onAgain={startOver}
          />
        ) : (
          <Search headingRef={headingRef} today={today} onSearch={() => startOver()} />
        )}
      </main>

      <footer className="footer">
        <p>
          Waypoint Air is fictional. Cities are real; flights, prices and seats are simulated and no
          payment is taken.
        </p>
        <p className="footer-key">
          built by <a href="https://github.com/guilyx">guilyx</a> ·{' '}
          <a href="https://github.com/guilyx/airplane-booking">source</a>
        </p>
      </footer>
    </div>
  );
}
