// When the Mountain Calls — turn engine and screen.
// One keyboard turn at a time. Every ordinary encounter is a readable
// choice: each foe shows its intent a turn early, the ground itself is a
// weapon (high ^, cover %, ice ~, traps x, chasm :), and the gear in your
// pack decides which answers you even have. Death ends the run.

import { W, H, REGIONS, GEAR, buildPass, stormChanges } from './world.js';

const $ = (id) => document.getElementById(id);
const params = new URLSearchParams(location.search);
let pass, me, turn, phase, log, over, clueSeen, facing;

function newRun(seed) {
  pass = buildPass(seed);
  me = { region: 0, x: 3, y: 8, hp: 12, maxHp: 12, focus: 0, stones: 3,
         pack: [], guarding: false };
  turn = 0; phase = 'out'; over = ''; clueSeen = false; facing = [1, 0];
  log = ['The pass is nine regions. One quest. Gear gates the danger ahead.',
         'Read each foe\u2019s intent, then choose — ground and gear beat raw damage.'];
  $('seed').value = seed;
  draw();
}

const region = () => pass.regions[me.region];
const tile = (x, y) => region().grid[y]?.[x] ?? '#';
const has = (id) => me.pack.includes(id);
const foeAt = (x, y) => region().foes.find((f) => f.hp > 0 && f.x === x && f.y === y);
const itemAt = (x, y) => region().items.find((i) => i.x === x && i.y === y);
const say = (s) => { log.unshift(s); log = log.slice(0, 6); };
const dist = (f) => Math.abs(f.x - me.x) + Math.abs(f.y - me.y);

function passable(x, y, forFoe = false) {
  const t = tile(x, y);
  if (t === '#') return false;
  if (t === ':' && (forFoe || !has('rope'))) return false;
  return x >= 0 && y >= 0 && x < W && y < H;
}

// Telegraphs: the tiles a foe will hurt next turn, shown before it acts.
function dangerTiles() {
  const danger = new Map();
  for (const f of region().foes) {
    if (f.hp <= 0 || f.phase !== 1) continue;
    if (f.kind === 'wolf' || f.kind === 'archer') {
      const dx = Math.sign(me.x - f.x), dy = Math.sign(me.y - f.y);
      const straight = dx === 0 || dy === 0;
      if (!straight) continue;
      for (let i = 1; i <= 6; i++) {
        const x = f.x + dx * i, y = f.y + dy * i;
        if (tile(x, y) === '#') break;
        danger.set(x + ',' + y, f);
        if (tile(x, y) === '%') break; // pine cover stops the shot / lunge
      }
    } else if (f.kind === 'golem') {
      for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++)
        danger.set((f.x + dx) + ',' + (f.y + dy), f);
    } else if (f.kind === 'wraith' && dist(f) <= 5) {
      // The curse needs line-of-sight: rock # or pine cover % between
      // the wraith and the player breaks it, so breaking sight behind
      // cover is a real answer, as the choice panel promises.
      const steps = Math.max(Math.abs(me.x - f.x), Math.abs(me.y - f.y));
      let blocked = false;
      for (let i = 1; i < steps; i++) {
        const x = Math.round(f.x + (me.x - f.x) * i / steps);
        const y = Math.round(f.y + (me.y - f.y) * i / steps);
        if (tile(x, y) === '#' || tile(x, y) === '%') { blocked = true; break; }
      }
      if (!blocked) danger.set(me.x + ',' + me.y, f);
    }
  }
  return danger;
}

function hurt(amount, why) {
  if (me.guarding) {
    amount = has('shield') ? 0 : Math.max(0, amount - 2);
    me.focus = Math.min(3, me.focus + 1);
    say(`Guard holds against ${why} — Focus ${me.focus}/3. Spend it: strike harder, shove farther.`);
  }
  me.hp -= amount;
  if (amount > 0) say(`${why} hits you for ${amount}. HP ${Math.max(0, me.hp)}/${me.maxHp}.`);
  if (me.hp <= 0) {
    over = 'dead';
    say('DEATH ENDS THE RUN. The mountain keeps the pass. Press R for a new crossing.');
  }
}

function foeTurn() {
  if (over) return;
  for (const f of region().foes) {
    if (f.hp <= 0) continue;
    if (f.kind === 'wraith' && has('lantern') && dist(f) <= 2) {
      f.x += Math.sign(f.x - me.x); say('Lantern-light pushes the wraith back.');
      continue;
    }
    if (f.phase === 1) { // the telegraphed blow lands
      const danger = dangerTiles();
      if (danger.has(me.x + ',' + me.y)) hurt(f.dmg, f.name);
      else say(`${f.name}\u2019s ${f.kind === 'golem' ? 'slam' : f.kind === 'wraith' ? 'curse' : f.kind === 'archer' ? 'shot' : 'lunge'} misses — your positioning answered it.`);
      f.phase = 0;
      if (over) return;
      continue;
    }
    const aligned = f.x === me.x || f.y === me.y;
    const inRange = f.kind === 'golem' ? dist(f) <= 2
      : f.kind === 'wraith' ? dist(f) <= 5
      : aligned && dist(f) <= 6;
    if (inRange && dist(f) <= 7) {
      f.phase = 1;
      say(`! ${f.name} ${f.tell}. Red tiles are where it lands — move, guard, shove or break the line.`);
    } else if (dist(f) <= 9) {
      const dx = Math.sign(me.x - f.x), dy = Math.sign(me.y - f.y);
      const step = Math.abs(me.x - f.x) >= Math.abs(me.y - f.y) ? [dx, 0] : [0, dy];
      const nx = f.x + step[0], ny = f.y + step[1];
      if (passable(nx, ny, true) && !foeAt(nx, ny) && !(nx === me.x && ny === me.y)) {
        f.x = nx; f.y = ny;
        if (tile(nx, ny) === 'x') { f.hp -= 3; region().grid[ny][nx] = '.'; say(`Trap x snaps on the ${f.name} (-3). Baiting works.`); }
      }
    }
  }
}

function endTurn() {
  turn++;
  foeTurn();
  me.guarding = false;
  draw();
}

function strike(f, bonus = 0) {
  const high = tile(me.x, me.y) === '^' ? 1 : 0;
  const dmg = 2 + high + bonus + (me.focus > 0 ? 1 : 0);
  if (me.focus > 0) me.focus--;
  f.hp -= dmg;
  say(`You strike the ${f.name} for ${dmg}${high ? ' (high ground ^)' : ''}. ${f.hp > 0 ? `It has ${f.hp} HP.` : 'It falls.'}`);
  if (f.hp <= 0 && f.kind === 'wolf') me.stones++;
}

function tryMove(dx, dy) {
  if (over) return;
  facing = [dx, dy];
  const nx = me.x + dx, ny = me.y + dy;
  const f = foeAt(nx, ny);
  if (f) { strike(f); return endTurn(); }
  if (has('spear')) {
    const f2 = foeAt(me.x + dx * 2, me.y + dy * 2);
    if (f2 && tile(nx, ny) !== '#') { say('Long Spear reaches over the gap.'); strike(f2); return endTurn(); }
  }
  const exit = region().exits.find((e) => e.x === nx && e.y === ny);
  if (exit) {
    me.region = exit.to;
    region().seen = true;
    me.x = nx === 0 ? W - 2 : nx === W - 1 ? 1 : nx;
    me.y = ny === 0 ? H - 2 : ny === H - 1 ? 1 : ny;
    say(`Region ${me.region + 1}/9 — ${region().name}. ${phase === 'return' ? 'The storm has changed it.' : ''}`);
    if (me.region === pass.clueRegion && !clueSeen) {
      clueSeen = true;
      say('CLUE (true): ' + pass.quest.clue);
    }
    return endTurn();
  }
  if (!passable(nx, ny)) {
    say(tile(nx, ny) === ':' ? 'A chasm : — no crossing without the Climbing Rope (find it west of here).'
      : 'Rock #. The map reads at a glance: go around, or use the ground.');
    return draw();
  }
  me.x = nx; me.y = ny;
  const t = tile(nx, ny);
  if (t === '~' && !has('crampons')) {
    const sx = nx + dx, sy = ny + dy;
    if (passable(sx, sy) && !foeAt(sx, sy)) { me.x = sx; me.y = sy; say('Ice ~ slides you one extra tile — Crampons would have held.'); }
    else say('Ice ~, no grip. Crampons (Region 3) make this safe ground.');
  }
  if (t === 'x') { region().grid[ny][nx] = '.'; hurt(2, 'Hunter trap'); }
  if (me.region === 4 && !has('lantern')) say('The Dark Hollow: without a Storm Lantern (Region 4 ledge) wraiths close unseen.');
  const it = itemAt(me.x, me.y);
  if (it) say(`Gear here: ${GEAR[it.id].name} ${GEAR[it.id].glyph} — ${GEAR[it.id].use}. Press G to take${me.pack.length >= 4 ? ' (pack full: 1-4 drops a slot first)' : ''}.`);
  checkGoal();
  endTurn();
}

function checkGoal() {
  if (phase !== 'out' || me.region !== pass.goalRegion) return;
  if (me.x !== pass.goal.x || me.y !== pass.goal.y) return;
  const q = pass.quest;
  if (!has(q.need)) {
    say(`${q.thing} is here, but you lack the ${q.needName}. The clue was true — go back for it.`);
    return;
  }
  phase = 'return';
  say(`QUEST DONE: ${q.verb.toLowerCase()} — settled with the ${q.needName}. Now turn back.`);
  for (const n of stormChanges(pass)) say(n);
  say('RETURN: reach Region 1 and step west out of the pass to win. It is not the pass you crossed.');
}

function act(key) {
  if (key === 'r') return newRun($('seed').value || 'CALLS-7');
  if (over) return;
  const dirs = { arrowup: [0, -1], w: [0, -1], k: [0, -1], arrowdown: [0, 1], s: [0, 1], j: [0, 1],
    arrowleft: [-1, 0], a: [-1, 0], h: [-1, 0], arrowright: [1, 0], d: [1, 0], l: [1, 0],
    q: [-1, -1], e: [1, -1], z: [-1, 1], c: [1, 1] };
  if (dirs[key]) return tryMove(...dirs[key]);
  if (key === '.' || key === ' ') { say('You wait — baiting the telegraphed blow, or letting it waste itself.'); return endTurn(); }
  if (key === 'g') { // guard, or grab gear underfoot
    const it = itemAt(me.x, me.y);
    if (it && me.pack.length < 4) {
      me.pack.push(it.id);
      region().items = region().items.filter((i) => i !== it);
      say(`Took ${GEAR[it.id].name}. Pack ${me.pack.length}/4 — every slot is a decision.`);
      return endTurn();
    }
    me.guarding = true;
    say(has('shield') ? 'Guard behind the Pine Shield: no damage, +Focus.' : 'Guard: -2 damage, +Focus. A real answer to a telegraph.');
    return endTurn();
  }
  if (key === 'f') { // shove the foe you face
    const f = foeAt(me.x + facing[0], me.y + facing[1]);
    if (!f) { say('Shove needs a foe in front of you (move toward it first to face it).'); return draw(); }
    const reach = has('spear') || me.focus > 0 ? 2 : 1;
    if (me.focus > 0) me.focus--;
    for (let i = 0; i < reach; i++) {
      const nx = f.x + facing[0], ny = f.y + facing[1];
      if (tile(nx, ny) === ':' || tile(nx, ny) === '~') { f.hp -= 4; f.x = nx; f.y = ny; say(`Shoved the ${f.name} into the ${tile(nx, ny) === ':' ? 'chasm' : 'ice'} (-4). Terrain is a weapon.`); break; }
      if (tile(nx, ny) === 'x') { f.hp -= 3; f.x = nx; f.y = ny; region().grid[ny][nx] = '.'; say(`Shoved the ${f.name} onto a trap x (-3).`); break; }
      if (!passable(nx, ny, true) || foeAt(nx, ny)) { f.hp -= 1; say(`Shoved the ${f.name} into rock (-1) and broke its intent.`); break; }
      f.x = nx; f.y = ny;
    }
    f.phase = 0;
    return endTurn();
  }
  if (key === 't') { // throw a stone at the nearest foe
    const foes = region().foes.filter((f) => f.hp > 0).sort((a, b) => dist(a) - dist(b));
    if (!foes.length || me.stones <= 0) { say(me.stones <= 0 ? 'No stones left.' : 'Nothing to throw at.'); return draw(); }
    me.stones--;
    const f = foes[0];
    f.hp -= 1; f.phase = 0;
    say(`Stone cracks the ${f.name} (-1) and breaks its telegraphed intent. Stones left ${me.stones}.`);
    return endTurn();
  }
  if (key === 'u') {
    if (has('bell') && region().foes.some((f) => f.hp > 0 && f.kind === 'wolf')) {
      region().foes.forEach((f) => { if (f.kind === 'wolf') { f.x = Math.min(W - 2, f.x + 3); f.phase = 0; } });
      say('Silver Bell rings — wolves scatter east. Gear answers whole encounters.');
      return endTurn();
    }
    if (has('ration')) {
      me.pack = me.pack.filter((p) => p !== 'ration');
      me.hp = Math.min(me.maxHp, me.hp + 5);
      say(`You eat the Trail Ration (+5 HP) — but the turn passes and intents advance.`);
      return endTurn();
    }
    say('Nothing usable: a ration heals, the bell scatters wolves, salt breaks the curse at the shrine.');
    return draw();
  }
  if (['1', '2', '3', '4'].includes(key)) {
    const id = me.pack[Number(key) - 1];
    if (!id) return draw();
    me.pack.splice(Number(key) - 1, 1);
    region().items.push({ id, x: me.x, y: me.y });
    say(`Dropped ${GEAR[id].name} to free a slot. Choosing what NOT to carry is the choice.`);
    return endTurn();
  }
  if (key === 'n') return newRun('CALLS-' + Math.floor(Math.random() * 9000 + 1000));
}

function esc(s) { return s.replace(/&/g, '&amp;').replace(/</g, '&lt;'); }

function draw() {
  const q = pass.quest;
  $('quest').innerHTML =
    `<b>QUEST (seed ${esc(pass.seed)}): ${q.verb}.</b> ` +
    (clueSeen ? `True clue: ${esc(q.clue)}` : 'A true clue waits at the cairn in Region 2 — it never lies.') +
    ` &nbsp;<span class="gold">${phase === 'return' ? 'RETURN WEST — the pass has changed behind you.' : `Gear that gates it: ${q.needName}.`}</span>`;
  const danger = dangerTiles();
  let html = '';
  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) {
      let ch = tile(x, y), cls = '';
      const it = itemAt(x, y), f = foeAt(x, y);
      if (ch === '#') cls = 'wall'; else if (ch === '~' || ch === ':') cls = 'water';
      else if (ch === '%') cls = 'cover'; else if (ch === '^') cls = 'high';
      else if ('<>v='.includes(ch)) cls = 'exit';
      if (danger.has(x + ',' + y)) cls = 'danger';
      if (it) { ch = GEAR[it.id].glyph; cls = 'gear'; }
      if (me.region === pass.goalRegion && x === pass.goal.x && y === pass.goal.y && phase === 'out') { ch = q.glyph; cls = 'goal'; }
      if (f) { ch = f.glyph; cls = 'foe'; }
      if (x === me.x && y === me.y) { ch = '@'; cls = 'at'; }
      html += cls ? `<span class="${cls}">${esc(ch)}</span>` : esc(ch);
    }
    html += '\n';
  }
  $('map').innerHTML = html;
  const mini = REGIONS.map((n, i) => i === me.region ? `[${i + 1}]` : pass.regions[i].seen ? ` ${i + 1} ` : ' ? ').join(' ');
  $('status').innerHTML =
    `<h2>REGION ${me.region + 1}/9 — ${esc(region().name).toUpperCase()} ${phase === 'return' ? '· STORM RETURN' : ''}</h2>` +
    `Pass: ${mini}<br>HP <b class="${me.hp <= 4 ? 'bad' : 'good'}">${Math.max(0, me.hp)}/${me.maxHp}</b>` +
    ` · Focus ${me.focus}/3 · Stones ${me.stones} · Turn ${turn}` +
    (over === 'dead' ? '<br><b class="bad">DEAD — the run has ended. R restarts.</b>' : '') +
    (over === 'won' ? '<br><b class="good">YOU CROSSED AND RETURNED. The mountain called; you answered.</b>' : '');
  const near = region().foes.filter((f) => f.hp > 0).sort((a, b) => dist(a) - dist(b))[0];
  $('choice').innerHTML = '<h2>ORDINARY ENCOUNTER — READ THE INTENT, CHOOSE</h2>' + (near
    ? `<b class="bad">${near.glyph} ${near.name}</b> HP ${near.hp}/${near.maxHp}, ${dist(near)} tiles away` +
      (near.phase === 1 ? ` — <b>! ${esc(near.tell)}</b><br>` : ' — closing in; its intent shows a turn early.<br>') +
      `1. <b>Step off the red tiles</b> / behind pine % or rock #<br>` +
      `2. <b>Guard (G)</b> ${has('shield') ? 'behind shield: 0 damage' : '-2 damage'} and gain Focus<br>` +
      `3. <b>Shove (F)</b> it into chasm :, ice ~, trap x or rock<br>` +
      `4. <b>Throw stone (T)</b> to break its intent · strike from ^ for +1`
    : 'No foe here. The choice is gear: carry at most 4 — what opens the way ahead?');
  $('pack').innerHTML = '<h2>PACK ' + me.pack.length + '/4 — GEAR IS THE DECISION</h2>' +
    (me.pack.length ? me.pack.map((id, i) => `${i + 1}. <span class="gold">${GEAR[id].glyph} ${GEAR[id].name}</span> — ${GEAR[id].use}`).join('<br>')
      : '<span class="dim">Empty. Gear lies before the danger it answers.</span>') +
    '<br><span class="dim">Legend: @ you · # rock · ^ high (+1 dmg) · % pine cover · ~ ice/water · : chasm · x trap · &gt;&lt;v exits · = storm ledge</span>';
  $('log').innerHTML = log.map(esc).join('<br>');
  $('keys').innerHTML =
    '<kbd>Arrows</kbd>/<kbd>WASD</kbd> move &amp; bump-strike · <kbd>.</kbd> wait/bait · <kbd>G</kbd> guard or grab gear · ' +
    '<kbd>F</kbd> shove · <kbd>T</kbd> throw stone · <kbd>U</kbd> use ration/bell · <kbd>1-4</kbd> drop gear · ' +
    '<kbd>R</kbd> restart · <kbd>N</kbd> new seed &nbsp;·&nbsp; Original ASCII art; no external assets.';
  if (phase === 'return' && me.region === 0 && me.x <= 1 && !over) {
    over = 'won';
    say('YOU CROSSED AND RETURNED through the changed pass.');
    draw();
  }
}

// Screenshot staging (?shot=1..4): real states of this same game, set up
// deterministically so the cover shows an ordinary encounter mid-choice.
function setupShot(n) {
  if (n === 1) { // wolf + archer telegraphs, gear in pack, clue known
    me.region = 2; me.x = 18; me.y = 8; clueSeen = true;
    me.pack = ['shield', 'crampons']; me.hp = 10; me.focus = 1;
    region().seen = true;
    region().foes[0].x = 22; region().foes[0].y = 8; region().foes[0].phase = 1;
    region().foes[1].x = 18; region().foes[1].y = 3; region().foes[1].phase = 1;
    say('! Pass Wolf crouches — it will LUNGE in a line. Red tiles are where it lands.');
    say('A second wolf aims down the column. Pine % or one step sideways breaks both lines.');
  } else if (n === 2) { // chasm gate: rope decision, full pack
    me.region = 5; me.x = 16; me.y = 8; clueSeen = true;
    me.pack = ['lantern', 'crampons', 'shield', 'ration'];
    region().items.push({ id: pass.quest.need, x: 15, y: 8 });
    say(`Chasm : ahead. The ${pass.quest.needName} lies here, but your pack is full 4/4.`);
    say('Drop something (1-4) or turn back? Gear you carry decides the crossing.');
  } else if (n === 3) { // storm return, changed pass
    phase = 'return'; clueSeen = true;
    stormChanges(pass);
    me.region = 6; me.x = 16; me.y = 8; me.hp = 8;
    me.pack = ['crampons', 'rope', pass.quest.need];
    say('QUEST DONE — now return west. The pass has changed behind you.');
    say('Storm: flood ~, rockfall # on the old lane, new ledge =, foes on the trail.');
  } else if (n === 4) { // summit goal in sight
    me.region = pass.goalRegion; me.x = 28; me.y = 8; clueSeen = true;
    me.pack = [pass.quest.need, 'crampons', 'lantern']; me.hp = 9;
    say(`${pass.quest.thing} ${pass.quest.glyph} is in sight — and so is its guardian.`);
    say(`You carry the ${pass.quest.needName} the true clue named. Finish it, then face the changed pass back.`);
  }
  draw();
}

document.addEventListener('keydown', (ev) => {
  if (ev.target.id === 'seed') {
    if (ev.key === 'Enter') newRun($('seed').value.trim() || 'CALLS-7');
    return;
  }
  const key = ev.key.toLowerCase();
  if (['arrowup', 'arrowdown', 'arrowleft', 'arrowright', ' '].includes(key)) ev.preventDefault();
  act(key);
});

newRun(params.get('seed') || 'CALLS-7');
const shot = Number(params.get('shot') || 0);
if (shot >= 1 && shot <= 4) setupShot(shot);
