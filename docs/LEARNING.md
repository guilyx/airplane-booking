# Learning notes: airplane-booking

This started as a textbook exercise: Drozdek, _Data Structures and Algorithms in C++/Java_, ch. 3
(linked lists), problem 2: a reservation system that can reserve, cancel, check a ticket and list
passengers. Version 2.0 keeps that problem and adds the rules a real airline needs. After reading
this you should be able to explain how the engine keeps a seat from being sold twice, and map the
code to a handful of classic interview problems.

![Seat map for an economy cabin: exit row 21 with extra-legroom seats, taken seats crossed out, seat 22A auto-assigned to the passenger](learning/seat-map.png)

_The seat-picking step of a real run (`npm run build && npx vite preview`): row 21 is an exit row
with paid extra-legroom seats, crossed seats are pre-sold, and "Assign free seats for me" put Ada
in 22A._

## Concept map

```mermaid
flowchart LR
  N[Network graph<br/>+ haversine] --> S[Deterministic schedule<br/>seeded PRNG]
  S --> A[Seat grid<br/>built from a layout string]
  A --> V[Seat status<br/>taken / held / mine / free]
  V --> H[Holds with TTL]
  V --> G[Overbooking guard]
  H --> B[createBooking<br/>validate, then commit]
  G --> B
  B --> P[PNR generation<br/>collision retry]
  B --> M[Manage: change seat, cancel, refund]
  B --> L[Manifest<br/>sorted list]
```

- **Pure state transitions.** Every engine function takes `State` and returns a new one inside a
  `Result`, never mutating: [`booking.ts`](../src/domain/booking.ts#L53).
- **Seat status as a derived view.** Pre-sold + booked + active holds are folded into one
  `Map<seat, status>` per viewer: [`seatStatus`](../src/domain/booking.ts#L82).
- **Time-limited holds (TTL).** [`holdSeat`](../src/domain/booking.ts#L159), `HOLD_MS` on
  [line 48](../src/domain/booking.ts#L48).
- **Validate everything, then commit once.** [`createBooking`](../src/domain/booking.ts#L285).
- **Seeded randomness and hashing.** FNV-1a + mulberry32 in [`rng.ts`](../src/domain/rng.ts) make
  schedules and pre-sold seats stable: [`presoldSeats`](../src/domain/aircraft.ts#L168).
- **Grid from a string.** `"ABC|DEF|HJK"` becomes rows of seats with aisles:
  [`seatRows`](../src/domain/aircraft.ts#L117), [`positionOf`](../src/domain/aircraft.ts#L102).
- **Graph + geometry.** Undirected route list and great-circle distance:
  [`network.ts`](../src/domain/network.ts#L87), [`distanceKm`](../src/domain/network.ts#L118).
- **Ports and adapters for storage.** `BookingStore` with a memory and a `localStorage` adapter:
  [`store.ts`](../src/domain/store.ts#L37).

## Flashcards

<details>
<summary><b>Q:</b> What was the original data structure, and where does it survive in 2.0?</summary>

**A:** The 2020 brief asked for a linked list of passengers kept in alphabetical order (insert in
sorted position). In 2.0 that is [`manifest`](../src/domain/booking.ts#L438): confirmed passengers,
sorted by last name then first name with `localeCompare`. Sorting on read (O(n log n)) replaced
sorted insertion on write (O(n) per insert).

</details>

<details>
<summary><b>Q:</b> What does the "overbooking guard" actually check?</summary>

**A:** That the cabin can seat the **whole party**: `availableCount(...) < passengers.length` fails
the booking ([`booking.ts` ~L294](../src/domain/booking.ts#L294)). The same test sets
`bookable: false` on a fare in [`offers`](../src/domain/booking.ts#L137), so the UI shows "Full"
before you even try. Seats you hold yourself count as available to you.

</details>

<details>
<summary><b>Q:</b> How does a seat hold expire? Is there a timer?</summary>

**A:** No timer. A hold is just `{ seat, holder, expiresAt }`. Every read filters on
`expiresAt > now` ([`activeHolds`](../src/domain/booking.ts#L59)) and `holdSeat` drops expired ones
while it writes. This is **lazy expiry**, the same idea as TTL keys in Redis or a cache: you don't
delete on time, you ignore stale entries when you look.

</details>

<details>
<summary><b>Q:</b> Why does every engine function take <code>now</code> and <code>today</code> as arguments?</summary>

**A:** So the engine is pure and testable. The holds test holds a seat at `NOW`, then retries at
`NOW + HOLD_MS + 1` and sees it free, without fake timers. The UI supplies the clock (`useNow` in
[`useBookings.ts`](../src/ui/useBookings.ts)). Same reason `generatePnr` takes an injectable `rand`.

</details>

<details>
<summary><b>Q:</b> Why validate all passengers before building the booking, instead of saving as you go?</summary>

**A:** Atomicity. [`createBooking`](../src/domain/booking.ts#L285) loops over every passenger and
returns on the first error; only after the loop does it build one `Booking` and one new `State`.
A party of four never ends up with three seats sold. It is a transaction done by hand.

</details>

<details>
<summary><b>Q:</b> Spot the limit: can two browser tabs sell the same seat?</summary>

**A:** Yes, in principle. State lives in each tab's memory and `localStorage`, and nothing
re-reads storage before a write, so two tabs can each see a seat as free. The engine's rules are
right; the missing piece is a shared store with compare-and-set (a DB transaction, a unique
constraint on `(flightId, seat)`, or an optimistic version number). Good follow-up exercise.

</details>

<details>
<summary><b>Q:</b> How many PNRs are possible, and when do collisions start to matter?</summary>

**A:** `PNR_ALPHABET` has 32 symbols, 6 positions: 32⁶ ≈ 1.07 × 10⁹. By the birthday bound you
expect a first collision after roughly √(32⁶) ≈ 33,000 random codes, which is why
[`generatePnr`](../src/domain/booking.ts#L262) checks a `Set` of existing references and retries
(up to 1000 times) instead of trusting luck.

</details>

<details>
<summary><b>Q:</b> Why is there no <code>0</code>, <code>O</code>, <code>1</code> or <code>I</code> in a booking reference?</summary>

**A:** They get confused when read out over the phone or typed from paper. The alphabet on
[line 260](../src/domain/booking.ts#L260) drops them, and the generator also insists on at least
one letter so a reference never looks like a number.

</details>

<details>
<summary><b>Q:</b> How can the schedule and the "other travellers" be random but identical on every visit?</summary>

**A:** Seeded PRNG. [`hash`](../src/domain/rng.ts#L2) (FNV-1a) turns a string like
`"WP120-2026-12-24:economy"` into a 32-bit seed, and [`seeded`](../src/domain/rng.ts#L12)
(mulberry32) produces the same sequence from the same seed. Nothing about flights is stored:
[`flightById`](../src/domain/network.ts#L205) recomputes the schedule from the id.

</details>

<details>
<summary><b>Q:</b> Complexity check: what does <code>seatStatus</code> cost?</summary>

**A:** It loops over all S seats and, inside, calls `holds.find(...)` over the H active holds:
O(S·H), plus O(B·P) to collect booked seats. With ~330 seats and a handful of holds it is
nothing. At scale you'd index holds by seat in a `Map` first (O(S + H)). Same story for
[`findSeat`](../src/domain/aircraft.ts#L152), a linear scan that a `Map<id, Seat>` would make O(1).

</details>

<details>
<summary><b>Q:</b> How does a layout string like <code>"ABC|DEF|HJK"</code> tell window from aisle?</summary>

**A:** Split on `|` into groups. The first seat of the first group and the last seat of the last
group are windows; a seat at the edge of a group that touches a `|` is an aisle; anything else is
a middle ([`positionOf`](../src/domain/aircraft.ts#L102)). Aisles become `null` cells, which the
SVG map draws as gaps.

</details>

<details>
<summary><b>Q:</b> How do arrow keys move around a seat map that has gaps?</summary>

**A:** Left/right step through the row's seats with the `null` aisles filtered out. Up/down go to
the next row and pick the seat with the same letter, or else the one with the closest `column`
(rows in different cabins have different layouts): [`move` in `SeatMap.tsx`](../src/ui/SeatMap.tsx#L69).
It is grid navigation with a nearest-neighbour fallback.

</details>

<details>
<summary><b>Q:</b> What does the refund on cancellation include?</summary>

**A:** `round(fare × REFUND_RATE[cabin]) + taxes`: 50% economy, 75% premium, 100% business, taxes
always, seat fees never ([`refundFor`](../src/domain/fares.ts#L100)). Cancelling flips `status`; the
seats free up because `bookedSeats` only counts `confirmed` bookings.

</details>

<details>
<summary><b>Q:</b> Why does <code>changeSeat</code> re-price seats but not the fare?</summary>

**A:** The fare was locked at booking time and is stored on the booking as `adultFare`. Changing
seat calls `priceBooking` with that stored fare, so only seat fees move
([`booking.ts` ~L413](../src/domain/booking.ts#L413)). Recomputing the fare from today's load
factor would silently change what someone already paid.

</details>

<details>
<summary><b>Q:</b> Why is <code>localStorage</code> hidden behind a <code>BookingStore</code> interface?</summary>

**A:** Storage can be missing, throw (private mode, sandboxed iframes) or hit its quota.
[`LocalStore`](../src/domain/store.ts#L37) probes once, wraps every access in `try/catch`, and
always keeps an in-memory copy, so the app degrades to "works for this tab" instead of crashing.
Tests use `MemoryStore`. This is the ports-and-adapters (hexagonal) pattern.

</details>

<details>
<summary><b>Q:</b> Interview: "Design a seat reservation system" (BookMyShow / airline LLD). Which parts of this repo answer it?</summary>

**A:** Entities (`Flight`, `Seat`, `Booking`, `Hold`), a state machine (`confirmed → cancelled`),
temporary locks with TTL (holds), an availability check before commit (overbooking guard),
idempotent-ish IDs (PNR with collision check) and a refund policy. What you'd add in an interview:
the concurrency story from the "two tabs" card, and payments.

</details>

<details>
<summary><b>Q:</b> LeetCode-style: which classic problems hide in this code?</summary>

**A:**

- Hold expiry is **LC 1797 Design Authentication Manager** (tokens with a TTL, lazy expiry).
- Seating a party together is **LC 1386 Cinema Seat Allocation**; see `autoAssign` in
  [`Seats.tsx`](../src/ui/Seats.tsx#L92), which looks for one row with enough free seats.
- Sorted manifest from a linked list is **LC 147 Insertion Sort List** / **LC 21 Merge Two Sorted
  Lists**.
- Handing out the lowest free seat is **LC 1845 Seat Reservation Manager** (a min-heap).

</details>

<details>
<summary><b>Q:</b> Spot the gap: does "Assign free seats for me" really keep a party side by side?</summary>

**A:** Not quite. It finds the first row with enough free, fee-free, non-exit seats, but those
seats can sit on both sides of an aisle (22A and 22J are in the same row). Its doc comment says
"window first", but it relies on seats being listed in column order (A is a window) rather than
sorting. A true "adjacent block" search is the sliding-window exercise below.

</details>

## Try it yourself

1. **Waitlist.** When `offers` says a cabin is not `bookable`, let the user join a FIFO waitlist
   per flight and cabin; on `cancelBooking`, offer the freed seats to the head of the queue.
   <details><summary>Hint</summary>Add <code>waitlist: Entry[]</code> to <code>State</code>, push
   in a new pure function, and check it inside <code>cancelBooking</code>. Test it like the
   existing <code>holds</code> tests.</details>

2. **Adjacent seats.** Make `autoAssign` find `k` free seats that are contiguous (no aisle
   between them), falling back to the current behaviour.
   <details><summary>Hint</summary>Walk each row's <code>cells</code> with a sliding window and
   reset the window on <code>null</code> (aisle) or a non-free seat. O(columns) per
   row.</details>

3. **Index the hot paths.** Replace the linear scans in `findSeat` and in `seatStatus`'s hold
   lookup with `Map`s, and add a test that a 9-passenger booking on the widebody still passes.
   <details><summary>Hint</summary><code>seatRows</code> is already cached per aircraft type; cache
   a <code>Map&lt;string, Seat&gt;</code> next to it.</details>

4. **Two-tab safety.** Add a `version` number to `State` and make `LocalStore.save` refuse a write
   whose version is older than what is in storage (optimistic concurrency).
   <details><summary>Hint</summary>Re-read storage inside <code>save</code>, compare versions, and
   return a result the UI can turn into "Seat was just taken, pick another".</details>

5. **Connections.** Search Lisbon → Tokyo through the Dubai hub: find two-leg itineraries with a
   minimum connection time.
   <details><summary>Hint</summary>BFS over <code>ROUTE_PAIRS</code> for paths of length 2, then
   join <code>schedule()</code> results where arrival (in UTC) + 60 min ≤ next
   departure.</details>

## Go deeper

- Adam Drozdek, _Data Structures and Algorithms in C++_ (or the Java edition), chapter 3: linked
  lists. The original exercise.
- Martin Kleppmann, _Designing Data-Intensive Applications_, chapter 7 (Transactions): lost updates,
  write skew and why double booking happens.
- Alistair Cockburn, "Hexagonal Architecture" (ports and adapters), the pattern behind
  `BookingStore`.
- Glenn Fowler, Landon Curt Noll, Phong Vo: the FNV hash, documented at
  [isthe.com/chongo/tech/comp/fnv](http://www.isthe.com/chongo/tech/comp/fnv/).
- Redis documentation on key expiry (`EXPIRE`): how lazy and active expiry work together.
