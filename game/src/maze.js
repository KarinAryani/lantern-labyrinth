// Maze generation for Lantern Labyrinth. Three carving algorithms rotate by
// level so each labyrinth has a different grain: the backtracker makes long
// winding rivers, Kruskal makes many short branches, Prim grows like moss.

export const DIRS = [
  { name: 'north', dx: 0, dy: -1, bit: 1, opposite: 4 },
  { name: 'east', dx: 1, dy: 0, bit: 2, opposite: 8 },
  { name: 'south', dx: 0, dy: 1, bit: 4, opposite: 1 },
  { name: 'west', dx: -1, dy: 0, bit: 8, opposite: 2 },
];

export class Maze {
  constructor(cols, rows) {
    this.cols = cols;
    this.rows = rows;
    this.walls = new Uint8Array(cols * rows).fill(15); // N|E|S|W bits, 1 = wall
  }
  index(x, y) {
    return y * this.cols + x;
  }
  inside(x, y) {
    return x >= 0 && y >= 0 && x < this.cols && y < this.rows;
  }
  hasWall(x, y, dir) {
    return (this.walls[this.index(x, y)] & dir.bit) !== 0;
  }
  carve(x, y, dir) {
    this.walls[this.index(x, y)] &= ~dir.bit;
    this.walls[this.index(x + dir.dx, y + dir.dy)] &= ~dir.opposite;
  }
  openNeighbours(x, y) {
    const out = [];
    for (const dir of DIRS) {
      const nx = x + dir.dx;
      const ny = y + dir.dy;
      if (this.inside(nx, ny) && !this.hasWall(x, y, dir)) out.push({ x: nx, y: ny, dir });
    }
    return out;
  }
  degree(x, y) {
    return this.openNeighbours(x, y).length;
  }
}

export function carveBacktracker(maze, rng) {
  const visited = new Uint8Array(maze.cols * maze.rows);
  const stack = [{ x: 0, y: 0 }];
  visited[0] = 1;
  while (stack.length) {
    const cell = stack[stack.length - 1];
    const options = DIRS.filter((dir) => {
      const nx = cell.x + dir.dx;
      const ny = cell.y + dir.dy;
      return maze.inside(nx, ny) && !visited[maze.index(nx, ny)];
    });
    if (!options.length) {
      stack.pop();
      continue;
    }
    const dir = rng.pick(options);
    maze.carve(cell.x, cell.y, dir);
    const next = { x: cell.x + dir.dx, y: cell.y + dir.dy };
    visited[maze.index(next.x, next.y)] = 1;
    stack.push(next);
  }
  return maze;
}

export function carveKruskal(maze, rng) {
  const parent = Array.from({ length: maze.cols * maze.rows }, (_, i) => i);
  const find = (a) => (parent[a] === a ? a : (parent[a] = find(parent[a])));
  const edges = [];
  for (let y = 0; y < maze.rows; y++) {
    for (let x = 0; x < maze.cols; x++) {
      if (x + 1 < maze.cols) edges.push({ x, y, dir: DIRS[1] });
      if (y + 1 < maze.rows) edges.push({ x, y, dir: DIRS[2] });
    }
  }
  rng.shuffle(edges);
  for (const edge of edges) {
    const a = find(maze.index(edge.x, edge.y));
    const b = find(maze.index(edge.x + edge.dir.dx, edge.y + edge.dir.dy));
    if (a !== b) {
      parent[a] = b;
      maze.carve(edge.x, edge.y, edge.dir);
    }
  }
  return maze;
}

export function carvePrim(maze, rng) {
  const inMaze = new Uint8Array(maze.cols * maze.rows);
  const frontier = [];
  const addFrontier = (x, y) => {
    for (const dir of DIRS) {
      const nx = x + dir.dx;
      const ny = y + dir.dy;
      if (maze.inside(nx, ny) && !inMaze[maze.index(nx, ny)]) {
        frontier.push({ x: nx, y: ny, fromX: x, fromY: y, dir });
      }
    }
  };
  inMaze[0] = 1;
  addFrontier(0, 0);
  while (frontier.length) {
    const i = rng.int(0, frontier.length - 1);
    const edge = frontier.splice(i, 1)[0];
    if (inMaze[maze.index(edge.x, edge.y)]) continue;
    maze.carve(edge.fromX, edge.fromY, edge.dir);
    inMaze[maze.index(edge.x, edge.y)] = 1;
    addFrontier(edge.x, edge.y);
  }
  return maze;
}

export const CARVERS = [
  { name: 'River Carver', carve: carveBacktracker },
  { name: 'Shattered Stone', carve: carveKruskal },
  { name: 'Moss Growth', carve: carvePrim },
];

// Braiding knocks out a share of dead-end walls, trading dead ends for loops:
// later levels loop more, so a wrong turn can circle back instead of stopping.
export function braidMaze(maze, rng, fraction) {
  let opened = 0;
  for (let y = 0; y < maze.rows; y++) {
    for (let x = 0; x < maze.cols; x++) {
      if (maze.degree(x, y) !== 1 || !rng.chance(fraction)) continue;
      const closed = DIRS.filter((dir) => {
        const nx = x + dir.dx;
        const ny = y + dir.dy;
        return maze.inside(nx, ny) && maze.hasWall(x, y, dir);
      });
      if (closed.length) {
        maze.carve(x, y, rng.pick(closed));
        opened++;
      }
    }
  }
  return opened;
}

// Breadth-first distances through open passages; -1 where unreachable.
export function floodDistances(maze, startX, startY, maxDistance = Infinity) {
  const dist = new Int32Array(maze.cols * maze.rows).fill(-1);
  const queue = [{ x: startX, y: startY }];
  dist[maze.index(startX, startY)] = 0;
  for (let head = 0; head < queue.length; head++) {
    const cell = queue[head];
    const d = dist[maze.index(cell.x, cell.y)];
    if (d >= maxDistance) continue;
    for (const next of maze.openNeighbours(cell.x, cell.y)) {
      if (dist[maze.index(next.x, next.y)] === -1) {
        dist[maze.index(next.x, next.y)] = d + 1;
        queue.push(next);
      }
    }
  }
  return dist;
}

export function findPath(maze, fromX, fromY, toX, toY) {
  const prev = new Int32Array(maze.cols * maze.rows).fill(-2);
  const queue = [{ x: fromX, y: fromY }];
  prev[maze.index(fromX, fromY)] = -1;
  for (let head = 0; head < queue.length; head++) {
    const cell = queue[head];
    if (cell.x === toX && cell.y === toY) break;
    for (const next of maze.openNeighbours(cell.x, cell.y)) {
      if (prev[maze.index(next.x, next.y)] === -2) {
        prev[maze.index(next.x, next.y)] = maze.index(cell.x, cell.y);
        queue.push(next);
      }
    }
  }
  if (prev[maze.index(toX, toY)] === -2) return null;
  const path = [];
  let at = maze.index(toX, toY);
  while (at !== -1) {
    path.push({ x: at % maze.cols, y: Math.floor(at / maze.cols) });
    at = prev[at];
  }
  return path.reverse();
}

export function deadEnds(maze) {
  const out = [];
  for (let y = 0; y < maze.rows; y++) {
    for (let x = 0; x < maze.cols; x++) {
      if (maze.degree(x, y) === 1) out.push({ x, y });
    }
  }
  return out;
}

// The exit sits in the cell farthest (by corridor) from the start corner, so
// the marked way out is always worth the walk.
export function farthestCell(maze, fromX, fromY) {
  const dist = floodDistances(maze, fromX, fromY);
  let best = { x: fromX, y: fromY, dist: 0 };
  for (let y = 0; y < maze.rows; y++) {
    for (let x = 0; x < maze.cols; x++) {
      const d = dist[maze.index(x, y)];
      if (d > best.dist) best = { x, y, dist: d };
    }
  }
  return best;
}
