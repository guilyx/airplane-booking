import { useMemo, useRef, useState, type KeyboardEvent } from 'react';
import { CABIN_LABEL, seatRows, type Cabin, type Seat } from '../domain/aircraft';
import type { SeatStatus } from '../domain/booking';
import { seatFee } from '../domain/fares';
import type { Flight } from '../domain/network';
import { money } from '../domain/format';

interface Props {
  flight: Flight;
  cabin: Cabin;
  status: Map<string, SeatStatus>;
  /** seat id → short tag drawn on the seat (passenger initials). */
  assigned: Map<string, string>;
  /** Reason a seat can't be picked for the active passenger, or null. */
  blockedReason: (seat: Seat) => string | null;
  onPick: (seat: Seat) => void;
  label: string;
}

const CELL = 30;
const SEAT = 24;
const AISLE = 18;
const SIDE = 34; // room for row numbers and exit markers
const TOP = 70; // nose

export function SeatMap({ flight, cabin, status, assigned, blockedReason, onPick, label }: Props) {
  // Only the booked cabin is drawn: seats in other cabins can't be picked, so they'd only be noise.
  const rows = useMemo(
    () => seatRows(flight.aircraft).filter((r) => r.cabin === cabin),
    [flight.aircraft, cabin],
  );
  const width = useMemo(
    () => Math.max(...rows.map((r) => r.cells.reduce((w, c) => w + (c ? CELL : AISLE), 0))),
    [rows],
  );

  // Lay out rows top to bottom, with a gap and a label before each new cabin.
  const layout = useMemo(() => {
    let y = TOP;
    let prev: Cabin | null = null;
    const placed: { row: (typeof rows)[number]; y: number; header: string | null; x0: number }[] =
      [];
    for (const row of rows) {
      let header: string | null = null;
      if (row.cabin !== prev) {
        header = `${CABIN_LABEL[row.cabin]} · rows ${rows[0]!.row}–${rows[rows.length - 1]!.row}`;
        y += 22;
      }
      if (row.exit) y += 8;
      const rowWidth = row.cells.reduce((w, c) => w + (c ? CELL : AISLE), 0);
      placed.push({ row, y, header, x0: SIDE + (width - rowWidth) / 2 });
      y += CELL + (row.exit ? 8 : 0);
      prev = row.cabin;
    }
    return { placed, height: y + 40 };
  }, [rows, width]);

  const selectable = useMemo(
    () => rows.flatMap((r) => r.cells.filter((c): c is Seat => !!c)),
    [rows],
  );
  const firstFocus =
    selectable.find((s) => assigned.has(s.id)) ??
    selectable.find((s) => status.get(s.id) === 'free') ??
    selectable[0];
  const [focusId, setFocusId] = useState<string | undefined>(firstFocus?.id);
  const refs = useRef(new Map<string, SVGGElement>());

  function move(seat: Seat, dRow: number, dCol: number) {
    const rowsInCabin = rows;
    const ri = rowsInCabin.findIndex((r) => r.row === seat.row);
    let target: Seat | undefined;
    if (dCol !== 0) {
      const seats = rowsInCabin[ri]!.cells.filter((c): c is Seat => !!c);
      const i = seats.findIndex((s) => s.id === seat.id);
      target = seats[i + dCol];
    } else {
      const next = rowsInCabin[ri + dRow];
      if (next) {
        const seats = next.cells.filter((c): c is Seat => !!c);
        target =
          seats.find((s) => s.letter === seat.letter) ??
          seats.reduce((best, s) =>
            Math.abs(s.column - seat.column) < Math.abs(best.column - seat.column) ? s : best,
          );
      }
    }
    if (target) {
      setFocusId(target.id);
      refs.current.get(target.id)?.focus();
    }
  }

  function onKey(e: KeyboardEvent, seat: Seat) {
    const keys: Record<string, [number, number]> = {
      ArrowUp: [-1, 0],
      ArrowDown: [1, 0],
      ArrowLeft: [0, -1],
      ArrowRight: [0, 1],
    };
    const delta = keys[e.key];
    if (delta) {
      e.preventDefault();
      move(seat, ...delta);
    } else if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      onPick(seat);
    } else if (e.key === 'Home' || e.key === 'End') {
      e.preventDefault();
      const target = e.key === 'Home' ? selectable[0] : selectable[selectable.length - 1];
      if (target) {
        setFocusId(target.id);
        refs.current.get(target.id)?.focus();
      }
    }
  }

  const totalWidth = width + SIDE * 2;
  const bodyLeft = SIDE - 10;
  const bodyRight = SIDE + width + 10;
  const mid = totalWidth / 2;

  return (
    <div className="seatmap-wrap">
      <svg
        className="seatmap"
        viewBox={`0 0 ${totalWidth} ${layout.height}`}
        role="group"
        aria-label={label}
        style={{ maxWidth: totalWidth * 1.25 }}
      >
        <path
          className="fuselage"
          d={`M${bodyLeft} ${layout.height - 10} L${bodyLeft} ${TOP + 10} Q${bodyLeft} ${TOP - 40} ${mid} 8 Q${bodyRight} ${TOP - 40} ${bodyRight} ${TOP + 10} L${bodyRight} ${layout.height - 10}`}
        />
        <text className="map-key" x={mid} y={TOP - 18} textAnchor="middle">
          front
        </text>
        {layout.placed.map(({ row, y, header, x0 }) => {
          let x = x0;
          return (
            <g key={row.row}>
              {header && (
                <text className="map-cabin" x={mid} y={y - 10} textAnchor="middle">
                  {header.toLowerCase()}
                </text>
              )}
              {row.exit && (
                <g className="exit" aria-hidden="true">
                  <path
                    d={`M${bodyLeft - 1} ${y + CELL / 2} h-8 M${bodyRight + 1} ${y + CELL / 2} h8`}
                  />
                  <text x={bodyRight + 5} y={y + CELL / 2 - 5} textAnchor="middle">
                    exit
                  </text>
                </g>
              )}
              <text
                className="map-row"
                x={bodyLeft - (row.exit ? 13 : 6)}
                y={y + CELL / 2 + 1}
                textAnchor="end"
                aria-hidden="true"
              >
                {row.row}
              </text>
              {row.cells.map((cell, i) => {
                if (!cell) {
                  x += AISLE;
                  return <g key={`a${i}`} />;
                }
                const cx = x;
                x += CELL;
                return (
                  <SeatGlyph
                    key={cell.id}
                    seat={cell}
                    x={cx + (CELL - SEAT) / 2}
                    y={y + (CELL - SEAT) / 2}
                    active={cell.cabin === cabin}
                    status={status.get(cell.id) ?? 'taken'}
                    tag={assigned.get(cell.id)}
                    blocked={cell.cabin === cabin ? blockedReason(cell) : null}
                    focusable={cell.id === focusId}
                    onPick={onPick}
                    onKey={onKey}
                    onFocus={() => setFocusId(cell.id)}
                    register={(el) => {
                      if (el) refs.current.set(cell.id, el);
                      else refs.current.delete(cell.id);
                    }}
                  />
                );
              })}
            </g>
          );
        })}
      </svg>
    </div>
  );
}

interface GlyphProps {
  seat: Seat;
  x: number;
  y: number;
  active: boolean;
  status: SeatStatus;
  tag: string | undefined;
  blocked: string | null;
  focusable: boolean;
  onPick: (seat: Seat) => void;
  onKey: (e: KeyboardEvent, seat: Seat) => void;
  onFocus: () => void;
  register: (el: SVGGElement | null) => void;
}

function describe(
  seat: Seat,
  status: SeatStatus,
  tag: string | undefined,
  blocked: string | null,
): string {
  const parts = [`Seat ${seat.id}`, seat.position];
  if (seat.exit) parts.push('exit row');
  else if (seat.extraLegroom) parts.push('extra legroom');
  const fee = seatFee(seat);
  parts.push(fee ? `${money(fee)}` : 'no charge');
  if (tag) parts.push(`selected for ${tag}`);
  else if (status === 'taken') parts.push('taken');
  else if (status === 'held') parts.push('held by another traveller');
  else if (blocked) parts.push(`unavailable: ${blocked}`);
  else parts.push('available');
  return parts.join(', ');
}

function SeatGlyph({
  seat,
  x,
  y,
  active,
  status,
  tag,
  blocked,
  focusable,
  onPick,
  onKey,
  onFocus,
  register,
}: GlyphProps) {
  const unavailable = status === 'taken' || status === 'held' || (!tag && !!blocked);
  const state = !active
    ? 'other'
    : tag
      ? 'mine'
      : status === 'taken'
        ? 'taken'
        : status === 'held'
          ? 'held'
          : blocked
            ? 'blocked'
            : 'free';
  const premium = seat.extraLegroom || seat.exit;
  if (!active) {
    return (
      <g className={`seat seat-${state}`} aria-hidden="true">
        <rect className="seat-body" x={x} y={y} width={SEAT} height={SEAT} rx={5} />
      </g>
    );
  }
  return (
    <g
      ref={register}
      className={`seat seat-${state}${premium ? ' seat-plus' : ''}`}
      role="button"
      tabIndex={focusable ? 0 : -1}
      aria-label={describe(seat, status, tag, blocked)}
      aria-pressed={!!tag}
      aria-disabled={unavailable}
      onClick={() => onPick(seat)}
      onKeyDown={(e) => onKey(e, seat)}
      onFocus={onFocus}
    >
      <title>{describe(seat, status, tag, blocked)}</title>
      <rect className="seat-hit" x={x - 3} y={y - 3} width={SEAT + 6} height={SEAT + 6} rx={7} />
      <rect className="seat-body" x={x} y={y} width={SEAT} height={SEAT} rx={5} />
      <path className="seat-back" d={`M${x + 4} ${y + SEAT - 5} h${SEAT - 8}`} />
      {state === 'taken' && (
        <path className="seat-x" d={`M${x + 8} ${y + 8} l8 8 M${x + 16} ${y + 8} l-8 8`} />
      )}
      {tag && (
        <text
          className="seat-tag"
          x={x + SEAT / 2}
          y={y + SEAT / 2 + 1}
          textAnchor="middle"
          dominantBaseline="middle"
        >
          {tag}
        </text>
      )}
      {!tag && premium && state === 'free' && (
        <text
          className="seat-plus-mark"
          x={x + SEAT / 2}
          y={y + SEAT / 2}
          textAnchor="middle"
          dominantBaseline="middle"
        >
          +
        </text>
      )}
    </g>
  );
}

export function SeatLegend() {
  const items: [string, string][] = [
    ['free', 'Free'],
    ['plus', 'Extra legroom (fee)'],
    ['mine', 'Your pick'],
    ['taken', 'Taken'],
  ];
  return (
    <ul className="legend" aria-label="Seat map legend">
      {items.map(([key, text]) => (
        <li key={key}>
          <svg
            width="18"
            height="18"
            viewBox="0 0 24 24"
            aria-hidden="true"
            className={`seat seat-${key === 'plus' ? 'free seat-plus' : key}`}
          >
            <rect className="seat-body" x="2" y="2" width="20" height="20" rx="5" />
            {key === 'taken' && <path className="seat-x" d="M8 8 l8 8 M16 8 l-8 8" />}
            {key === 'plus' && (
              <text
                className="seat-plus-mark"
                x="12"
                y="12.5"
                textAnchor="middle"
                dominantBaseline="middle"
              >
                +
              </text>
            )}
          </svg>
          {text}
        </li>
      ))}
    </ul>
  );
}
