import type { Cabin, Seat } from './aircraft';
import { airport, type Flight } from './network';

export type PassengerType = 'adult' | 'child';

/** Base fare per cabin: a fixed part plus a per-km part, in euros. */
const BASE: Record<Cabin, { fixed: number; perKm: number }> = {
  economy: { fixed: 39, perKm: 0.058 },
  premium: { fixed: 89, perKm: 0.105 },
  business: { fixed: 189, perKm: 0.215 },
};

export const CHILD_RATE = 0.75;

/** Fare share refunded on cancellation. Taxes are always refunded, seat fees never are. */
export const REFUND_RATE: Record<Cabin, number> = { economy: 0.5, premium: 0.75, business: 1 };

/** Seat selection is free except for extra legroom in economy and premium. */
export function seatFee(seat: Seat): number {
  if (seat.cabin === 'business') return 0;
  if (seat.exit) return 45;
  if (seat.extraLegroom) return 35;
  return 0;
}

/** Whole days from `today` to the departure date (both YYYY-MM-DD). */
export function daysBetween(today: string, date: string): number {
  return Math.round(
    (Date.parse(`${date}T00:00:00Z`) - Date.parse(`${today}T00:00:00Z`)) / 86_400_000,
  );
}

/** Booking late costs more. */
export function advanceMultiplier(daysOut: number): number {
  if (daysOut < 3) return 1.35;
  if (daysOut < 7) return 1.2;
  if (daysOut < 21) return 1.05;
  return 1;
}

/** Fuller cabins cost more: flat to 50% load, then up to +60% when full. */
export function demandMultiplier(loadFactor: number): number {
  const lf = Math.min(1, Math.max(0, loadFactor));
  return 1 + Math.max(0, lf - 0.5) * 1.2;
}

/** One adult's fare for a cabin, whole euros. */
export function adultFare(flight: Flight, cabin: Cabin, loadFactor: number, today: string): number {
  const { fixed, perKm } = BASE[cabin];
  const raw =
    (fixed + perKm * flight.distanceKm) *
    demandMultiplier(loadFactor) *
    advanceMultiplier(daysBetween(today, flight.date));
  return Math.round(raw);
}

export function taxesPerPassenger(flight: Flight): number {
  return airport(flight.from).charge + airport(flight.to).charge;
}

export interface PriceLine {
  label: string;
  amount: number;
}

export interface Price {
  fare: number;
  taxes: number;
  seats: number;
  total: number;
  lines: PriceLine[];
}

export function priceBooking(
  flight: Flight,
  _cabin: Cabin,
  adultFareAmount: number,
  passengers: readonly { type: PassengerType; seat?: Seat | undefined }[],
): Price {
  const adults = passengers.filter((p) => p.type === 'adult').length;
  const children = passengers.length - adults;
  const childFare = Math.round(adultFareAmount * CHILD_RATE);
  const fare = adults * adultFareAmount + children * childFare;
  const taxes = passengers.length * taxesPerPassenger(flight);
  const seatLines = passengers.flatMap((p) => (p.seat && seatFee(p.seat) > 0 ? [p.seat] : []));
  const seats = seatLines.reduce((sum, s) => sum + seatFee(s), 0);
  const lines: PriceLine[] = [];
  if (adults) lines.push({ label: `${adults} × adult fare`, amount: adults * adultFareAmount });
  if (children)
    lines.push({ label: `${children} × child fare (−25%)`, amount: children * childFare });
  lines.push({ label: `Taxes and airport charges`, amount: taxes });
  for (const s of seatLines)
    lines.push({
      label: `Seat ${s.id} · ${s.exit ? 'exit row' : 'extra legroom'}`,
      amount: seatFee(s),
    });
  return { fare, taxes, seats, total: fare + taxes + seats, lines };
}

export function refundFor(cabin: Cabin, price: Price): number {
  return Math.round(price.fare * REFUND_RATE[cabin]) + price.taxes;
}
