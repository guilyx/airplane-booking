# Waypoint Air

A small flight booking app for a fictional airline. Search a route, pick a seat on the real seat map, get a boarding pass, then change the seat or cancel later.

It started in 2020 as a Python CLI for a textbook exercise (Drozdek, *Data Structures and Algorithms*, ch. 3, problem 2: reserve, cancel, check a reservation, list the passengers). This is the 2.0 rewrite: same problem, taken seriously.

## What it does

- **Search** seven cities on a hub-and-spoke network through Dubai. Schedules, block times and time zones are computed, so a late Dubai → Tokyo departure lands `+1`.
- **Fares by cabin** (economy, premium economy, business). Price follows distance, how full the cabin is and how soon you fly. A date strip shows the cheapest fare for the days around your pick.
- **Seat map** drawn in SVG from the aircraft layout: aisles, exit rows, extra-legroom rows, seats already taken. It works with the mouse, touch, or the keyboard (arrow keys move, Enter picks), and every seat has a spoken label such as "Seat 21C, aisle, exit row, €45, available".
- **Passengers** validated as you go: names, passport format, age against adult or child on the day of travel.
- **Review** with a full price breakdown, then a booking reference and one boarding pass per passenger.
- **Manage**: look a booking up by reference plus any passenger's last name (case and accents ignored), change a seat, or cancel and see the refund.
- Dark and light themes. Works at phone width.

## Rules the booking engine enforces

All of these live in `src/domain/` as pure functions with tests (`npm test`):

- **Overbooking guard**: a cabin only sells to a party it can seat in full.
- **Seat holds**: a picked seat is held for 10 minutes. Someone else's hold blocks it until it expires.
- **Seat conflicts**: no seat sold twice, no two passengers in one seat.
- **One ticket per passport per flight**, carried over from the 2020 version.
- **Exit rows** need a passenger aged 15 or over. Children need an adult on the same booking. Infants aren't bookable online.
- **Booking references** are 6 characters with no `0/O` or `1/I`, so they can be read out over the phone, and they never repeat.
- **Refunds**: taxes always come back. The fare comes back at 50% in economy, 75% in premium and 100% in business. Seat fees don't.
- **Manifest**: passengers on a flight sorted alphabetically, as the original brief's linked list was.

## Run it

```bash
npm ci
npm run dev        # http://localhost:5173
npm test           # domain tests (vitest)
npm run typecheck
npm run build      # static site in dist/
npm run build:preview   # one self-contained HTML file in dist-preview/
```

Pushing to `master` deploys to GitHub Pages (`.github/workflows/pages.yml`).

## Layout

```
src/domain/   network, aircraft, fares, booking rules, storage: no React, fully tested
src/ui/       React components: search, results, passengers, seat map, review, confirmation, manage
```

Bookings are saved in `localStorage` behind a `BookingStore` interface. If storage is blocked (private mode, sandboxed previews), the app keeps working in memory for the tab.

## Honesty notes

Waypoint Air doesn't exist. The cities and airport codes are real; the airline, schedule, prices and the other travellers on board are simulated, and no payment is taken. Daylight saving is ignored. Brand: Ink & Iris from [guilyx/branding](https://github.com/guilyx/branding).

## License

MIT
