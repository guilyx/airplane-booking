import { seeded } from './rng';

export type AircraftType = 'narrowbody' | 'widebody';
export type Cabin = 'economy' | 'premium' | 'business';
export type SeatPosition = 'window' | 'middle' | 'aisle';

export const CABINS: readonly Cabin[] = ['economy', 'premium', 'business'];
export const CABIN_LABEL: Record<Cabin, string> = {
  economy: 'Economy',
  premium: 'Premium economy',
  business: 'Business',
};

interface CabinSection {
  cabin: Cabin;
  firstRow: number;
  lastRow: number;
  /** Seat letters with `|` for each aisle, e.g. "ABC|DEF". */
  layout: string;
  exitRows: readonly number[];
  extraLegroomRows: readonly number[];
}

interface AircraftLayout {
  name: string;
  sections: readonly CabinSection[];
}

export const AIRCRAFT: Record<AircraftType, AircraftLayout> = {
  narrowbody: {
    name: 'Narrowbody · 172 seats',
    sections: [
      {
        cabin: 'business',
        firstRow: 1,
        lastRow: 4,
        layout: 'AC|DF',
        exitRows: [],
        extraLegroomRows: [],
      },
      {
        cabin: 'economy',
        firstRow: 7,
        lastRow: 32,
        layout: 'ABC|DEF',
        exitRows: [12, 13],
        extraLegroomRows: [7, 12, 13],
      },
    ],
  },
  widebody: {
    name: 'Widebody · 331 seats',
    sections: [
      {
        cabin: 'business',
        firstRow: 1,
        lastRow: 7,
        layout: 'A|DG|K',
        exitRows: [],
        extraLegroomRows: [],
      },
      {
        cabin: 'premium',
        firstRow: 11,
        lastRow: 16,
        layout: 'AC|DEG|HK',
        exitRows: [],
        extraLegroomRows: [11],
      },
      {
        cabin: 'economy',
        firstRow: 21,
        lastRow: 49,
        layout: 'ABC|DEF|HJK',
        exitRows: [21, 35],
        extraLegroomRows: [21, 35],
      },
    ],
  },
};

export interface Seat {
  id: string; // "14C"
  row: number;
  letter: string;
  cabin: Cabin;
  position: SeatPosition;
  exit: boolean;
  extraLegroom: boolean;
  /** Column index including aisle gaps, used to draw and to navigate the map. */
  column: number;
}

export interface SeatRow {
  row: number;
  cabin: Cabin;
  exit: boolean;
  /** Seats in column order; `null` marks an aisle. */
  cells: (Seat | null)[];
}

function positionOf(groups: string[], groupIndex: number, indexInGroup: number): SeatPosition {
  const group = groups[groupIndex]!;
  const outer =
    groupIndex === 0
      ? indexInGroup === 0
      : groupIndex === groups.length - 1 && indexInGroup === group.length - 1;
  if (outer) return 'window';
  const touchesAisle =
    (indexInGroup === 0 && groupIndex > 0) ||
    (indexInGroup === group.length - 1 && groupIndex < groups.length - 1);
  return touchesAisle ? 'aisle' : 'middle';
}

const rowCache = new Map<AircraftType, SeatRow[]>();

export function seatRows(type: AircraftType): SeatRow[] {
  const cached = rowCache.get(type);
  if (cached) return cached;
  const rows: SeatRow[] = [];
  for (const section of AIRCRAFT[type].sections) {
    const groups = section.layout.split('|');
    for (let row = section.firstRow; row <= section.lastRow; row++) {
      const exit = section.exitRows.includes(row);
      const cells: (Seat | null)[] = [];
      groups.forEach((group, g) => {
        if (g > 0) cells.push(null);
        [...group].forEach((letter, i) => {
          cells.push({
            id: `${row}${letter}`,
            row,
            letter,
            cabin: section.cabin,
            position: positionOf(groups, g, i),
            exit,
            extraLegroom: section.extraLegroomRows.includes(row),
            column: cells.length,
          });
        });
      });
      rows.push({ row, cabin: section.cabin, exit, cells });
    }
  }
  rowCache.set(type, rows);
  return rows;
}

export function allSeats(type: AircraftType): Seat[] {
  return seatRows(type).flatMap((r) => r.cells.filter((c): c is Seat => c !== null));
}

export function findSeat(type: AircraftType, id: string): Seat | undefined {
  return allSeats(type).find((s) => s.id === id);
}

export function cabinsOf(type: AircraftType): Cabin[] {
  return CABINS.filter((c) => AIRCRAFT[type].sections.some((s) => s.cabin === c));
}

export function capacity(type: AircraftType, cabin: Cabin): number {
  return allSeats(type).filter((s) => s.cabin === cabin).length;
}

/**
 * Seats already sold to other (simulated) travellers. Seeded by flight, so it never changes between visits:
 * 35–85% of each cabin, a little fuller close to the front.
 */
export function presoldSeats(flightId: string, type: AircraftType): Set<string> {
  const taken = new Set<string>();
  for (const cabin of cabinsOf(type)) {
    const rand = seeded(`${flightId}:${cabin}`);
    const load = 0.35 + rand() * 0.5;
    for (const seat of allSeats(type).filter((s) => s.cabin === cabin)) {
      const bias = seat.position === 'middle' ? -0.15 : seat.position === 'window' ? 0.08 : 0.04;
      if (rand() < load + bias) taken.add(seat.id);
    }
  }
  return taken;
}
