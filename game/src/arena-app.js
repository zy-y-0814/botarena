// BotArena screens, all driven by the real duel engine (duel-engine.js):
// Arena (live duel), Replay (step a finished duel), Leaderboard (round-robin),
// Version comparison (X vs Y on identical tasks) and Developer + Bot Lab.
import { runDuel } from './duel-engine.js';
import { botById, botCatalogue } from './reference-bots.js';
import { BOT_INTERFACE_EXAMPLE, exportDuelLogJson, importDuelLogJson } from './bot-interface.js';

const $ = (id) => document.getElementById(id);
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const params = new URLSearchParams(location.search);

const lab = { marginShare: 0.35, reserve: 4, minMargin: 3 };
const state = {
  screen: 'arena',
  seed: params.get('seed') || '42',
  botX: 'taktik-v2', botY: 'sprint',
  log: null, step: 0, timer: null,
  compareX: 'taktik-v1', compareY: 'taktik-v2',
};

function bots() { return botCatalogue(lab); }
function botOptions(selected) {
  return bots().map((b) =>
    `<option value="${b.id}"${b.id === selected ? ' selected' : ''}>${esc(b.name)} — ${esc(b.tagline)}</option>`).join('');
}
function flatRows(log) {
  // One timeline of 60 rows; each row annotated with which bot sat where.
  const rows = [];
  log.legs.forEach((legRows, li) => {
    for (const r of legRows) {
      const xSeat = li === 0 ? 'A' : 'B';
      rows.push({
        ...r, xSeat,
        bidX: xSeat === 'A' ? r.bidA : r.bidB,
        bidY: xSeat === 'A' ? r.bidB : r.bidA,
        winnerBot: r.winner === null ? null : (r.winner === xSeat ? 'X' : 'Y'),
      });
    }
  });
  return rows;
}
function totalsAt(log, step) {
  // Running totals after `step` rows of the 60-row timeline.
  const rows = flatRows(log);
  let x = 0, y = 0, capX = 24, capY = 24;
  for (let i = 0; i < Math.min(step, rows.length); i++) {
    const r = rows[i];
    if (r.index === 0) { capX = 24; capY = 24; }
    if (r.winnerBot === 'X') { x += r.profit; capX -= r.size; }
    if (r.winnerBot === 'Y') { y += r.profit; capY -= r.size; }
  }
  return { x, y, capX, capY };
}
function newDuel() {
  state.log = runDuel(state.seed, botById(state.botX, lab), botById(state.botY, lab));
  state.step = 0;
  $('seedShown').textContent = state.log.seed;
  $('hashShown').textContent = state.log.hash;
}
function stopTimer() { if (state.timer) { clearInterval(state.timer); state.timer = null; } }

function botPanel(side, bot, score, capacity, bid, isWinner) {
  return `<div class="bot ${side}${isWinner ? ' winner' : ''}">
    <div class="face">${side === 'x' ? '🤖' : '🦾'}</div>
    <div class="name">${esc(bot.name)}</div><div class="tag">${esc(bot.tagline)}</div>
    <div class="big">${score} pts</div>
    <div class="meta">capacity left: ${capacity} / 24<br>hidden bid: ${bid === null || bid === undefined ? 'pass' : bid}</div>
  </div>`;
}

function renderDuelScreen(el, mode) {
  const log = state.log, rows = flatRows(log);
  const step = Math.max(0, Math.min(state.step, rows.length));
  const cur = step > 0 ? rows[step - 1] : null;
  const t = totalsAt(log, step);
  const botX = botById(log.botX, lab), botY = botById(log.botY, lab);
  const done = step >= rows.length;
  const verdict = done
    ? (log.result === 'draw' ? `Draw ${log.totals.x} – ${log.totals.y}`
      : `${esc(log.result === 'X' ? botX.name : botY.name)} wins ${log.totals.x} – ${log.totals.y}`)
    : cur ? `Leg ${cur.leg} · order ${cur.index + 1} / 30 · seats ${cur.leg === 1 ? 'as chosen' : 'swapped'}`
      : 'Ready: 30 orders, then the same 30 with seats swapped';
  el.innerHTML = `
  <div class="card">
    <div class="row">
      <div><label>BOT X</label><select id="${mode}-botx">${botOptions(state.botX)}</select></div>
      <div><label>BOT Y</label><select id="${mode}-boty">${botOptions(state.botY)}</select></div>
      <div><label>SEED</label><input type="text" id="${mode}-seed" value="${esc(state.seed)}" size="10"></div>
      <button class="btn primary" id="${mode}-new">New duel</button>
      <span class="pill">${verdict}</span>
    </div>
    <div class="versus" style="margin-top:16px">
      ${botPanel('x', botX, t.x, t.capX, cur ? cur.bidX : undefined, cur && cur.winnerBot === 'X')}
      <div class="orderbox">
        <div class="k">${cur ? `ORDER ${cur.index + 1} · LEG ${cur.leg}` : 'NEXT ORDER'}</div>
        <div class="v">${cur ? `${cur.size} units<br>ceiling ${cur.ceiling}` : '—'}</div>
        <div class="k">${cur ? `cost ${cur.cost} pts · seat ${cur.xSeat} = ${esc(botX.name)}` : ''}</div>
        <div class="why">${cur ? esc(cur.why) + (cur.winnerBot ? ` → +${cur.profit} pts` : '') : ''}</div>
      </div>
      ${botPanel('y', botY, t.y, t.capY, cur ? cur.bidY : undefined, cur && cur.winnerBot === 'Y')}
    </div>
    <div class="progress"><i style="width:${(step / rows.length) * 100}%"></i></div>
    <div class="controls">
      <button class="btn" id="${mode}-back">⏮ Step back</button>
      <button class="btn primary" id="${mode}-play">${state.timer ? '⏸ Pause' : '▶ Play'}</button>
      <button class="btn" id="${mode}-fwd">Step forward ⏭</button>
      <button class="btn" id="${mode}-end">Finish ⏩</button>
      <span class="pill">order ${step} / ${rows.length} · seed ${esc(log.seed)} · hash ${log.hash}</span>
      ${mode === 'arena' ? '<button class="btn" id="arena-replay">Open in Replay ↺</button>' : ''}
    </div>
  </div>
  <div class="card"><h3>Duel log — why every order was won or lost</h3>
    <div class="logwrap"><table><tr><th>Leg·#</th><th>Size</th><th>Ceiling</th><th>Cost</th>
    <th>${esc(botX.name)} bid</th><th>${esc(botY.name)} bid</th><th>Winner</th><th>Why</th><th>Score X–Y</th></tr>
    ${rows.slice(0, Math.max(step, 1)).map((r, i) => {
      const tt = totalsAt(log, i + 1);
      return `<tr class="${i === step - 1 ? 'cur' : ''}"><td>${r.leg}·${r.index + 1}</td><td>${r.size}</td>
      <td>${r.ceiling}</td><td>${r.cost}</td><td>${r.bidX ?? 'pass'}</td><td>${r.bidY ?? 'pass'}</td>
      <td>${r.winnerBot === 'X' ? esc(botX.name) : r.winnerBot === 'Y' ? esc(botY.name) : 'nobody'}</td>
      <td style="text-align:left;font-family:var(--font)">${esc(r.why)}</td><td>${tt.x}–${tt.y}</td></tr>`;
    }).join('')}
    </table></div></div>`;
  const rerender = () => renderDuelScreen(el, mode);
  $(mode + '-new').onclick = () => {
    stopTimer();
    state.botX = $(mode + '-botx').value; state.botY = $(mode + '-boty').value;
    state.seed = $(mode + '-seed').value.trim() || '42';
    newDuel(); rerender();
  };
  $(mode + '-back').onclick = () => { stopTimer(); state.step = Math.max(0, state.step - 1); rerender(); };
  $(mode + '-fwd').onclick = () => { stopTimer(); state.step = Math.min(rows.length, state.step + 1); rerender(); };
  $(mode + '-end').onclick = () => { stopTimer(); state.step = rows.length; rerender(); };
  $(mode + '-play').onclick = () => {
    if (state.timer) { stopTimer(); rerender(); return; }
    if (state.step >= rows.length) state.step = 0;
    state.timer = setInterval(() => {
      state.step += 1;
      if (state.step >= rows.length) stopTimer();
      rerender();
    }, 650);
    rerender();
  };
  const openReplay = $('arena-replay');
  if (openReplay) openReplay.onclick = () => showScreen('replay');
}

function renderLeague(el) {
  const roster = bots().filter((b) => b.id !== 'lab-bot');
  const table = new Map(roster.map((b) => [b.id,
    { bot: b, w: 0, d: 0, l: 0, pts: 0, score: 0, games: 0 }]));
  const fixtures = [];
  for (const a of roster) for (const b of roster) {
    if (a.id === b.id) continue;
    const log = runDuel('league:' + a.id + ':' + b.id, a, b);
    fixtures.push({ a, b, log });
    const ta = table.get(a.id), tb = table.get(b.id);
    ta.games++; tb.games++; ta.score += log.totals.x; tb.score += log.totals.y;
    if (log.result === 'X') { ta.w++; tb.l++; ta.pts += 3; }
    else if (log.result === 'Y') { tb.w++; ta.l++; tb.pts += 3; }
    else { ta.d++; tb.d++; ta.pts += 1; tb.pts += 1; }
  }
  const ranked = [...table.values()].sort((p, q) => q.pts - p.pts || q.score - p.score);
  el.innerHTML = `<div class="card"><h2>🏆 Leaderboard — round-robin, every pair in both seat orders</h2>
    <p>Each fixture is a full duel (30 orders twice, seats swapped), seeded by the pairing, so the
    table is identical on every visit. League points: 3 per win, 1 per draw.</p>
    <table><tr><th>#</th><th style="text-align:left">Bot</th><th>W</th><th>D</th><th>L</th>
    <th>League pts</th><th>Avg score</th></tr>
    ${ranked.map((r, i) => `<tr><td>${i + 1}</td><td>${i === 0 ? '👑 ' : ''}${esc(r.bot.name)}
      <span class="pill">${esc(r.bot.tagline)}</span></td><td>${r.w}</td><td>${r.d}</td><td>${r.l}</td>
      <td class="gold">${r.pts}</td><td>${(r.score / r.games).toFixed(1)}</td></tr>`).join('')}
    </table></div>
    <div class="card"><h3>Fixtures</h3><div class="logwrap"><table>
    <tr><th>Bot X</th><th>Bot Y</th><th>Score</th><th>Seed</th><th>Hash</th></tr>
    ${fixtures.map((f) => `<tr><td>${esc(f.a.name)}</td><td>${esc(f.b.name)}</td>
      <td>${f.log.totals.x}–${f.log.totals.y}</td><td>${esc(f.log.seed)}</td><td>${f.log.hash}</td></tr>`).join('')}
    </table></div></div>`;
}

function renderCompare(el) {
  const opponents = bots().filter((b) => !['lab-bot', state.compareX, state.compareY].includes(b.id)).slice(0, 3);
  const seeds = ['compare-1', 'compare-2', 'compare-3'];
  let diffTotal = 0; const changed = []; const rowsHtml = [];
  for (const opp of opponents) for (const seed of seeds) {
    const logX = runDuel(seed, botById(state.compareX, lab), opp);
    const logY = runDuel(seed, botById(state.compareY, lab), opp);
    const diff = logY.totals.x - logX.totals.x;
    diffTotal += diff;
    rowsHtml.push(`<tr><td>${esc(opp.name)}</td><td>${seed}</td><td>${logX.totals.x}–${logX.totals.y}</td>
      <td>${logY.totals.x}–${logY.totals.y}</td><td class="${diff > 0 ? 'good' : diff < 0 ? 'bad' : ''}">${diff > 0 ? '+' : ''}${diff}</td></tr>`);
    const rx = flatRows(logX), ry = flatRows(logY);
    rx.forEach((r, i) => {
      if (r.winnerBot !== ry[i].winnerBot || r.profit !== ry[i].profit) {
        changed.push({ opp: opp.name, seed, leg: r.leg, index: r.index,
          before: `${r.bidX ?? 'pass'} → ${r.winnerBot || 'nobody'} (+${r.profit})`,
          after: `${ry[i].bidX ?? 'pass'} → ${ry[i].winnerBot || 'nobody'} (+${ry[i].profit})` });
      }
    });
  }
  const nameX = botById(state.compareX, lab).name, nameY = botById(state.compareY, lab).name;
  el.innerHTML = `<div class="card"><h2>⇄ Version comparison — same opponents, same seeds, identical tasks</h2>
    <div class="row">
      <div><label>VERSION X</label><select id="cmp-x">${botOptions(state.compareX)}</select></div>
      <div><label>VERSION Y</label><select id="cmp-y">${botOptions(state.compareY)}</select></div>
      <button class="btn primary" id="cmp-run">Run comparison</button>
      <span class="pill">${esc(nameY)} vs ${esc(nameX)}: <b class="${diffTotal >= 0 ? 'good' : 'bad'}">${diffTotal > 0 ? '+' : ''}${diffTotal} pts</b> over ${opponents.length * seeds.length} duels</span>
    </div>
    <table style="margin-top:12px"><tr><th>Opponent</th><th>Seed</th><th>${esc(nameX)} score</th><th>${esc(nameY)} score</th><th>Difference</th></tr>
    ${rowsHtml.join('')}</table></div>
    <div class="card"><h3>Orders where the result changed (${changed.length})</h3>
    <div class="logwrap"><table><tr><th>Opponent</th><th>Seed</th><th>Leg·#</th><th>${esc(nameX)}</th><th>${esc(nameY)}</th></tr>
    ${changed.slice(0, 40).map((c) => `<tr><td>${esc(c.opp)}</td><td>${c.seed}</td><td>${c.leg}·${c.index + 1}</td>
      <td>${esc(c.before)}</td><td>${esc(c.after)}</td></tr>`).join('') || '<tr><td colspan="5">No order changed.</td></tr>'}
    </table></div></div>`;
  $('cmp-run').onclick = () => {
    state.compareX = $('cmp-x').value; state.compareY = $('cmp-y').value;
    renderCompare(el);
  };
}

function renderDev(el) {
  el.innerHTML = `<div class="grid2">
    <div class="card"><h2>⌘ Bot interface</h2>
      <p>A bot is a JavaScript function of the visible state: it receives
      <code>{ seed, leg, seat, orderIndex, ordersLeft, size, ceiling, cost, capacityLeft, score }</code>
      and returns one hidden integer bid, or <code>null</code> to pass. Valid only above cost,
      at or below the ceiling, with capacity to spare. Add yours beside the reference bots in
      <code>game/src/reference-bots.js</code> and list it in <code>botCatalogue</code>.</p>
      <pre>${esc(BOT_INTERFACE_EXAMPLE)}</pre>
      <h3>🧪 Bot Lab — tune your own bot, then seat it in the Arena</h3>
      <div class="slider"><span style="width:150px">Margin asked for</span>
        <input type="range" id="lab-margin" min="5" max="95" value="${lab.marginShare * 100}">
        <output id="lab-margin-out">${Math.round(lab.marginShare * 100)}%</output></div>
      <div class="slider"><span style="width:150px">Capacity reserve</span>
        <input type="range" id="lab-reserve" min="0" max="12" value="${lab.reserve}">
        <output id="lab-reserve-out">${lab.reserve}</output></div>
      <div class="slider"><span style="width:150px">Minimum margin</span>
        <input type="range" id="lab-min" min="1" max="12" value="${lab.minMargin}">
        <output id="lab-min-out">${lab.minMargin}</output></div>
      <button class="btn primary" id="lab-seat">Seat Lab Bot vs Taktik v2</button>
    </div>
    <div class="card"><h2>Duel log export / import (JSON)</h2>
      <p>Current duel: seed <b class="gold">${esc(state.log.seed)}</b> · hash <b class="gold">${state.log.hash}</b>.
      Export carries seed, bots, all 30 orders and both legs; import verifies the hash before replaying.</p>
      <textarea id="log-json" spellcheck="false">${esc(exportDuelLogJson(state.log))}</textarea>
      <div class="controls">
        <button class="btn" id="log-export">↻ Refresh export</button>
        <button class="btn" id="log-download">⬇ Download JSON</button>
        <button class="btn primary" id="log-import">Import &amp; replay</button>
        <span class="pill" id="log-msg"></span>
      </div>
    </div></div>`;
  const sync = () => {
    lab.marginShare = Number($('lab-margin').value) / 100;
    lab.reserve = Number($('lab-reserve').value);
    lab.minMargin = Number($('lab-min').value);
    $('lab-margin-out').textContent = $('lab-margin').value + '%';
    $('lab-reserve-out').textContent = lab.reserve;
    $('lab-min-out').textContent = lab.minMargin;
  };
  ['lab-margin', 'lab-reserve', 'lab-min'].forEach((id) => { $(id).oninput = sync; });
  $('lab-seat').onclick = () => {
    sync(); state.botX = 'lab-bot'; state.botY = 'taktik-v2';
    newDuel(); state.step = 18; showScreen('arena');
  };
  $('log-export').onclick = () => { $('log-json').value = exportDuelLogJson(state.log); };
  $('log-download').onclick = () => {
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([exportDuelLogJson(state.log)], { type: 'application/json' }));
    a.download = `botarena-duel-${state.log.seed}-${state.log.hash}.json`;
    a.click(); URL.revokeObjectURL(a.href);
  };
  $('log-import').onclick = () => {
    try {
      state.log = importDuelLogJson($('log-json').value);
      state.seed = state.log.seed; state.botX = state.log.botX; state.botY = state.log.botY;
      state.step = 0;
      $('seedShown').textContent = state.log.seed;
      $('hashShown').textContent = state.log.hash;
      showScreen('replay');
    } catch (err) { $('log-msg').textContent = '✗ ' + err.message; }
  };
}

function showScreen(name) {
  stopTimer();
  state.screen = name;
  document.querySelectorAll('#tabs button').forEach((b) =>
    b.classList.toggle('on', b.dataset.screen === name));
  for (const s of ['arena', 'replay', 'league', 'compare', 'dev']) {
    $('screen-' + s).classList.toggle('hidden', s !== name);
  }
  if (name === 'arena') renderDuelScreen($('screen-arena'), 'arena');
  if (name === 'replay') renderDuelScreen($('screen-replay'), 'replay');
  if (name === 'league') renderLeague($('screen-league'));
  if (name === 'compare') renderCompare($('screen-compare'));
  if (name === 'dev') renderDev($('screen-dev'));
}

document.querySelectorAll('#tabs button').forEach((b) => {
  b.onclick = () => showScreen(b.dataset.screen);
});
document.addEventListener('keydown', (e) => {
  if (state.screen !== 'arena' && state.screen !== 'replay') return;
  if (e.key === 'ArrowRight') { state.step = Math.min(60, state.step + 1); showScreen(state.screen); }
  if (e.key === 'ArrowLeft') { state.step = Math.max(0, state.step - 1); showScreen(state.screen); }
});

// Screenshot staging: ?shot=arena|replay|league|compare&seed=42 stages the real
// engine at a fixed step, so every capture is the running app, deterministically.
newDuel();
const shot = params.get('shot');
if (shot === 'replay') { state.step = 41; showScreen('replay'); }
else if (shot === 'league') showScreen('league');
else if (shot === 'compare') showScreen('compare');
else { state.step = shot === 'arena' ? 14 : 0; showScreen('arena'); }
