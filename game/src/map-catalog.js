// 8 handcrafted tactical maps and 12 encounters across 4 objective types.
// Tile legend:
//   '.' = floor      '^' = high ground (+1 range, +1 DMG)
//   '#' = wall       '~' = water (+1 move cost)
//   'S' = shrine     'B' = oil barrel (ignites 3x3 light for 2 rounds)

export const TILE_CHAR_MAP = {
  '.': 'floor',
  '^': 'high',
  '#': 'wall',
  '~': 'water',
  'S': 'shrine',
  'B': 'barrel',
};

export const OBJECTIVE_TYPES = {
  defeat_all: { id: 'defeat_all', label: 'Defeat All', icon: 'sword' },
  reach_shrine: { id: 'reach_shrine', label: 'Light Shrine', icon: 'shrine' },
  survive_rounds: { id: 'survive_rounds', label: 'Survive 6 Rounds', icon: 'hourglass' },
  protect_keeper: { id: 'protect_keeper', label: 'Protect Keeper', icon: 'lantern' },
};

export const MAPS = [
  {
    id: 'wickgate',
    name: 'Wickgate Causeway',
    subtitle: 'Flooded bridge & oil kegs',
    difficulty: 1,
    rows: [
      '....~~..^.',
      '..B.~~....',
      '....#..B..',
      '.^....S...',
      '....B..#..',
      '....~~.^..',
      '..^.~.....',
      '.......B..',
    ],
    playerSpawns: [
      { typeId: 'keeper', x: 1, y: 3 },
      { typeId: 'warden', x: 2, y: 2 },
      { typeId: 'sighter', x: 1, y: 4 },
      { typeId: 'runner', x: 2, y: 5 },
      { typeId: 'monk', x: 0, y: 3 },
    ],
    enemySpawns: [
      { typeId: 'warden', x: 6, y: 2 },
      { typeId: 'sighter', x: 8, y: 0 },
      { typeId: 'runner', x: 7, y: 5 },
      { typeId: 'mirror', x: 8, y: 3 },
      { typeId: 'monk', x: 9, y: 4 },
      { typeId: 'keeper', x: 8, y: 6 },
    ],
  },
  {
    id: 'saltbell',
    name: 'Saltbell Courtyard',
    subtitle: 'Walled cloister & unlit shrine',
    difficulty: 2,
    rows: [
      '..#....#..',
      '.^..B....^',
      '....##....',
      '..B.S..B..',
      '....##....',
      '.^....B..^',
      '..#....#..',
      '....~~....',
    ],
    playerSpawns: [
      { typeId: 'keeper', x: 1, y: 3 },
      { typeId: 'warden', x: 2, y: 2 },
      { typeId: 'monk', x: 1, y: 4 },
      { typeId: 'mirror', x: 2, y: 4 },
      { typeId: 'runner', x: 0, y: 2 },
    ],
    enemySpawns: [
      { typeId: 'warden', x: 7, y: 2 },
      { typeId: 'warden', x: 7, y: 4 },
      { typeId: 'sighter', x: 9, y: 1 },
      { typeId: 'monk', x: 8, y: 3 },
      { typeId: 'runner', x: 8, y: 5 },
      { typeId: 'mirror', x: 6, y: 6 },
    ],
  },
  {
    id: 'cinder_kilns',
    name: 'Cinder Kilns',
    subtitle: 'Oil-barrel alleys & kilns',
    difficulty: 2,
    rows: [
      '.^..#...^.',
      '..B...B...',
      '....^.....',
      '.#..B..#..',
      '...S..B...',
      '..^...#...',
      '.B...B...^',
      '....~~....',
    ],
    playerSpawns: [
      { typeId: 'keeper', x: 1, y: 4 },
      { typeId: 'runner', x: 2, y: 3 },
      { typeId: 'sighter', x: 1, y: 0 },
      { typeId: 'warden', x: 2, y: 5 },
      { typeId: 'mirror', x: 0, y: 4 },
    ],
    enemySpawns: [
      { typeId: 'runner', x: 7, y: 1 },
      { typeId: 'warden', x: 7, y: 3 },
      { typeId: 'sighter', x: 8, y: 0 },
      { typeId: 'keeper', x: 8, y: 4 },
      { typeId: 'mirror', x: 7, y: 6 },
      { typeId: 'monk', x: 9, y: 5 },
    ],
  },
  {
    id: 'drowned_belfry',
    name: 'Drowned Belfry',
    subtitle: 'Sunken canals & bell steps',
    difficulty: 3,
    rows: [
      '...~~~....',
      '.^.~~~.B..',
      '....~...^.',
      '..B.S.#...',
      '...#..~...',
      '.^..~..B..',
      '...~~~.^..',
      '...~~~....',
    ],
    playerSpawns: [
      { typeId: 'keeper', x: 1, y: 3 },
      { typeId: 'monk', x: 1, y: 4 },
      { typeId: 'sighter', x: 1, y: 1 },
      { typeId: 'warden', x: 2, y: 2 },
      { typeId: 'runner', x: 1, y: 5 },
    ],
    enemySpawns: [
      { typeId: 'warden', x: 7, y: 2 },
      { typeId: 'mirror', x: 8, y: 3 },
      { typeId: 'sighter', x: 8, y: 2 },
      { typeId: 'monk', x: 7, y: 5 },
      { typeId: 'runner', x: 8, y: 6 },
      { typeId: 'keeper', x: 9, y: 4 },
    ],
  },
  {
    id: 'mirror_cloister',
    name: 'Mirror Cloister',
    subtitle: 'Pillar halls & light rays',
    difficulty: 3,
    rows: [
      '....#.....',
      '.^..#..B.^',
      '..........',
      '..#.B..#..',
      '........S.',
      '..#....#..',
      '.^..B....^',
      '....#.....',
    ],
    playerSpawns: [
      { typeId: 'keeper', x: 1, y: 4 },
      { typeId: 'mirror', x: 2, y: 2 },
      { typeId: 'mirror', x: 2, y: 4 },
      { typeId: 'warden', x: 1, y: 2 },
      { typeId: 'runner', x: 0, y: 4 },
    ],
    enemySpawns: [
      { typeId: 'mirror', x: 7, y: 2 },
      { typeId: 'warden', x: 6, y: 4 },
      { typeId: 'sighter', x: 9, y: 1 },
      { typeId: 'sighter', x: 9, y: 6 },
      { typeId: 'monk', x: 8, y: 4 },
      { typeId: 'runner', x: 7, y: 5 },
    ],
  },
  {
    id: 'ashwater_ford',
    name: 'Ashwater Ford',
    subtitle: 'Twin shrines across dark ford',
    difficulty: 4,
    rows: [
      '....~~....',
      '.S..~~..^.',
      '..B.~~.B..',
      '....#.....',
      '.....#....',
      '..B.~~.B..',
      '.^..~~..S.',
      '....~~....',
    ],
    playerSpawns: [
      { typeId: 'keeper', x: 1, y: 3 },
      { typeId: 'warden', x: 2, y: 3 },
      { typeId: 'sighter', x: 1, y: 6 },
      { typeId: 'runner', x: 2, y: 4 },
      { typeId: 'monk', x: 0, y: 4 },
    ],
    enemySpawns: [
      { typeId: 'warden', x: 7, y: 3 },
      { typeId: 'runner', x: 7, y: 4 },
      { typeId: 'sighter', x: 8, y: 1 },
      { typeId: 'mirror', x: 8, y: 5 },
      { typeId: 'monk', x: 8, y: 6 },
      { typeId: 'keeper', x: 9, y: 3 },
    ],
  },
  {
    id: 'obsidian_terrace',
    name: 'Obsidian Terrace',
    subtitle: 'Stepped ridges & dark pits',
    difficulty: 4,
    rows: [
      '.^...#..^.',
      '..^..B.^..',
      '....#.....',
      '.B..S...B.',
      '.....#....',
      '..^..B.^..',
      '.^..~~..^.',
      '....~~....',
    ],
    playerSpawns: [
      { typeId: 'keeper', x: 1, y: 4 },
      { typeId: 'warden', x: 2, y: 3 },
      { typeId: 'sighter', x: 2, y: 1 },
      { typeId: 'mirror', x: 2, y: 5 },
      { typeId: 'monk', x: 0, y: 3 },
    ],
    enemySpawns: [
      { typeId: 'warden', x: 7, y: 3 },
      { typeId: 'sighter', x: 8, y: 0 },
      { typeId: 'sighter', x: 8, y: 6 },
      { typeId: 'runner', x: 7, y: 5 },
      { typeId: 'mirror', x: 7, y: 1 },
      { typeId: 'keeper', x: 9, y: 4 },
    ],
  },
  {
    id: 'last_wick',
    name: 'Sanctum of the Last Wick',
    subtitle: 'Grand altar & four braziers',
    difficulty: 5,
    rows: [
      '..#....#..',
      '.^..B..B.^',
      '....##....',
      '.B..S...B.',
      '....##....',
      '.^..B..B.^',
      '..#.~~.#..',
      '....~~....',
    ],
    playerSpawns: [
      { typeId: 'keeper', x: 1, y: 4 },
      { typeId: 'warden', x: 2, y: 3 },
      { typeId: 'sighter', x: 1, y: 1 },
      { typeId: 'runner', x: 2, y: 4 },
      { typeId: 'monk', x: 0, y: 3 },
      { typeId: 'mirror', x: 1, y: 5 },
    ],
    enemySpawns: [
      { typeId: 'keeper', x: 8, y: 3 },
      { typeId: 'warden', x: 7, y: 2 },
      { typeId: 'warden', x: 7, y: 4 },
      { typeId: 'sighter', x: 9, y: 1 },
      { typeId: 'monk', x: 8, y: 5 },
      { typeId: 'mirror', x: 9, y: 4 },
      { typeId: 'runner', x: 7, y: 6 },
    ],
  },
];

export const MAP_BY_ID = Object.fromEntries(MAPS.map((m) => [m.id, m]));

export const ENCOUNTERS = [
  {
    id: 'e01',
    index: 1,
    mapId: 'wickgate',
    title: 'Wickgate Skirmish',
    objectiveType: 'defeat_all',
    objectiveLabel: 'Defeat the shadow force',
    roundLimit: 14,
  },
  {
    id: 'e02',
    index: 2,
    mapId: 'saltbell',
    title: 'Relight Saltbell',
    objectiveType: 'reach_shrine',
    objectiveLabel: 'Stand on the lit shrine',
    roundLimit: 12,
  },
  {
    id: 'e03',
    index: 3,
    mapId: 'cinder_kilns',
    title: 'Hold the Kilns',
    objectiveType: 'survive_rounds',
    targetRounds: 6,
    objectiveLabel: 'Survive 6 rounds',
    roundLimit: 6,
  },
  {
    id: 'e04',
    index: 4,
    mapId: 'drowned_belfry',
    title: 'Belfry Crossing',
    objectiveType: 'defeat_all',
    objectiveLabel: 'Defeat the shadow force',
    roundLimit: 14,
  },
  {
    id: 'e05',
    index: 5,
    mapId: 'mirror_cloister',
    title: 'Keeper of Mirrors',
    objectiveType: 'protect_keeper',
    targetRounds: 6,
    objectiveLabel: 'Protect Keeper & clear shadows',
    roundLimit: 14,
  },
  {
    id: 'e06',
    index: 6,
    mapId: 'ashwater_ford',
    title: 'Far Bank Shrine',
    objectiveType: 'reach_shrine',
    objectiveLabel: 'Light & hold the far shrine',
    roundLimit: 12,
  },
  {
    id: 'e07',
    index: 7,
    mapId: 'obsidian_terrace',
    title: 'Ridge Ambush',
    objectiveType: 'defeat_all',
    objectiveLabel: 'Defeat the shadow force',
    roundLimit: 14,
  },
  {
    id: 'e08',
    index: 8,
    mapId: 'last_wick',
    title: 'Vigil of Six Bells',
    objectiveType: 'survive_rounds',
    targetRounds: 6,
    objectiveLabel: 'Survive 6 rounds of gloom',
    roundLimit: 6,
  },
  {
    id: 'e09',
    index: 9,
    mapId: 'cinder_kilns',
    title: 'Kiln Night Raid',
    objectiveType: 'defeat_all',
    objectiveLabel: 'Defeat the shadow vanguard',
    roundLimit: 14,
  },
  {
    id: 'e10',
    index: 10,
    mapId: 'saltbell',
    title: 'Siege of Saltbell',
    objectiveType: 'protect_keeper',
    targetRounds: 6,
    objectiveLabel: 'Protect the Lantern Keeper',
    roundLimit: 14,
  },
  {
    id: 'e11',
    index: 11,
    mapId: 'mirror_cloister',
    title: 'Eclipse Reflection',
    objectiveType: 'reach_shrine',
    objectiveLabel: 'Reach & light the inner shrine',
    roundLimit: 12,
  },
  {
    id: 'e12',
    index: 12,
    mapId: 'last_wick',
    title: 'Banish the Shadow Court',
    objectiveType: 'defeat_all',
    objectiveLabel: 'Defeat the Shadow Court',
    roundLimit: 16,
  },
];

export function parseMapGrid(mapDef) {
  const height = mapDef.rows.length;
  const width = mapDef.rows[0].length;
  const tiles = [];
  for (let y = 0; y < height; y++) {
    const row = [];
    for (let x = 0; x < width; x++) {
      const ch = mapDef.rows[y][x] || '.';
      const terrain = TILE_CHAR_MAP[ch] || 'floor';
      row.push({
        x,
        y,
        terrain,
        ignitedRounds: 0,
        barrelIntact: terrain === 'barrel',
      });
    }
    tiles.push(row);
  }
  return { width, height, tiles };
}

export function getEncounterById(id) {
  return ENCOUNTERS.find((e) => e.id === id) || ENCOUNTERS[0];
}
