// BotArena duel engine: sealed-bid delivery orders, exactly as the brief lays them out.
// A duel is 30 orders played twice with the seats swapped. Each bot starts each playing
// with 24 capacity units. An order needs 1-5 capacity and pays at most 8-28 points.
// Cost is 3 points per capacity unit. A bid is valid only above cost, at or below the
// ceiling, with enough capacity left. Lowest valid bid wins; on a tie the fixed seat
// priority decides (seat A wins ties, shown in the UI). The winner spends the capacity
// and earns bid minus cost. No valid bid: the order goes to nobody.
// Everything is deterministic: same seed and same two bots, same duel log, same hash.

export const ORDERS_PER_DUEL = 30;
export const START_CAPACITY = 24;
export const COST_PER_UNIT = 3;

/** Hash any seed text to a 32-bit integer (FNV-1a). */
export function hashSeedText(text) {
  let h = 0x811c9dc5;
  const s = String(text);
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return h >>> 0;
}

/** Deterministic PRNG (mulberry32): same seed, same stream, on every machine. */
export function seededRandom(seedInt) {
  let a = seedInt >>> 0;
  return function next() {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** The 30 delivery orders for a seed: size 1-5 capacity units, ceiling 8-28 points. */
export function generateOrders(seed) {
  const rng = seededRandom(hashSeedText('orders:' + seed));
  const orders = [];
  for (let i = 0; i < ORDERS_PER_DUEL; i++) {
    const size = 1 + Math.floor(rng() * 5);
    const ceiling = 8 + Math.floor(rng() * 21);
    orders.push({ index: i, size, ceiling, cost: COST_PER_UNIT * size });
  }
  return orders;
}

/** Why a bid is valid or not, in words the replay screen shows verbatim. */
export function explainBid(bid, order, capacityLeft) {
  if (bid === null || bid === undefined) return { valid: false, reason: 'passed' };
  if (!Number.isInteger(bid)) return { valid: false, reason: 'bid is not an integer' };
  if (capacityLeft < order.size) return { valid: false, reason: 'not enough capacity left' };
  if (bid <= order.cost) return { valid: false, reason: 'bid is not above cost ' + order.cost };
  if (bid > order.ceiling) return { valid: false, reason: 'bid is above ceiling ' + order.ceiling };
  return { valid: true, reason: 'valid bid' };
}

/**
 * Play one playing (leg) of the order sequence.
 * seatA / seatB are bot objects { id, name, bid(view) }.
 * view is exactly what a bot may see: order size, ceiling, cost, its own capacity
 * and score, orders left, leg and seat. Nothing about the opponent's hidden bid.
 */
export function playLeg(seed, orders, seatA, seatB, leg) {
  const state = {
    A: { bot: seatA, capacity: START_CAPACITY, score: 0, won: 0 },
    B: { bot: seatB, capacity: START_CAPACITY, score: 0, won: 0 },
  };
  const rows = [];
  for (const order of orders) {
    const bids = {};
    const verdicts = {};
    for (const seat of ['A', 'B']) {
      const side = state[seat];
      const view = {
        seed: String(seed), leg, seat,
        orderIndex: order.index, ordersLeft: ORDERS_PER_DUEL - order.index,
        size: order.size, ceiling: order.ceiling, cost: order.cost,
        capacityLeft: side.capacity, score: side.score,
      };
      let bid = null;
      try { bid = side.bot.bid(view); } catch { bid = null; }
      if (bid === undefined) bid = null;
      bids[seat] = bid;
      verdicts[seat] = explainBid(bid, order, side.capacity);
    }
    let winner = null;
    let why = '';
    const va = verdicts.A.valid, vb = verdicts.B.valid;
    if (va && vb) {
      if (bids.A < bids.B) { winner = 'A'; why = 'lowest valid bid'; }
      else if (bids.B < bids.A) { winner = 'B'; why = 'lowest valid bid'; }
      else { winner = 'A'; why = 'equal bids: seat A priority'; }
    } else if (va) { winner = 'A'; why = 'only valid bid'; }
    else if (vb) { winner = 'B'; why = 'only valid bid'; }
    else { why = 'no valid bid: order goes to nobody'; }
    let profit = 0;
    if (winner) {
      profit = bids[winner] - order.cost;
      state[winner].capacity -= order.size;
      state[winner].score += profit;
      state[winner].won += 1;
    }
    rows.push({
      leg, index: order.index, size: order.size, ceiling: order.ceiling, cost: order.cost,
      bidA: bids.A, bidB: bids.B,
      validA: va, validB: vb, reasonA: verdicts.A.reason, reasonB: verdicts.B.reason,
      winner, why, profit,
      capacityA: state.A.capacity, capacityB: state.B.capacity,
      scoreA: state.A.score, scoreB: state.B.score,
    });
  }
  return { rows, scoreA: state.A.score, scoreB: state.B.score, wonA: state.A.won, wonB: state.B.won };
}

/**
 * A full duel: the same 30 orders twice, seats swapped for the second playing.
 * botX sits in seat A first, botY in seat B; then they swap. Higher total wins.
 */
export function runDuel(seed, botX, botY) {
  const orders = generateOrders(seed);
  const leg1 = playLeg(seed, orders, botX, botY, 1);
  const leg2 = playLeg(seed, orders, botY, botX, 2);
  const totalX = leg1.scoreA + leg2.scoreB;
  const totalY = leg1.scoreB + leg2.scoreA;
  const log = {
    format: 'botarena-duel/1',
    seed: String(seed),
    botX: botX.id, botY: botY.id,
    orders,
    legs: [leg1.rows, leg2.rows],
    legScores: [
      { x: leg1.scoreA, y: leg1.scoreB },
      { x: leg2.scoreB, y: leg2.scoreA },
    ],
    totals: { x: totalX, y: totalY },
    result: totalX > totalY ? 'X' : totalY > totalX ? 'Y' : 'draw',
  };
  log.hash = duelLogHash(log);
  return log;
}

/** Short hash of a duel log (seed, bots, every bid and outcome), shown on replay. */
export function duelLogHash(log) {
  const core = JSON.stringify({
    seed: log.seed, botX: log.botX, botY: log.botY, orders: log.orders,
    legs: log.legs, totals: log.totals, result: log.result,
  });
  let h1 = hashSeedText(core);
  let h2 = hashSeedText(core.split('').reverse().join(''));
  return (h1.toString(16).padStart(8, '0') + h2.toString(16).padStart(8, '0')).slice(0, 12);
}
