// The four built-in reference bots. Each is a deterministic function of the visible
// state (see bot-interface.js): same view in, same bid out. Return an integer bid
// above cost and at or below the ceiling, or null to pass.
import { hashSeedText, seededRandom } from './duel-engine.js';

function clampBid(view, wanted) {
  if (view.capacityLeft < view.size) return null;
  const bid = Math.round(wanted);
  if (bid <= view.cost || bid > view.ceiling) return null;
  return bid;
}

/** Sprint: bids just above cost to win volume while capacity lasts. */
export const sprintBot = {
  id: 'sprint', name: 'Sprint', tagline: 'bids low to win volume',
  bid(view) {
    return clampBid(view, view.cost + 1 + (view.size >= 4 ? 1 : 0));
  },
};

/** Marge: bids for margin, near the ceiling; passes on thin orders. */
export const margeBot = {
  id: 'marge', name: 'Marge', tagline: 'bids for margin',
  bid(view) {
    const margin = view.ceiling - view.cost;
    if (margin < 4) return null;
    return clampBid(view, view.ceiling - 1);
  },
};

/**
 * Taktik: adapts to remaining capacity and orders left. When capacity is plentiful
 * relative to the orders left it bids low to use it up; when capacity is scarce it
 * only spends it on orders with real margin, and bids higher.
 * version 2 values scarce capacity harder and never wastes the last units cheaply.
 */
export function makeTaktikBot(version) {
  return {
    id: 'taktik-v' + version,
    name: 'Taktik v' + version,
    tagline: version === 2 ? 'capacity-aware, scarcer = pricier' : 'adapts to capacity and orders left',
    bid(view) {
      const margin = view.ceiling - view.cost;
      if (margin < 1) return null;
      const capacityPerOrder = view.capacityLeft / Math.max(1, view.ordersLeft);
      const scarce = capacityPerOrder < (version === 2 ? 1.1 : 0.8);
      if (scarce && margin < (version === 2 ? 6 : 4)) return null;
      if (view.ordersLeft <= 3 && view.capacityLeft >= view.size) {
        return clampBid(view, view.cost + 1); // spend leftover capacity before it expires
      }
      const share = scarce ? 0.75 : capacityPerOrder > 2 ? 0.15 : 0.4;
      return clampBid(view, view.cost + Math.max(1, Math.floor(margin * share)));
    },
  };
}

/** Zufall-fix: seeded pseudo-random bids; the seed fixes every choice it makes. */
export const zufallBot = {
  id: 'zufall-fix', name: 'Zufall-fix', tagline: 'seeded pseudo-random',
  bid(view) {
    if (view.capacityLeft < view.size) return null;
    const rng = seededRandom(hashSeedText(
      ['zufall', view.seed, view.leg, view.seat, view.orderIndex].join(':')));
    const roll = rng();
    if (roll < 0.18) return null;
    const span = view.ceiling - view.cost;
    if (span < 1) return null;
    return view.cost + 1 + Math.floor(rng() * span);
  },
};

/**
 * Bot Lab bot: the player's own tuned strategy. marginShare is how much of the
 * ceiling-minus-cost margin it asks for, reserve is capacity it refuses to spend
 * except on fat orders, minMargin is the smallest margin it bothers with.
 */
export function makeLabBot(params) {
  const p = { marginShare: 0.35, reserve: 4, minMargin: 3, ...params };
  return {
    id: 'lab-bot', name: 'Lab Bot', tagline: 'your Bot Lab tuning',
    bid(view) {
      const margin = view.ceiling - view.cost;
      if (margin < p.minMargin) return null;
      if (view.capacityLeft - view.size < p.reserve && margin < 10 && view.ordersLeft > 4) return null;
      return clampBid(view, view.cost + Math.max(1, Math.floor(margin * p.marginShare)));
    },
  };
}

/** Every bot the arena can seat, by id. Taktik ships in two versions to compare. */
export function botCatalogue(labParams) {
  const bots = [sprintBot, margeBot, makeTaktikBot(1), makeTaktikBot(2), zufallBot];
  if (labParams) bots.push(makeLabBot(labParams));
  return bots;
}

export function botById(id, labParams) {
  return botCatalogue(labParams).find((b) => b.id === id) || sprintBot;
}
