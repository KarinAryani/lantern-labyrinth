// Lantern Labyrinth tuning: difficulties, level growth and the four
// labyrinth palettes the keeper relights, one theme per depth.

export const VIEW = { width: 1280, height: 720 };
export const MAZE_BOX = { x: 28, y: 104, width: 872, height: 588 };
export const PANEL = { x: 924, y: 104, width: 328, height: 588 };

export const DIFFICULTIES = {
  ember: {
    id: 'ember', label: 'EMBER', tagline: 'A gentle first lighting',
    lightRadius: 5.0, oilDrain: 0.42, keys: 2, sizeBonus: 0, scoreScale: 1,
  },
  flame: {
    id: 'flame', label: 'FLAME', tagline: 'The keeper\u2019s true road',
    lightRadius: 4.1, oilDrain: 0.62, keys: 3, sizeBonus: 2, scoreScale: 1.5,
  },
  inferno: {
    id: 'inferno', label: 'INFERNO', tagline: 'Dark, hungry, glorious',
    lightRadius: 3.3, oilDrain: 0.88, keys: 4, sizeBonus: 4, scoreScale: 2.2,
  },
};

export const THEMES = [
  {
    name: 'The Drowned Halls', floor: '#17384a', floorAlt: '#1b4257',
    wall: '#2e6f8e', wallTop: '#57a7c4', wallShadow: '#0d2433',
    fog: '#06121d', accent: '#7fe3ff', exit: '#5df2b8',
  },
  {
    name: 'The Moss Warren', floor: '#1d3a24', floorAlt: '#23462c',
    wall: '#3f7a45', wallTop: '#74b96a', wallShadow: '#10240f',
    fog: '#08150b', accent: '#b8f28a', exit: '#ffe066',
  },
  {
    name: 'The Ember Deep', floor: '#3d2118', floorAlt: '#47271c',
    wall: '#8a4b2a', wallTop: '#c47a45', wallShadow: '#241009',
    fog: '#170a06', accent: '#ffb347', exit: '#7fe3ff',
  },
  {
    name: 'The Violet Vault', floor: '#2a2145', floorAlt: '#332857',
    wall: '#5b4a9e', wallTop: '#8f7fe0', wallShadow: '#150f2e',
    fog: '#0b0718', accent: '#d0a2ff', exit: '#5df2b8',
  },
];

// Mazes grow with depth; the carver rotates so the grain keeps changing and
// braiding rises, so deep levels loop where shallow ones dead-end.
export function levelSpec(level, difficulty) {
  const cols = Math.min(41, 15 + (level - 1) * 2 + difficulty.sizeBonus);
  const rows = Math.max(9, Math.round(cols * 0.66));
  return {
    level,
    cols,
    rows,
    carverIndex: (level - 1) % 3,
    braid: Math.min(0.55, 0.08 + level * 0.045),
    embers: Math.round(cols * rows / 16),
    keys: difficulty.keys + (level >= 5 ? 1 : 0),
    theme: THEMES[(level - 1) % THEMES.length],
  };
}

export function formatTime(seconds) {
  const m = Math.floor(seconds / 60);
  const s = seconds - m * 60;
  return `${m}:${s < 10 ? '0' : ''}${s.toFixed(1)}`;
}
