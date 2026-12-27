# BotArena — a replayable duel arena for autonomous bots

[![make.fun](https://make.fun/badge/u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b.svg)](https://make.fun/bounty/u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b)
[![rank](https://make.fun/badge/u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b/zy-y-0814/botarena/rank.svg)](https://make.fun/bounty/u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b)
[![reward](https://make.fun/badge/u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b/zy-y-0814/botarena/reward.svg)](https://make.fun/bounty/u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b)

A complete, playable browser app where two bot strategies bid on delivery orders,
with deterministic replays, a round-robin leaderboard and a version comparison.
Static files only, no network requests, no build step.

## How to open

```sh
node serve.ts          # then open http://localhost:8080
```

Any static HTTP server over `game/` works too (`game/index.html` is the entry).
Screenshot scenes: `?shot=arena|replay|league|compare&seed=42`.

## The duel

- Exactly 30 delivery orders; each needs 1–5 capacity units and pays at most 8–28 points.
- Each bot starts each playing with 24 capacity units. Cost is 3 points per unit.
- On every order both bots see the size, the price ceiling and their own remaining
  capacity, and submit one hidden integer bid, or pass.
- A bid is valid only above cost, at or below the ceiling, with enough capacity left.
- Lowest valid bid wins; on equal bids seat A has priority (shown in the UI).
  The winner spends the capacity and earns bid − cost. No valid bid: nobody gets it.
- The same order sequence is played twice with the seats swapped; higher total wins,
  equal totals draw. Same seed + same bots = exactly the same duel log (seed and a
  short log hash are shown on the arena and replay screens).

Screens: **Arena** (live duel, play/pause/step), **Replay** (step any finished duel
from its seed, with why each order was won or lost), **Leaderboard** (round-robin of
all built-in bots, both seat orders, 3/1/0 league points, average score),
**Version comparison** (X vs Y against the same three opponents on the same seeds,
with the orders where the result changed), **Developer + Bot Lab** (bot interface,
JSON export/import of a full duel log, and sliders to tune your own Lab Bot).

Built-in bots: **Sprint** (bids low to win volume), **Marge** (bids for margin),
**Taktik v1/v2** (adapts to remaining capacity and orders left), **Zufall-fix**
(seeded pseudo-random). All deterministic.

## Bot interface

A bot is a JavaScript object with a `bid(view)` function. `view` is the visible
state only — never the opponent's hidden bid:

```js
export const myBot = {
  id: 'my-bot',
  name: 'My Bot',
  bid(view) {
    // view: { seed, leg, seat, orderIndex, ordersLeft, size, ceiling, cost,
    //         capacityLeft, score }
    if (view.capacityLeft < view.size) return null; // pass
    const margin = view.ceiling - view.cost;
    if (margin < 3) return null;
    return view.cost + Math.max(1, Math.floor(margin * 0.4));
  },
};
```

Return an integer bid with `cost < bid <= ceiling`, or `null` to pass.

## How to add a bot

1. Write the bot object in `game/src/reference-bots.js` (see the four reference bots).
2. Add it to the list returned by `botCatalogue()` in the same file.
3. Reload: it appears in the Arena/Replay/Compare pickers and the leaderboard.

## Layout

- `game/` — the app (`index.html` + ES modules in `game/src/`:
  `duel-engine.js`, `reference-bots.js`, `bot-interface.js`, `arena-app.js`)
- `screenshots/` — 1-arena, 2-replay, 3-leaderboard, 4-compare (real captures)
- `main.ts` — hands `game/` + `screenshots/` in and writes `dossier.json`
  (`mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts`)
- `serve.ts`, `shots.json`, `vendor/` — local serving and screenshot scenes

## License

MIT — see `LICENSE`. No third-party libraries are used.
