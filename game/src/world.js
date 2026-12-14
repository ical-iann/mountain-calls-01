// The pass itself: nine connected regions in a 3x3 climb, one quest chosen
// by the seed, gear placed so it gates the danger ahead of it, and a storm
// that rewrites every region for the walk back down.

import { makeRng } from './rng.js';

export const W = 38;
export const H = 17;

export const REGIONS = [
  'Trailhead Pines', 'Clue Cairn', 'Wolf Ledges',
  'Scree Gallery', 'The Dark Hollow', 'Chasm of Bells',
  'Icefall Steps', 'Shrine of Salt', 'The Summit Throat',
];

export const QUESTS = [
  { id: 'relic', verb: 'Recover the relic', thing: 'the Sun Relic', glyph: '*',
    need: 'rope', needName: 'Climbing Rope',
    clue: 'The cairn carving is true: the Sun Relic rests in Region 9, past the chasm. Carry a rope.' },
  { id: 'curse', verb: 'Break the curse', thing: 'the Salt Shrine', glyph: '&',
    need: 'salt', needName: 'Bag of Salt',
    clue: 'The cairn carving is true: the curse knots at the Salt Shrine in Region 8. Carry salt, not steel.' },
  { id: 'beast', verb: 'Drive out the beast', thing: 'the Pass Beast', glyph: 'B',
    need: 'bell', needName: 'Silver Bell',
    clue: 'The cairn carving is true: the Pass Beast dens in Region 9 and fears a silver bell.' },
];

export const GEAR = {
  crampons: { glyph: 'c', name: 'Crampons', use: 'walk ice ~ without sliding; +1 damage on ^' },
  lantern:  { glyph: 'l', name: 'Storm Lantern', use: 'lights the Dark Hollow; wraiths keep their distance' },
  rope:     { glyph: 'r', name: 'Climbing Rope', use: 'cross the chasm : and climb scree safely' },
  salt:     { glyph: 's', name: 'Bag of Salt', use: 'breaks the curse; throw to blind a chanter' },
  bell:     { glyph: 'b', name: 'Silver Bell', use: 'drives out the Beast; ring to scatter wolves' },
  shield:   { glyph: 'o', name: 'Pine Shield', use: 'Guard blocks all damage and earns Focus' },
  spear:    { glyph: '/', name: 'Long Spear', use: 'strike from 2 tiles; shove pushes 2 tiles' },
  ration:   { glyph: '%', name: 'Trail Ration', use: 'eat (u) to heal 5 — but a turn passes' },
};

const ENEMY_KINDS = {
  wolf:   { glyph: 'w', name: 'Pass Wolf', hp: 4, dmg: 2, tell: 'crouches — it will LUNGE in a line' },
  archer: { glyph: 'a', name: 'Crag Archer', hp: 3, dmg: 2, tell: 'aims — it will SHOOT along the line' },
  golem:  { glyph: 'G', name: 'Scree Golem', hp: 8, dmg: 3, tell: 'raises both fists — SLAM hits all adjacent tiles' },
  wraith: { glyph: 'W', name: 'Hollow Wraith', hp: 4, dmg: 2, tell: 'chants — CURSE drains 2 unless you break sight' },
};

function blankGrid(rng, region) {
  const grid = [];
  for (let y = 0; y < H; y++) {
    const row = [];
    for (let x = 0; x < W; x++) {
      const edge = x === 0 || y === 0 || x === W - 1 || y === H - 1;
      row.push(edge ? '#' : '.');
    }
    grid.push(row);
  }
  // Rock ribs and ledges, kept away from the middle lane so a path exists.
  for (let i = 0; i < 26; i++) {
    const x = rng.int(2, W - 3), y = rng.int(2, H - 3);
    if (Math.abs(y - 8) <= 1) continue;
    grid[y][x] = rng.pick(['#', '#', '^', '^', '%', ',']);
  }
  const paint = (ch, n, yLo = 2, yHi = H - 3) => {
    for (let i = 0; i < n; i++) {
      const x = rng.int(3, W - 4), y = rng.int(yLo, yHi);
      if (grid[y][x] === '.') grid[y][x] = ch;
    }
  };
  if (region === 2) paint('%', 14);            // pine cover vs archers
  if (region === 3) paint('^', 12);            // high ground
  if (region === 4) paint('~', 22);            // dark hollow: black water
  if (region === 6) paint('~', 30);            // icefall
  if (region === 7) paint(',', 16);            // salt flats, scree
  paint('x', 3);                               // old hunter traps
  return grid;
}

function exitsFor(region) {
  const col = region % 3, row = Math.floor(region / 3);
  const exits = [];
  if (col < 2) exits.push({ x: W - 1, y: 8, to: region + 1, label: '>' });
  if (col > 0) exits.push({ x: 0, y: 8, to: region - 1, label: '<' });
  if (row < 2) exits.push({ x: 19, y: H - 1, to: region + 3, label: 'v' });
  if (row > 0) exits.push({ x: 19, y: 0, to: region - 3, label: '^' });
  return exits;
}

export function buildPass(seedText) {
  const rng = makeRng(seedText);
  const quest = QUESTS[Math.abs([...String(seedText)].reduce((a, c) => a + c.charCodeAt(0), 0)) % 3];
  const regions = REGIONS.map((name, i) => {
    const grid = blankGrid(rng, i);
    const exits = exitsFor(i);
    for (const e of exits) grid[e.y][e.x] = e.label;
    if (i === 5) { // Chasm of Bells: a cut across the whole region
      for (let y = 1; y < H - 1; y++) grid[y][20] = ':';
      grid[8][20] = ':'; // rope crosses here; without it, no way east
    }
    if (i === 6) for (let x = 4; x < W - 4; x++) if (grid[8][x] === '.') grid[8][x] = '~';
    return { name, grid, exits, items: [], foes: [], seen: i === 0 };
  });
  const put = (region, id, x, y) => regions[region].items.push({ id, x, y });
  // Gear lies BEFORE the danger it answers — that ordering is the game.
  put(0, 'ration', 8, 5);
  put(1, rng.pick(['shield', 'spear']), 10, 6);
  put(2, 'crampons', 26, 5);
  put(3, 'lantern', 9, 11);
  put(4, quest.need === 'rope' ? 'salt' : 'rope', 27, 11);
  put(5, quest.need, 6, 5);                    // the quest gear, west of the chasm
  put(6, 'ration', 30, 12);
  put(7, quest.need === 'salt' ? 'bell' : 'salt', 12, 5);
  const foe = (region, kind, x, y) => {
    const k = ENEMY_KINDS[kind];
    regions[region].foes.push({ kind, glyph: k.glyph, name: k.name, hp: k.hp, maxHp: k.hp,
      dmg: k.dmg, tell: k.tell, x, y, phase: 0, awake: true });
  };
  foe(2, 'wolf', 24, 8); foe(2, 'wolf', 29, 6);
  foe(3, 'archer', 28, 8); foe(3, 'wolf', 20, 12);
  foe(4, 'wraith', 24, 8); foe(4, 'wraith', 30, 5);
  foe(5, 'archer', 27, 8); foe(5, 'golem', 30, 11);
  foe(6, 'wolf', 24, 8); foe(6, 'archer', 31, 6);
  foe(7, 'wraith', 26, 8); foe(7, 'golem', 30, 8);
  foe(8, 'golem', 26, 8); foe(8, 'archer', 31, 5);
  if (quest.id === 'beast') foe(8, 'golem', 29, 11);
  const goalRegion = quest.id === 'curse' ? 7 : 8;
  return { seed: String(seedText), quest, regions, goalRegion,
           goal: { x: 33, y: 8 }, clueRegion: 1 };
}

// The storm rewrites the pass for the return: flood, rockfall, a new
// shortcut, and the survivors move to the trail. Old safe lanes close.
export function stormChanges(pass) {
  const notes = [];
  pass.regions.forEach((r, i) => {
    for (let y = 1; y < H - 1; y++) for (let x = 1; x < W - 1; x++) {
      if (r.grid[y][x] === '.' && (x * 7 + y * 13 + i) % 11 === 0) r.grid[y][x] = '~';
      if (r.grid[y][x] === '%' && i % 2 === 0) r.grid[y][x] = ',';
    }
    if (i !== 0) { r.grid[8][14] = '#'; r.grid[7][14] = '#'; } // rockfall on the old lane
    r.grid[12][10] = '='; r.grid[12][11] = '='; r.grid[12][12] = '='; // new shortcut ledge
    r.foes.forEach((f) => { f.hp = Math.min(f.maxHp, f.hp + 1); f.y = 8; });
  });
  notes.push('Storm: meltwater floods low tiles (~), rockfall seals the old lane (# at the waist),');
  notes.push('a fresh ledge (=) opens low in every region, and survivors now wait on the trail.');
  return notes;
}
