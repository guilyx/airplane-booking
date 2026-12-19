import { describe, expect, it } from 'vitest';
import { allSeats, capacity, findSeat, presoldSeats, seatRows } from './aircraft';
import {
  EMPTY_STATE,
  HOLD_MS,
  ageOn,
  availableCount,
  boardingInfo,
  cancelBooking,
  changeSeat,
  createBooking,
  findBooking,
  generatePnr,
  holdSeat,
  manifest,
  offers,
  PNR_ALPHABET,
  seatStatus,
  validatePassenger,
  type BookingRequest,
  type State,
} from './booking';
import {
  advanceMultiplier,
  adultFare,
  daysBetween,
  demandMultiplier,
  priceBooking,
  refundFor,
  seatFee,
  taxesPerPassenger,
} from './fares';
import {
  airport,
  blockMinutes,
  destinationsFrom,
  distanceKm,
  flightById,
  isRoute,
  schedule,
} from './network';
import { clock, duration, addDays } from './format';
import { LocalStore, MemoryStore } from './store';
import { seeded } from './rng';

const TODAY = '2026-12-19';
const DATE = '2027-01-20';
const NOW = Date.parse('2026-12-19T09:00:00Z');

function flight(from = 'LHR', to = 'JFK', date = DATE) {
  const f = schedule(from, to, date)[0];
  if (!f) throw new Error('no flight');
  return f;
}

function freeSeats(state: State, f = flight(), cabin = 'economy' as const) {
  const status = seatStatus(state, f, NOW);
  return allSeats(f.aircraft).filter(
    (s) => s.cabin === cabin && status.get(s.id) === 'free' && !s.exit && !s.extraLegroom,
  );
}

const adult = (over: Partial<BookingRequest['passengers'][number]> = {}) => ({
  firstName: 'Ada',
  lastName: 'Lovelace',
  type: 'adult' as const,
  birthDate: '1990-05-10',
  passport: 'X1234567',
  seat: '',
  ...over,
});

function book(state: State, passengers: BookingRequest['passengers'], f = flight(), seed = 1) {
  return createBooking(state, {
    flight: f,
    cabin: 'economy',
    passengers,
    holder: 'me',
    now: NOW,
    today: TODAY,
    rand: seeded(seed),
  });
}

describe('network', () => {
  it('computes great-circle distances', () => {
    expect(distanceKm(airport('LHR'), airport('JFK'))).toBeGreaterThan(5500);
    expect(distanceKm(airport('LHR'), airport('JFK'))).toBeLessThan(5600);
    expect(distanceKm(airport('DXB'), airport('DXB'))).toBe(0);
  });

  it('only schedules real routes, in both directions', () => {
    expect(isRoute('JFK', 'LHR')).toBe(true);
    expect(schedule('LIS', 'HND', DATE)).toEqual([]);
    expect(schedule('LHR', 'LHR', DATE)).toEqual([]);
    expect(destinationsFrom('DXB').map((a) => a.code)).toHaveLength(6);
  });

  it('is deterministic and gives each flight a unique number', () => {
    expect(schedule('DXB', 'CDG', DATE)).toEqual(schedule('DXB', 'CDG', DATE));
    const numbers = new Set<string>();
    for (const a of ['DXB', 'CDG', 'LHR', 'HND', 'JFK', 'LIS', 'SIN'])
      for (const d of destinationsFrom(a))
        for (const f of schedule(a, d.code, DATE)) numbers.add(f.number);
    const total = ['DXB', 'CDG', 'LHR', 'HND', 'JFK', 'LIS', 'SIN'].flatMap((a) =>
      destinationsFrom(a).flatMap((d) => schedule(a, d.code, DATE)),
    ).length;
    expect(numbers.size).toBe(total);
  });

  it('finds a flight again from its id', () => {
    const f = flight('HND', 'SIN');
    expect(flightById(f.id)).toEqual(f);
    expect(flightById('WP999-2027-01-01')).toBeUndefined();
    expect(flightById('nonsense')).toBeUndefined();
  });

  it('handles time zones and day changes', () => {
    // Eastbound overnight: London → Dubai lands the next local day for late departures.
    for (const f of schedule('LHR', 'DXB', DATE)) {
      const utcDep = f.departs - 0 * 60;
      const utcArr = f.arrives + f.dayOffset * 1440 - 4 * 60;
      expect(utcArr - utcDep).toBe(f.durationMin);
    }
    // Westbound: Tokyo → Singapore.
    for (const f of schedule('HND', 'SIN', DATE)) {
      expect(f.arrives + f.dayOffset * 1440 - 8 * 60 - (f.departs - 9 * 60)).toBe(f.durationMin);
    }
    expect(blockMinutes(820)).toBe(95);
  });

  it('flies the widebody on long sectors', () => {
    expect(flight('LHR', 'JFK').aircraft).toBe('widebody');
    expect(flight('LHR', 'LIS').aircraft).toBe('narrowbody');
  });
});

describe('aircraft', () => {
  it('lays out cabins with the right counts', () => {
    expect(capacity('narrowbody', 'business')).toBe(16);
    expect(capacity('narrowbody', 'economy')).toBe(156);
    expect(capacity('narrowbody', 'premium')).toBe(0);
    expect(allSeats('widebody')).toHaveLength(28 + 42 + 261);
  });

  it('knows windows, aisles and middles', () => {
    expect(findSeat('narrowbody', '10A')?.position).toBe('window');
    expect(findSeat('narrowbody', '10B')?.position).toBe('middle');
    expect(findSeat('narrowbody', '10C')?.position).toBe('aisle');
    expect(findSeat('narrowbody', '10D')?.position).toBe('aisle');
    expect(findSeat('widebody', '30E')?.position).toBe('middle');
    expect(findSeat('widebody', '30F')?.position).toBe('aisle');
    expect(findSeat('widebody', '3A')?.position).toBe('window');
  });

  it('marks exit rows and puts aisles in the rows', () => {
    expect(findSeat('narrowbody', '12A')?.exit).toBe(true);
    expect(findSeat('narrowbody', '7A')?.extraLegroom).toBe(true);
    const row = seatRows('narrowbody').find((r) => r.row === 10)!;
    expect(row.cells.map((c) => c?.letter ?? '|').join('')).toBe('ABC|DEF');
  });

  it('pre-sells a stable share of seats', () => {
    const a = presoldSeats('WP100-2027-01-20', 'widebody');
    expect(presoldSeats('WP100-2027-01-20', 'widebody')).toEqual(a);
    expect(a.size).toBeGreaterThan(331 * 0.2);
    expect(a.size).toBeLessThan(331 * 0.95);
  });
});

describe('fares', () => {
  it('scales with how late you book and how full the cabin is', () => {
    expect(advanceMultiplier(1)).toBeGreaterThan(advanceMultiplier(5));
    expect(advanceMultiplier(5)).toBeGreaterThan(advanceMultiplier(30));
    expect(demandMultiplier(0.3)).toBe(1);
    expect(demandMultiplier(1)).toBeCloseTo(1.6);
    expect(daysBetween('2026-12-30', '2027-01-02')).toBe(3);
  });

  it('orders cabins by price', () => {
    const f = flight();
    const e = adultFare(f, 'economy', 0.5, TODAY);
    const p = adultFare(f, 'premium', 0.5, TODAY);
    const b = adultFare(f, 'business', 0.5, TODAY);
    expect(e).toBeLessThan(p);
    expect(p).toBeLessThan(b);
  });

  it('prices children, taxes and seats', () => {
    const f = flight();
    const legroom = findSeat(f.aircraft, '21A')!;
    const price = priceBooking(f, 'economy', 400, [
      { type: 'adult', seat: legroom },
      { type: 'child', seat: findSeat(f.aircraft, '30A') },
    ]);
    expect(price.fare).toBe(400 + 300);
    expect(price.taxes).toBe(2 * taxesPerPassenger(f));
    expect(price.seats).toBe(45);
    expect(price.total).toBe(price.fare + price.taxes + price.seats);
    expect(price.lines.reduce((s, l) => s + l.amount, 0)).toBe(price.total);
  });

  it('charges for legroom only outside business', () => {
    expect(seatFee(findSeat('widebody', '1A')!)).toBe(0);
    expect(seatFee(findSeat('widebody', '11A')!)).toBe(35);
    expect(seatFee(findSeat('widebody', '30A')!)).toBe(0);
  });

  it('refunds taxes always and a cabin-dependent share of the fare', () => {
    const price = { fare: 1000, taxes: 100, seats: 45, total: 1145, lines: [] };
    expect(refundFor('economy', price)).toBe(600);
    expect(refundFor('business', price)).toBe(1100);
  });
});

describe('validation', () => {
  it('accepts a normal adult and accented names', () => {
    expect(
      validatePassenger({ ...adult(), firstName: 'Zoë', lastName: "O'Brien-Núñez" }, DATE, TODAY),
    ).toEqual({});
  });

  it('rejects bad names, passports and dates', () => {
    const e = validatePassenger(
      { ...adult(), firstName: '', lastName: 'R2D2', passport: 'ab', birthDate: '1990-02-30' },
      DATE,
      TODAY,
    );
    expect(Object.keys(e).sort()).toEqual(['birthDate', 'firstName', 'lastName', 'passport']);
  });

  it('checks age against the passenger type on the day of travel', () => {
    expect(
      validatePassenger({ ...adult(), birthDate: '2018-01-01' }, DATE, TODAY).birthDate,
    ).toMatch(/child/);
    expect(
      validatePassenger({ ...adult(), type: 'child', birthDate: '2018-01-01' }, DATE, TODAY),
    ).toEqual({});
    expect(
      validatePassenger({ ...adult(), type: 'child', birthDate: '2026-01-01' }, DATE, TODAY)
        .birthDate,
    ).toMatch(/Infants/);
    expect(
      validatePassenger({ ...adult(), birthDate: '2030-01-01' }, DATE, TODAY).birthDate,
    ).toBeTruthy();
    expect(ageOn('2000-01-21', '2027-01-20')).toBe(26);
    expect(ageOn('2000-01-20', '2027-01-20')).toBe(27);
  });
});

describe('PNR', () => {
  it('uses an unambiguous alphabet and never repeats', () => {
    const rand = seeded(42);
    const seen = new Set<string>();
    for (let i = 0; i < 500; i++) {
      const pnr = generatePnr(seen, rand);
      expect(pnr).toMatch(new RegExp(`^[${PNR_ALPHABET}]{6}$`));
      expect(pnr).toMatch(/[A-Z]/);
      expect(seen.has(pnr)).toBe(false);
      seen.add(pnr);
    }
  });

  it('retries on collision', () => {
    const first = generatePnr([], seeded(7));
    expect(generatePnr([first], seeded(7))).not.toBe(first);
  });
});

describe('booking', () => {
  it('books, prices and releases holds', () => {
    const seat = freeSeats(EMPTY_STATE)[0]!.id;
    const held = holdSeat(EMPTY_STATE, flight(), seat, 'me', NOW);
    expect(held.ok).toBe(true);
    if (!held.ok) return;
    const res = book(held.state, [adult({ seat })]);
    expect(res.ok).toBe(true);
    if (!res.ok) return;
    expect(res.value.pnr).toHaveLength(6);
    expect(res.value.passengers[0]!.passport).toBe('X1234567');
    expect(res.state.holds).toHaveLength(0);
    expect(seatStatus(res.state, flight(), NOW).get(seat)).toBe('taken');
  });

  it('refuses a seat taken by another booking or pre-sold', () => {
    const f = flight();
    const presold = [...presoldSeats(f.id, f.aircraft)].find(
      (id) => findSeat(f.aircraft, id)!.cabin === 'economy',
    )!;
    const r1 = book(EMPTY_STATE, [adult({ seat: presold })]);
    expect(r1.ok).toBe(false);

    const seat = freeSeats(EMPTY_STATE)[0]!.id;
    const first = book(EMPTY_STATE, [adult({ seat })]);
    if (!first.ok) throw new Error(first.error);
    const second = book(first.state, [adult({ seat, passport: 'Y7654321' })], flight(), 2);
    expect(second.ok).toBe(false);
  });

  it('refuses duplicate seats and passports within a booking', () => {
    const [a, b] = freeSeats(EMPTY_STATE);
    expect(
      book(EMPTY_STATE, [adult({ seat: a!.id }), adult({ seat: a!.id, passport: 'Z1111111' })]).ok,
    ).toBe(false);
    const dup = book(EMPTY_STATE, [adult({ seat: a!.id }), adult({ seat: b!.id })]);
    expect(dup.ok).toBe(false);
    if (!dup.ok) expect(dup.error).toMatch(/passport/);
  });

  it('refuses the same passport twice on one flight (rule from the 2020 version)', () => {
    const [a, b] = freeSeats(EMPTY_STATE);
    const first = book(EMPTY_STATE, [adult({ seat: a!.id })]);
    if (!first.ok) throw new Error(first.error);
    const again = book(first.state, [adult({ seat: b!.id })], flight(), 3);
    expect(again.ok).toBe(false);
    if (!again.ok) expect(again.error).toMatch(/already booked on this flight/);
  });

  it('needs an adult, and keeps children out of exit rows', () => {
    const f = flight();
    const seat = freeSeats(EMPTY_STATE)[0]!.id;
    const kid = {
      ...adult({ seat, type: 'child', birthDate: '2018-03-03', passport: 'C1234567' }),
    };
    expect(book(EMPTY_STATE, [kid]).ok).toBe(false);
    const status = seatStatus(EMPTY_STATE, f, NOW);
    const exit = allSeats(f.aircraft).find((s) => s.exit && status.get(s.id) === 'free')!;
    const res = book(EMPTY_STATE, [
      adult({ seat: freeSeats(EMPTY_STATE)[1]!.id }),
      { ...kid, seat: exit.id },
    ]);
    expect(res.ok).toBe(false);
    if (!res.ok) expect(res.error).toMatch(/Exit-row/);
  });

  it('guards against overbooking a cabin', () => {
    const f = flight('LHR', 'LIS');
    // Fill business on the narrowbody, then ask for one more seat than is left.
    const left = availableCount(EMPTY_STATE, f, 'business', NOW);
    const offer = offers(EMPTY_STATE, f, left + 1, NOW, TODAY).find((o) => o.cabin === 'business')!;
    expect(offer.bookable).toBe(false);
    expect(
      offers(EMPTY_STATE, f, left, NOW, TODAY).find((o) => o.cabin === 'business')!.bookable,
    ).toBe(true);
    const status = seatStatus(EMPTY_STATE, f, NOW);
    const free = allSeats(f.aircraft).filter(
      (s) => s.cabin === 'business' && status.get(s.id) === 'free',
    );
    const party = Array.from({ length: left + 1 }, (_, i) =>
      adult({ seat: free[i]?.id ?? '1A', passport: `P${String(i).padStart(7, '0')}` }),
    );
    if (party.length <= 9) {
      const res = createBooking(EMPTY_STATE, {
        flight: f,
        cabin: 'business',
        passengers: party,
        holder: 'me',
        now: NOW,
        today: TODAY,
      });
      expect(res.ok).toBe(false);
      if (!res.ok) expect(res.error).toMatch(/left in this cabin/);
    }
  });

  it('refuses flights in the past and more than 9 passengers', () => {
    const past = flight('LHR', 'JFK', '2026-12-01');
    expect(
      createBooking(EMPTY_STATE, {
        flight: past,
        cabin: 'economy',
        passengers: [adult({ seat: '30A' })],
        holder: 'me',
        now: NOW,
        today: TODAY,
      }).ok,
    ).toBe(false);
    const ten = Array.from({ length: 10 }, (_, i) =>
      adult({ seat: `${30 + i}A`, passport: `Q${i}234567` }),
    );
    expect(book(EMPTY_STATE, ten).ok).toBe(false);
  });
});

describe('holds', () => {
  it('blocks other people until the hold expires', () => {
    const f = flight();
    const seat = freeSeats(EMPTY_STATE)[0]!.id;
    const mine = holdSeat(EMPTY_STATE, f, seat, 'alice', NOW);
    if (!mine.ok) throw new Error(mine.error);
    expect(seatStatus(mine.state, f, NOW, { holder: 'alice' }).get(seat)).toBe('mine');
    expect(seatStatus(mine.state, f, NOW, { holder: 'bob' }).get(seat)).toBe('held');
    expect(holdSeat(mine.state, f, seat, 'bob', NOW).ok).toBe(false);
    expect(holdSeat(mine.state, f, seat, 'bob', NOW + HOLD_MS + 1).ok).toBe(true);
    const booked = createBooking(mine.state, {
      flight: f,
      cabin: 'economy',
      passengers: [adult({ seat })],
      holder: 'bob',
      now: NOW,
      today: TODAY,
    });
    expect(booked.ok).toBe(false);
  });

  it('refuses a seat that does not exist', () => {
    expect(holdSeat(EMPTY_STATE, flight(), '99Z', 'me', NOW).ok).toBe(false);
  });
});

describe('manage booking', () => {
  function booked() {
    const [a, b] = freeSeats(EMPTY_STATE);
    const res = book(EMPTY_STATE, [
      adult({ seat: a!.id, lastName: 'Núñez' }),
      adult({ seat: b!.id, firstName: 'Bo', lastName: 'Adams', passport: 'B7654321' }),
    ]);
    if (!res.ok) throw new Error(res.error);
    return res;
  }

  it('finds by reference and any last name, ignoring case and accents', () => {
    const { value, state } = booked();
    expect(findBooking(state, value.pnr.toLowerCase(), 'nunez')?.pnr).toBe(value.pnr);
    expect(findBooking(state, ` ${value.pnr} `, 'ADAMS')?.pnr).toBe(value.pnr);
    expect(findBooking(state, value.pnr, 'Smith')).toBeUndefined();
    expect(findBooking(state, '', '')).toBeUndefined();
  });

  it('changes a seat and re-prices only the seats', () => {
    const { value, state } = booked();
    const f = value.flight;
    const status = seatStatus(state, f, NOW);
    const legroom = allSeats(f.aircraft).find(
      (s) => s.cabin === 'economy' && s.extraLegroom && status.get(s.id) === 'free',
    )!;
    const res = changeSeat(state, value.pnr, value.passengers[0]!.id, legroom.id, NOW);
    if (!res.ok) throw new Error(res.error);
    expect(res.value.passengers[0]!.seat).toBe(legroom.id);
    expect(res.value.price.fare).toBe(value.price.fare);
    expect(res.value.price.total).toBe(value.price.total + seatFee(legroom));
    // The old seat is free again; the new one is taken for everyone else.
    expect(seatStatus(res.state, f, NOW).get(value.passengers[0]!.seat)).toBe('free');
    expect(seatStatus(res.state, f, NOW).get(legroom.id)).toBe('taken');
  });

  it('refuses a seat already on the booking, a business seat, or a taken one', () => {
    const { value, state } = booked();
    expect(
      changeSeat(state, value.pnr, value.passengers[0]!.id, value.passengers[1]!.seat, NOW).ok,
    ).toBe(false);
    expect(changeSeat(state, value.pnr, value.passengers[0]!.id, '1A', NOW).ok).toBe(false);
    const f = value.flight;
    const presold = [...presoldSeats(f.id, f.aircraft)].find(
      (id) => findSeat(f.aircraft, id)!.cabin === 'economy',
    )!;
    expect(changeSeat(state, value.pnr, value.passengers[0]!.id, presold, NOW).ok).toBe(false);
  });

  it('cancels once, frees the seats and records the refund', () => {
    const { value, state } = booked();
    const res = cancelBooking(state, value.pnr, NOW);
    if (!res.ok) throw new Error(res.error);
    expect(res.value.status).toBe('cancelled');
    expect(res.value.refund).toBe(refundFor('economy', value.price));
    expect(seatStatus(res.state, value.flight, NOW).get(value.passengers[0]!.seat)).toBe('free');
    expect(cancelBooking(res.state, value.pnr, NOW).ok).toBe(false);
    expect(changeSeat(res.state, value.pnr, value.passengers[0]!.id, '40A', NOW).ok).toBe(false);
  });

  it('lists the manifest alphabetically', () => {
    const { value, state } = booked();
    expect(manifest(state, value.flightId).map((p) => p.lastName)).toEqual(['Adams', 'Núñez']);
  });

  it('assigns boarding groups by cabin and seat', () => {
    const { value } = booked();
    const info = boardingInfo(value, value.passengers[0]!.seat);
    expect(info.gate).toMatch(/^[ABC]\d{1,2}$/);
    expect(info.group).toBeGreaterThanOrEqual(3);
    expect(boardingInfo({ ...value, cabin: 'business' }, '1A').group).toBe(1);
  });
});

describe('store', () => {
  it('round-trips through storage and survives broken storage', () => {
    const data = new Map<string, string>();
    const storage = {
      getItem: (k: string) => data.get(k) ?? null,
      setItem: (k: string, v: string) => void data.set(k, v),
    };
    const store = new LocalStore(storage);
    expect(store.persistent).toBe(true);
    const state: State = {
      bookings: [],
      holds: [{ flightId: 'x', seat: '1A', holder: 'h', expiresAt: 1 }],
    };
    store.save(state);
    expect(new LocalStore(storage).load()).toEqual(state);

    const throwing = {
      getItem: () => {
        throw new Error('denied');
      },
      setItem: () => {
        throw new Error('denied');
      },
    };
    const broken = new LocalStore(throwing);
    expect(broken.persistent).toBe(false);
    broken.save(state);
    expect(broken.load()).toEqual(state);
    expect(new LocalStore(undefined).load()).toEqual(EMPTY_STATE);

    data.set('waypoint-air:v1', '{not json');
    expect(new LocalStore(storage).load()).toEqual(EMPTY_STATE);
    expect(new MemoryStore().persistent).toBe(false);
  });
});

describe('format', () => {
  it('formats times and durations', () => {
    expect(clock(455)).toBe('07:35');
    expect(clock(-30)).toBe('23:30');
    expect(duration(455)).toBe('7h 35m');
    expect(duration(120)).toBe('2h');
    expect(addDays('2026-12-31', 1)).toBe('2027-01-01');
  });
});
