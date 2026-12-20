# Waypoint Air

A small flight booking app for a fictional airline. Search a route, pick a seat on the real seat map, get a boarding pass, then change the seat or cancel later.

[![CI](https://github.com/guilyx/airplane-booking/actions/workflows/ci.yml/badge.svg)](https://github.com/guilyx/airplane-booking/actions/workflows/ci.yml)
[![Pages](https://github.com/guilyx/airplane-booking/actions/workflows/pages.yml/badge.svg)](https://github.com/guilyx/airplane-booking/actions/workflows/pages.yml)
[![License: MIT](https://img.shields.io/badge/license-MIT-8b95f0?style=flat)](LICENSE)
[![Live demo](https://img.shields.io/badge/demo-live-8b95f0?style=flat)](https://guilyx.github.io/airplane-booking/)

<picture>
  <source media="(prefers-color-scheme: light)" srcset="docs/screenshot-light.png">
  <img alt="Waypoint Air search page: route picker for Dubai to Tokyo and a map of the seven-city network" src="docs/screenshot.png">
</picture>

**Live demo:** https://guilyx.github.io/airplane-booking/

It started in 2020 as a Python CLI for a textbook exercise (Drozdek, _Data Structures and Algorithms_, ch. 3, problem 2: reserve, cancel, check a reservation, list the passengers). This is the 2.0 rewrite: same problem, taken seriously.

## Learn from this project

Booking engines are a classic data-structures and system-design exercise: seat holds with a TTL, an overbooking guard, collision-free references. [docs/LEARNING.md](docs/LEARNING.md) has flashcards, the matching LeetCode-style problems and exercises.

## Features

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

## Quick start

You need Node 22 (`.nvmrc` pins it).

```bash
npm ci
npm run dev        # http://localhost:5173
```

## Scripts

| Script                  | What it does                                            |
| :---------------------- | :------------------------------------------------------ |
| `npm run dev`           | Start the dev server                                    |
| `npm run build`         | Typecheck and build the static site into `dist/`        |
| `npm run build:preview` | Build one self-contained HTML file into `dist-preview/` |
| `npm run preview`       | Serve the production build locally                      |
| `npm test`              | Run the domain tests (vitest)                           |
| `npm run test:watch`    | Run tests in watch mode                                 |
| `npm run typecheck`     | TypeScript, no emit                                     |
| `npm run lint`          | ESLint                                                  |
| `npm run format`        | Format everything with Prettier                         |
| `npm run format:check`  | Check formatting without writing                        |
| `npm run check`         | Typecheck, lint, format check and tests: what CI runs   |

## Project structure

```
src/domain/   network, aircraft, fares, booking rules, storage: no React, fully tested
src/ui/       React components: search, results, passengers, seat map, review, confirmation, manage
docs/         README screenshots
.github/      CI, Pages deploy, Dependabot, issue and PR templates
```

Bookings are saved in `localStorage` behind a `BookingStore` interface. If storage is blocked (private mode, sandboxed previews), the app keeps working in memory for the tab.

## Deployment

Every push to `master` builds the site and deploys it to GitHub Pages (`.github/workflows/pages.yml`). The repository's Pages source must be set to "GitHub Actions".

## Honesty notes

Waypoint Air doesn't exist. The cities and airport codes are real; the airline, schedule, prices and the other travellers on board are simulated, and no payment is taken. Daylight saving is ignored. Brand: Ink & Iris from [guilyx/branding](https://github.com/guilyx/branding).

## Contributing

Bug reports, fixes and ideas are welcome. Read [CONTRIBUTING.md](CONTRIBUTING.md) for setup and conventions, and the [code of conduct](CODE_OF_CONDUCT.md). Changes are listed in [CHANGELOG.md](CHANGELOG.md).

## Security

Please report vulnerabilities privately. See [SECURITY.md](SECURITY.md).

## License

[MIT](LICENSE) © 2020-2026 Erwin Lejeune
