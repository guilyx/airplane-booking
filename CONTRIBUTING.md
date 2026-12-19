# Contributing

Thanks for helping. Bug reports, fixes and small features are all welcome.

## Set up

You need Node 22 (`.nvmrc` pins it; `nvm use` picks it up).

```bash
git clone https://github.com/guilyx/airplane-booking
cd airplane-booking
npm ci
npm run dev        # http://localhost:5173
```

## Before you open a pull request

```bash
npm run check      # typecheck, lint, format check, tests
npm run build
```

`npm run format` fixes formatting. CI runs the same checks and must be green.

## How the code is split

- `src/domain/` holds every booking rule as pure functions. A change to a rule needs a test in `src/domain/domain.test.ts`.
- `src/ui/` is React only. It calls the domain; it never decides prices, seats or refunds itself.

## Branches and commits

- Branch from `master`: `fix/short-name`, `feat/short-name` or `docs/short-name`.
- Commits follow [Conventional Commits](https://www.conventionalcommits.org/): `feat: ...`, `fix: ...`, `docs: ...`, `chore: ...`, `test: ...`.
- Keep a pull request to one change. Fill in the template: what, why, how you tested.
- UI changes: check phone width (375px) and both themes, and add a screenshot to the PR.

## Reporting bugs and ideas

Use the [issue forms](https://github.com/guilyx/airplane-booking/issues/new/choose). For security problems, follow [SECURITY.md](SECURITY.md) instead of opening a public issue.

## Conduct

This project follows the [Contributor Covenant](CODE_OF_CONDUCT.md). Be kind.
