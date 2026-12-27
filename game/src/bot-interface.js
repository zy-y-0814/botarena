// The BotArena bot interface and the duel-log export / import.
// A bot is a JavaScript object { id, name, bid(view) }. bid receives only the
// visible state and returns one hidden integer bid, or null to pass:
//
//   view = {
//     seed,          // duel seed (text)
//     leg,           // 1 or 2 (the order sequence is played twice, seats swapped)
//     seat,          // 'A' or 'B' this leg; seat A wins equal bids
//     orderIndex,    // 0..29
//     ordersLeft,    // including this order
//     size,          // capacity units this order needs, 1..5
//     ceiling,       // price ceiling in points, 8..28
//     cost,          // 3 points per capacity unit: cost = 3 * size
//     capacityLeft,  // your remaining capacity (starts at 24 each leg)
//     score,         // your running score this leg
//   }
//
// A bid is valid only if cost < bid <= ceiling and capacityLeft >= size.
// Lowest valid bid wins the order and earns bid - cost. To add a bot, write one
// object like the reference bots in reference-bots.js and add it to botCatalogue.
import { duelLogHash } from './duel-engine.js';

export const BOT_INTERFACE_EXAMPLE = `export const myBot = {
  id: 'my-bot',
  name: 'My Bot',
  bid(view) {
    if (view.capacityLeft < view.size) return null; // pass
    const margin = view.ceiling - view.cost;
    if (margin < 3) return null;
    return view.cost + Math.max(1, Math.floor(margin * 0.4));
  },
};`;

/** Check a candidate bot object against the interface; returns a list of problems. */
export function validateBotInterface(bot) {
  const problems = [];
  if (!bot || typeof bot !== 'object') return ['bot is not an object'];
  if (typeof bot.id !== 'string' || !bot.id) problems.push('bot.id must be a non-empty string');
  if (typeof bot.name !== 'string' || !bot.name) problems.push('bot.name must be a non-empty string');
  if (typeof bot.bid !== 'function') problems.push('bot.bid(view) must be a function');
  return problems;
}

/** Export a full duel log as pretty JSON text (seed, bots, orders, both legs, hash). */
export function exportDuelLogJson(log) {
  return JSON.stringify(log, null, 2);
}

/**
 * Import a duel log from JSON text. Verifies the format tag and that the stored
 * hash matches the log's contents, so a tampered or truncated log is refused.
 */
export function importDuelLogJson(text) {
  let log;
  try { log = JSON.parse(text); } catch { throw new Error('not valid JSON'); }
  if (!log || log.format !== 'botarena-duel/1') throw new Error('not a botarena-duel/1 log');
  if (!Array.isArray(log.orders) || log.orders.length !== 30) throw new Error('log must hold 30 orders');
  if (!Array.isArray(log.legs) || log.legs.length !== 2) throw new Error('log must hold 2 legs');
  if (duelLogHash(log) !== log.hash) throw new Error('log hash does not match its contents');
  return log;
}
