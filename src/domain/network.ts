import { seeded } from './rng';
import type { AircraftType } from './aircraft';

export interface Airport {
  code: string;
  city: string;
  name: string;
  lat: number;
  lon: number;
  /** Fixed UTC offset in hours. Daylight saving is ignored on purpose: this is a demo network. */
  utcOffset: number;
  /** Airport charges per passenger per departure or arrival, in euros. */
  charge: number;
}

/**
 * Waypoint Air is fictional. The cities are real; the airline, schedule and prices are not.
 * New York, Paris, London and Tokyo are the four destinations of the original 2020 program.
 */
export const AIRPORTS: readonly Airport[] = [
  {
    code: 'DXB',
    city: 'Dubai',
    name: 'Dubai International',
    lat: 25.253,
    lon: 55.364,
    utcOffset: 4,
    charge: 38,
  },
  {
    code: 'CDG',
    city: 'Paris',
    name: 'Charles de Gaulle',
    lat: 49.009,
    lon: 2.548,
    utcOffset: 1,
    charge: 52,
  },
  {
    code: 'LHR',
    city: 'London',
    name: 'Heathrow',
    lat: 51.47,
    lon: -0.454,
    utcOffset: 0,
    charge: 88,
  },
  {
    code: 'HND',
    city: 'Tokyo',
    name: 'Haneda',
    lat: 35.549,
    lon: 139.78,
    utcOffset: 9,
    charge: 41,
  },
  {
    code: 'JFK',
    city: 'New York',
    name: 'John F. Kennedy',
    lat: 40.641,
    lon: -73.778,
    utcOffset: -5,
    charge: 64,
  },
  {
    code: 'LIS',
    city: 'Lisbon',
    name: 'Humberto Delgado',
    lat: 38.774,
    lon: -9.134,
    utcOffset: 0,
    charge: 29,
  },
  {
    code: 'SIN',
    city: 'Singapore',
    name: 'Changi',
    lat: 1.364,
    lon: 103.991,
    utcOffset: 8,
    charge: 35,
  },
];

/** Undirected routes. Dubai is the hub; a few point-to-point links fill the gaps. */
const ROUTE_PAIRS: readonly (readonly [string, string])[] = [
  ['DXB', 'CDG'],
  ['DXB', 'LHR'],
  ['DXB', 'HND'],
  ['DXB', 'JFK'],
  ['DXB', 'LIS'],
  ['DXB', 'SIN'],
  ['CDG', 'JFK'],
  ['LHR', 'JFK'],
  ['CDG', 'LIS'],
  ['LHR', 'LIS'],
  ['HND', 'SIN'],
];

export function airport(code: string): Airport {
  const found = AIRPORTS.find((a) => a.code === code);
  if (!found) throw new Error(`Unknown airport ${code}`);
  return found;
}

export function isRoute(from: string, to: string): boolean {
  return ROUTE_PAIRS.some(([a, b]) => (a === from && b === to) || (a === to && b === from));
}

export function destinationsFrom(code: string): Airport[] {
  return ROUTE_PAIRS.flatMap(([a, b]) => (a === code ? [b] : b === code ? [a] : []))
    .map(airport)
    .sort((x, y) => x.city.localeCompare(y.city));
}

/** Great-circle distance in km (haversine). */
export function distanceKm(from: Airport, to: Airport): number {
  const rad = Math.PI / 180;
  const dLat = (to.lat - from.lat) * rad;
  const dLon = (to.lon - from.lon) * rad;
  const h =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(from.lat * rad) * Math.cos(to.lat * rad) * Math.sin(dLon / 2) ** 2;
  return Math.round(2 * 6371 * Math.asin(Math.sqrt(h)));
}

export interface Flight {
  /** e.g. WP104-2026-12-24 — unique per flight per day. */
  id: string;
  number: string;
  from: string;
  to: string;
  /** Departure date, local to the origin, YYYY-MM-DD. */
  date: string;
  /** Local departure time at the origin, minutes after midnight. */
  departs: number;
  /** Local arrival time at the destination, minutes after midnight of the arrival day. */
  arrives: number;
  /** Arrival day relative to the departure day (−1, 0, +1, +2). */
  dayOffset: number;
  durationMin: number;
  distanceKm: number;
  aircraft: AircraftType;
}

/** Long flights get the widebody; everything else flies the narrowbody. */
export function aircraftFor(km: number): AircraftType {
  return km >= 4000 ? 'widebody' : 'narrowbody';
}

/** Block time: cruise at ~820 km/h plus 35 minutes of taxi, climb and approach, rounded to 5 min. */
export function blockMinutes(km: number): number {
  return Math.round(((km / 820) * 60) / 5) * 5 + 35;
}

function flightsPerDay(km: number): number {
  if (km < 3000) return 3;
  if (km < 7000) return 2;
  return 1;
}

/** All Waypoint Air flights from → to on a date. Deterministic: the same inputs always give the same schedule. */
export function schedule(from: string, to: string, date: string): Flight[] {
  if (from === to || !isRoute(from, to)) return [];
  const a = airport(from);
  const b = airport(to);
  const km = distanceKm(a, b);
  const duration = blockMinutes(km);
  const count = flightsPerDay(km);
  // Flight numbers are unique per route and direction, stable across days: WP + 3 digits.
  const routeIndex = ROUTE_PAIRS.findIndex(
    ([x, y]) => (x === from && y === to) || (x === to && y === from),
  );
  const outbound = ROUTE_PAIRS[routeIndex]![0] === from;
  const base = 100 + routeIndex * 10;
  const flights: Flight[] = [];
  for (let i = 0; i < count; i++) {
    const rand = seeded(`${from}${to}${i}`);
    // Spread departures across the day: one slot per window, 06:00–23:00.
    const window = (17 * 60) / count;
    const departs = Math.round((6 * 60 + i * window + rand() * (window - 60)) / 5) * 5;
    const arrivalUtc = departs - a.utcOffset * 60 + duration;
    const arrivalLocal = arrivalUtc + b.utcOffset * 60;
    const dayOffset = Math.floor(arrivalLocal / 1440);
    const number = `WP${base + i * 2 + (outbound ? 0 : 1)}`;
    flights.push({
      id: `${number}-${date}`,
      number,
      from,
      to,
      date,
      departs,
      arrives: arrivalLocal - dayOffset * 1440,
      dayOffset,
      durationMin: duration,
      distanceKm: km,
      aircraft: aircraftFor(km),
    });
  }
  return flights;
}

/** Find a flight again from its id (bookings store the id, the schedule is recomputed). */
export function flightById(id: string): Flight | undefined {
  const match = /^(WP\d+)-(\d{4}-\d{2}-\d{2})$/.exec(id);
  if (!match) return undefined;
  const [, number, date] = match;
  for (const [a, b] of ROUTE_PAIRS) {
    for (const [from, to] of [
      [a, b],
      [b, a],
    ] as const) {
      const hit = schedule(from, to, date!).find((f) => f.number === number);
      if (hit) return hit;
    }
  }
  return undefined;
}
