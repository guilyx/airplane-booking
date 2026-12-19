import { allSeats, capacity, findSeat, presoldSeats, type Cabin, type Seat } from './aircraft';
import { adultFare, priceBooking, refundFor, type PassengerType, type Price } from './fares';
import type { Flight } from './network';

/* ───────────────────────── state ───────────────────────── */

export interface Passenger {
  id: string;
  firstName: string;
  lastName: string;
  type: PassengerType;
  /** YYYY-MM-DD */
  birthDate: string;
  passport: string;
  seat: string;
}

export interface Booking {
  pnr: string;
  flightId: string;
  flight: Flight;
  cabin: Cabin;
  /** One adult's fare at booking time; children pay CHILD_RATE of it. */
  adultFare: number;
  passengers: Passenger[];
  price: Price;
  status: 'confirmed' | 'cancelled';
  createdAt: number;
  cancelledAt?: number;
  refund?: number;
}

export interface Hold {
  flightId: string;
  seat: string;
  holder: string;
  expiresAt: number;
}

export interface State {
  bookings: Booking[];
  holds: Hold[];
}

export const EMPTY_STATE: State = { bookings: [], holds: [] };

/** A seat is held for 10 minutes while someone fills in the booking. */
export const HOLD_MS = 10 * 60 * 1000;
export const MAX_PASSENGERS = 9;
/** Exit-row seats need a passenger able to help in an evacuation. */
export const EXIT_ROW_MIN_AGE = 15;

export type Result<T> = { ok: true; value: T; state: State } | { ok: false; error: string };

const fail = (error: string): { ok: false; error: string } => ({ ok: false, error });

/* ───────────────────────── availability ───────────────────────── */

function activeHolds(state: State, flightId: string, now: number): Hold[] {
  return state.holds.filter((h) => h.flightId === flightId && h.expiresAt > now);
}

function bookedSeats(state: State, flightId: string, exceptPnr?: string): Set<string> {
  const seats = new Set<string>();
  for (const b of state.bookings) {
    if (b.flightId !== flightId || b.status !== 'confirmed' || b.pnr === exceptPnr) continue;
    for (const p of b.passengers) seats.add(p.seat);
  }
  return seats;
}

export type SeatStatus = 'free' | 'taken' | 'held' | 'mine';

export interface SeatMapView {
  status: Map<string, SeatStatus>;
}

/**
 * Status of every seat for one viewer. `holder` sees their own holds as `mine`; `pnr` lets a traveller who is
 * changing seats see their own booked seats as `mine` instead of `taken`.
 */
export function seatStatus(
  state: State,
  flight: Flight,
  now: number,
  viewer: { holder?: string; pnr?: string } = {},
): Map<string, SeatStatus> {
  const presold = presoldSeats(flight.id, flight.aircraft);
  const booked = bookedSeats(state, flight.id, viewer.pnr);
  const own = new Set(
    viewer.pnr
      ? (state.bookings
          .find((b) => b.pnr === viewer.pnr && b.status === 'confirmed')
          ?.passengers.map((p) => p.seat) ?? [])
      : [],
  );
  const holds = activeHolds(state, flight.id, now);
  const result = new Map<string, SeatStatus>();
  for (const seat of allSeats(flight.aircraft)) {
    let s: SeatStatus = 'free';
    if (presold.has(seat.id) || booked.has(seat.id)) s = 'taken';
    const hold = holds.find((h) => h.seat === seat.id);
    if (hold) s = hold.holder === viewer.holder ? 'mine' : 'held';
    if (own.has(seat.id)) s = 'mine';
    result.set(seat.id, s);
  }
  return result;
}

/** Seats still sellable in a cabin. Holds by `holder` count as available to them. */
export function availableCount(
  state: State,
  flight: Flight,
  cabin: Cabin,
  now: number,
  holder?: string,
): number {
  const status = seatStatus(state, flight, now, { holder });
  return allSeats(flight.aircraft).filter(
    (s) => s.cabin === cabin && (status.get(s.id) === 'free' || status.get(s.id) === 'mine'),
  ).length;
}

export function loadFactor(state: State, flight: Flight, cabin: Cabin, now: number): number {
  const total = capacity(flight.aircraft, cabin);
  return total === 0 ? 1 : 1 - availableCount(state, flight, cabin, now) / total;
}

export interface CabinOffer {
  cabin: Cabin;
  fare: number;
  seatsLeft: number;
  /** Overbooking guard: false when the cabin can't take the whole party. */
  bookable: boolean;
}

export function offers(
  state: State,
  flight: Flight,
  party: number,
  now: number,
  today: string,
): CabinOffer[] {
  const cabins = [...new Set(allSeats(flight.aircraft).map((s) => s.cabin))];
  return cabins.map((cabin) => {
    const seatsLeft = availableCount(state, flight, cabin, now);
    return {
      cabin,
      fare: adultFare(flight, cabin, loadFactor(state, flight, cabin, now), today),
      seatsLeft,
      bookable: seatsLeft >= party,
    };
  });
}

/* ───────────────────────── holds ───────────────────────── */

/** Hold one seat for `holder`. Expired holds are dropped along the way. */
export function holdSeat(
  state: State,
  flight: Flight,
  seatId: string,
  holder: string,
  now: number,
): Result<Hold> {
  const seat = findSeat(flight.aircraft, seatId);
  if (!seat) return fail(`Seat ${seatId} doesn't exist on this aircraft.`);
  const status = seatStatus(state, flight, now, { holder }).get(seatId);
  if (status === 'taken') return fail(`Seat ${seatId} is already taken.`);
  if (status === 'held')
    return fail(`Someone else is holding seat ${seatId} right now. Try another one.`);
  const hold: Hold = { flightId: flight.id, seat: seatId, holder, expiresAt: now + HOLD_MS };
  const holds = state.holds.filter(
    (h) => h.expiresAt > now && !(h.flightId === flight.id && h.seat === seatId),
  );
  return { ok: true, value: hold, state: { ...state, holds: [...holds, hold] } };
}

export function releaseSeat(state: State, flightId: string, seatId: string, holder: string): State {
  return {
    ...state,
    holds: state.holds.filter(
      (h) => !(h.flightId === flightId && h.seat === seatId && h.holder === holder),
    ),
  };
}

export function releaseAll(state: State, holder: string): State {
  return { ...state, holds: state.holds.filter((h) => h.holder !== holder) };
}

/* ───────────────────────── validation ───────────────────────── */

const NAME = /^[\p{L}][\p{L}\p{M}' -]{0,39}$/u;
const PASSPORT = /^[A-Z0-9]{6,9}$/;

export function normalisePassport(raw: string): string {
  return raw.replace(/\s+/g, '').toUpperCase();
}

/** Age in whole years on `onDate` (both YYYY-MM-DD). */
export function ageOn(birthDate: string, onDate: string): number {
  const [by, bm, bd] = birthDate.split('-').map(Number) as [number, number, number];
  const [y, m, d] = onDate.split('-').map(Number) as [number, number, number];
  return y - by - (m < bm || (m === bm && d < bd) ? 1 : 0);
}

function isRealDate(date: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) return false;
  const t = new Date(`${date}T00:00:00Z`);
  return !Number.isNaN(t.getTime()) && t.toISOString().slice(0, 10) === date;
}

export type PassengerDraft = Omit<Passenger, 'id' | 'seat'>;

/** Field errors for one passenger, keyed by field. Empty object means valid. */
export function validatePassenger(
  p: PassengerDraft,
  travelDate: string,
  today: string,
): Partial<Record<keyof PassengerDraft, string>> {
  const errors: Partial<Record<keyof PassengerDraft, string>> = {};
  if (!NAME.test(p.firstName.trim()))
    errors.firstName = 'Use letters, spaces, hyphens or apostrophes (max 40).';
  if (!NAME.test(p.lastName.trim()))
    errors.lastName = 'Use letters, spaces, hyphens or apostrophes (max 40).';
  if (!PASSPORT.test(normalisePassport(p.passport)))
    errors.passport = '6–9 letters or digits, as printed on the passport.';
  if (!isRealDate(p.birthDate) || p.birthDate > today) {
    errors.birthDate = 'Enter a real date in the past.';
  } else {
    const age = ageOn(p.birthDate, travelDate);
    if (age < 2) errors.birthDate = 'Infants under 2 can’t be booked online yet.';
    else if (p.type === 'child' && age >= 12)
      errors.birthDate = 'Children are 2–11 on the day of travel. Book as an adult.';
    else if (p.type === 'adult' && age < 12)
      errors.birthDate = 'Adults are 12 or over on the day of travel. Book as a child.';
  }
  return errors;
}

/* ───────────────────────── seat rules ───────────────────────── */

/** Why `passenger` can't sit in `seat`, or null when they can. */
export function seatRuleError(
  seat: Seat,
  cabin: Cabin,
  birthDate: string,
  travelDate: string,
): string | null {
  if (seat.cabin !== cabin) return `Seat ${seat.id} is in another cabin.`;
  if (seat.exit && isRealDate(birthDate) && ageOn(birthDate, travelDate) < EXIT_ROW_MIN_AGE)
    return `Exit-row seats need a passenger aged ${EXIT_ROW_MIN_AGE} or over.`;
  return null;
}

/* ───────────────────────── PNR ───────────────────────── */

/** No 0/O or 1/I: a PNR gets read out over the phone. */
export const PNR_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

export function generatePnr(existing: Iterable<string>, rand: () => number = Math.random): string {
  const taken = new Set(existing);
  for (let attempt = 0; attempt < 1000; attempt++) {
    let pnr = '';
    for (let i = 0; i < 6; i++) pnr += PNR_ALPHABET[Math.floor(rand() * PNR_ALPHABET.length)];
    // At least one letter, so it never reads as a number.
    if (/[A-Z]/.test(pnr) && !taken.has(pnr)) return pnr;
  }
  throw new Error('Could not generate a unique booking reference.');
}

/* ───────────────────────── booking ───────────────────────── */

export interface BookingRequest {
  flight: Flight;
  cabin: Cabin;
  passengers: (PassengerDraft & { seat: string })[];
  holder: string;
  now: number;
  today: string;
  rand?: () => number;
}

export function createBooking(state: State, req: BookingRequest): Result<Booking> {
  const { flight, cabin, passengers, holder, now, today } = req;
  if (passengers.length === 0) return fail('Add at least one passenger.');
  if (passengers.length > MAX_PASSENGERS)
    return fail(`Book at most ${MAX_PASSENGERS} passengers at a time.`);
  if (flight.date < today) return fail('This flight has already left.');
  if (!passengers.some((p) => p.type === 'adult'))
    return fail('Children need at least one adult on the same booking.');

  // Overbooking guard: the cabin must hold the whole party.
  const left = availableCount(state, flight, cabin, now, holder);
  if (left < passengers.length)
    return fail(`Only ${left} seat${left === 1 ? '' : 's'} left in this cabin.`);

  const status = seatStatus(state, flight, now, { holder });
  const seen = new Set<string>();
  const passports = new Set<string>();
  // The 2020 program refused a passport already used on a flight; keep that rule, per flight.
  const passportsOnFlight = new Set(
    state.bookings
      .filter((b) => b.flightId === flight.id && b.status === 'confirmed')
      .flatMap((b) => b.passengers.map((p) => p.passport)),
  );
  const seats: Seat[] = [];

  for (const [i, p] of passengers.entries()) {
    const who = `Passenger ${i + 1}`;
    const errors = validatePassenger(p, flight.date, today);
    const first = Object.values(errors)[0];
    if (first) return fail(`${who}: ${first}`);
    const passport = normalisePassport(p.passport);
    if (passports.has(passport)) return fail(`${who}: two passengers share passport ${passport}.`);
    if (passportsOnFlight.has(passport))
      return fail(`${who}: passport ${passport} is already booked on this flight.`);
    passports.add(passport);

    const seat = findSeat(flight.aircraft, p.seat);
    if (!seat) return fail(`${who}: pick a seat.`);
    if (seen.has(seat.id))
      return fail(`${who}: seat ${seat.id} is already assigned to someone in this booking.`);
    seen.add(seat.id);
    const rule = seatRuleError(seat, cabin, p.birthDate, flight.date);
    if (rule) return fail(`${who}: ${rule}`);
    const s = status.get(seat.id);
    if (s === 'taken' || s === 'held')
      return fail(`${who}: seat ${seat.id} was just taken. Pick another.`);
    seats.push(seat);
  }

  const fare = adultFare(flight, cabin, loadFactor(state, flight, cabin, now), today);
  const price = priceBooking(
    flight,
    cabin,
    fare,
    passengers.map((p, i) => ({ type: p.type, seat: seats[i] })),
  );
  const pnr = generatePnr(
    state.bookings.map((b) => b.pnr),
    req.rand,
  );
  const booking: Booking = {
    pnr,
    flightId: flight.id,
    flight,
    cabin,
    adultFare: fare,
    passengers: passengers.map((p, i) => ({
      id: `${pnr}-${i + 1}`,
      firstName: p.firstName.trim(),
      lastName: p.lastName.trim(),
      type: p.type,
      birthDate: p.birthDate,
      passport: normalisePassport(p.passport),
      seat: seats[i]!.id,
    })),
    price,
    status: 'confirmed',
    createdAt: now,
  };
  const next = releaseAll(state, holder);
  return { ok: true, value: booking, state: { ...next, bookings: [...next.bookings, booking] } };
}

/* ───────────────────────── manage ───────────────────────── */

function fold(text: string): string {
  return text.normalize('NFD').replace(/\p{M}/gu, '').trim().toLowerCase();
}

/** Find a booking by reference and any passenger's last name (case and accents ignored). */
export function findBooking(state: State, pnr: string, lastName: string): Booking | undefined {
  const ref = pnr.trim().toUpperCase();
  const name = fold(lastName);
  if (!ref || !name) return undefined;
  return state.bookings.find(
    (b) => b.pnr === ref && b.passengers.some((p) => fold(p.lastName) === name),
  );
}

function replaceBooking(state: State, booking: Booking): State {
  return { ...state, bookings: state.bookings.map((b) => (b.pnr === booking.pnr ? booking : b)) };
}

export function changeSeat(
  state: State,
  pnr: string,
  passengerId: string,
  seatId: string,
  now: number,
): Result<Booking> {
  const booking = state.bookings.find((b) => b.pnr === pnr);
  if (!booking) return fail('Booking not found.');
  if (booking.status !== 'confirmed') return fail('This booking is cancelled.');
  const passenger = booking.passengers.find((p) => p.id === passengerId);
  if (!passenger) return fail('Passenger not found on this booking.');
  if (passenger.seat === seatId) return { ok: true, value: booking, state };
  const seat = findSeat(booking.flight.aircraft, seatId);
  if (!seat) return fail(`Seat ${seatId} doesn't exist on this aircraft.`);
  const rule = seatRuleError(seat, booking.cabin, passenger.birthDate, booking.flight.date);
  if (rule) return fail(rule);
  if (booking.passengers.some((p) => p.seat === seatId))
    return fail(`Seat ${seatId} is already on this booking.`);
  const status = seatStatus(state, booking.flight, now, { pnr }).get(seatId);
  if (status === 'taken' || status === 'held') return fail(`Seat ${seatId} is taken.`);

  const passengers = booking.passengers.map((p) =>
    p.id === passengerId ? { ...p, seat: seatId } : p,
  );
  // Re-price seats only: the fare was fixed at booking time.
  const price = priceBooking(
    booking.flight,
    booking.cabin,
    booking.adultFare,
    passengers.map((p) => ({ type: p.type, seat: findSeat(booking.flight.aircraft, p.seat) })),
  );
  const updated: Booking = { ...booking, passengers, price };
  return { ok: true, value: updated, state: replaceBooking(state, updated) };
}

export function cancelBooking(state: State, pnr: string, now: number): Result<Booking> {
  const booking = state.bookings.find((b) => b.pnr === pnr);
  if (!booking) return fail('Booking not found.');
  if (booking.status === 'cancelled') return fail('This booking is already cancelled.');
  const updated: Booking = {
    ...booking,
    status: 'cancelled',
    cancelledAt: now,
    refund: refundFor(booking.cabin, booking.price),
  };
  return { ok: true, value: updated, state: replaceBooking(state, updated) };
}

/** Confirmed passengers on a flight, alphabetised by last then first name (the original brief's linked list). */
export function manifest(state: State, flightId: string): Passenger[] {
  return state.bookings
    .filter((b) => b.flightId === flightId && b.status === 'confirmed')
    .flatMap((b) => b.passengers)
    .sort((a, b) => a.lastName.localeCompare(b.lastName) || a.firstName.localeCompare(b.firstName));
}

/* ───────────────────────── boarding ───────────────────────── */

export interface BoardingInfo {
  gate: string;
  boardingTime: number;
  group: number;
}

export function boardingInfo(booking: Booking, seatId: string): BoardingInfo {
  const seat = findSeat(booking.flight.aircraft, seatId);
  const h = [...booking.flightId].reduce((a, c) => (a * 31 + c.charCodeAt(0)) >>> 0, 7);
  const gate = `${'ABC'[h % 3]}${(h % 38) + 1}`;
  const lead = booking.flight.aircraft === 'widebody' ? 50 : 40;
  const boardingTime = (booking.flight.departs - lead + 1440) % 1440;
  let group = 5;
  if (booking.cabin === 'business') group = 1;
  else if (booking.cabin === 'premium') group = 2;
  else if (seat?.position === 'window') group = 3;
  else if (seat?.position === 'middle') group = 4;
  return { gate, boardingTime, group };
}
