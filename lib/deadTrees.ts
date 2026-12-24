// Where the dead trees stand in a new garden. The same places every time, so
// they are worked out here once and used by both the garden and its rules.

export const DEAD_TREE_GRID = 21;

function find(size: number): Array<{ row: number; col: number }> {
  const middle = Math.floor(size / 2);
  const places: Array<{ row: number; col: number }> = [];
  for (let row = 0; row < size; row++) {
    for (let col = 0; col < size; col++) {
      // The five tiles that are green from the first day.
      if (Math.abs(row - middle) + Math.abs(col - middle) <= 1) continue;
      // About 15 in every 100.
      if ((row * 17 + col * 31) % 100 < 15) places.push({ row, col });
    }
  }
  return places;
}

export const DEAD_TREE_PLACES = find(DEAD_TREE_GRID);
const KEYS = new Set(DEAD_TREE_PLACES.map(({ row, col }) => `${row},${col}`));

/** Is a dead tree still standing here? Nothing can be planted until it is cut down. */
export function deadTreeStands(row: number, col: number, removed: readonly string[]): boolean {
  const key = `${row},${col}`;
  return KEYS.has(key) && !removed.includes(key);
}

/**
 * Tapping beside a dead tree used to plant on top of it. In a garden where that
 * already happened, the person's own tree stays and the dead one goes.
 */
export function clearSharedTiles(removed: string[], planted: Record<string, unknown>): string[] {
  const shared = Object.keys(planted).filter((key) => KEYS.has(key) && !removed.includes(key));
  return shared.length ? [...removed, ...shared] : removed;
}
