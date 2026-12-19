# Changelog

All notable changes to this project are documented here. The format follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/) and the project uses [Semantic Versioning](https://semver.org/).

## [Unreleased]

### Added

- Contributing guide, code of conduct, security policy, issue forms, pull request template, CODEOWNERS and Dependabot config.
- ESLint (with React hooks rules) and Prettier, run in CI through `npm run check`.
- README screenshots, badges and a scripts table.

### Changed

- Seat map status and the per-tab holder id no longer call impure functions during render.

### Removed

- `tsconfig.tsbuildinfo` from version control.

## [2.0.0] - 2026-12-19

### Added

- Waypoint Air: a web app for a fictional airline, built with Vite, React and TypeScript.
- Flight search on a seven-city network, fares by cabin, and a cheapest-fare date strip.
- Accessible SVG seat map with exit rows, extra-legroom rows, seat holds and keyboard control.
- Passenger validation, a price breakdown, booking references and boarding passes.
- Manage booking: look up by reference and last name, change a seat, cancel with a refund.
- Booking rules as tested pure functions: overbooking guard, seat holds and conflicts, one ticket per passport per flight, exit-row age, children with an adult, refunds by cabin.
- Dark and light themes, GitHub Pages deploy, CI on Node 22.

### Removed

- The Python command-line version.

## [1.0.0] - 2020

- Python command-line reservation program for a textbook exercise: reserve, cancel, check a reservation, list passengers.
