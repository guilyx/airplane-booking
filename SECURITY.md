# Security policy

## Supported versions

Only the latest version on `master` (deployed to GitHub Pages) gets fixes.

## Reporting a vulnerability

Please report privately, not in a public issue:

- GitHub: [private vulnerability reporting](https://github.com/guilyx/airplane-booking/security/advisories/new) (Security tab, "Report a vulnerability"), or
- email erwin.lejeune15@gmail.com.

Include what you found, how to reproduce it, and what an attacker could do with it. You'll get a reply within a week. Once a fix is out, you're credited in the release notes unless you'd rather not be.

## Scope

Waypoint Air is a static demo with no server, no accounts and no payments. Bookings are stored only in your own browser's `localStorage`. Issues worth reporting include script injection through any input field or URL, and dependency vulnerabilities that reach the built site. Fictional bookings being editable through your own browser's dev tools is expected.
