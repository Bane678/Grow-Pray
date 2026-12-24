import { restOverlapMs, type RestSpan } from '../lib/prayerRecord';
import { clearSharedTiles, deadTreeStands } from '../lib/deadTrees';
import { afterPrayer, fadedDays, fadeEdge, fadeStep, loadClock, ringFade } from '../lib/gardenFade';
import { useState, useEffect, useCallback, useMemo, useRef } from 'react';
import { AppState } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { TREE_CATALOG } from '../components/ShopModal';

// ─── Types ────────────────────────────────────────────────────────────────────

export type TileState = 'dead' | 'recovering' | 'recovered';

export interface PlantedTree {
  type: string;       // e.g. 'Palm', 'Oak', etc.
  plantedAtXP: number; // XP at time of planting (for growth tracking)
}

export interface GardenData {
  gridSize: number;
  tileOverrides: Record<string, TileState>; // "row,col" → state (only coin-skipped tiles)
  deadTreesRemoved: string[];               // ["row,col", ...] tiles where dead tree was dug up
  plantedTrees: Record<string, PlantedTree>; // "row,col" → tree info
  lastExpansionSize: number;                 // Track last grid expansion for celebration
  lastXPGainTimestamp: number;               // Date.now() when XP was last earned (for decay)
  fadeCarried?: number;                      // days of fading that prayers have not undone yet
  clockKept?: boolean;                       // that time is real: see loadClock in lib/gardenFade
}

export interface GardenStateResult {
  gardenData: GardenData;
  loading: boolean;
  // Computed tile states
  getTileState: (row: number, col: number) => TileState;
  isFaded: (row: number, col: number) => boolean;
  // Recovery info
  totalRecoveredTiles: number;
  totalRecoveringTiles: number;
  nextRecoveryXP: number;         // XP needed for next tile event
  currentRecoveryProgress: number; // 0-1 progress toward next tile event
  // Grid expansion
  gridSize: number;
  canExpand: boolean;
  pendingGridSize: number;
  confirmExpansion: () => Promise<void>;
  gridLimitReached: boolean;
  /** At the size limit with every tile green: there is no ground left to win back. */
  gardenFull: boolean;
  // Recovery queue
  recoveryQueue: Array<{ row: number; col: number; phase: 'recovering' | 'recovered'; cumulativeXP: number }>;
  // Tile transitions (for ripple animation)
  pendingTransitions: TileTransition[];
  clearTransitions: () => void;
  // Actions
  skipRecoveryWithCoins: (row: number, col: number) => Promise<boolean>;
  getSkipCost: (row: number, col: number) => number;
  removeDeadTree: (row: number, col: number) => Promise<number>; // returns coin reward
  plantTree: (row: number, col: number, treeType: string, currentXP: number) => Promise<boolean>;
  removePlantedTree: (row: number, col: number) => Promise<boolean>;
  /** Batch removal - one state update and one write. Returns count removed. */
  removePlantedTrees: (keys: string[]) => Promise<number>;
  movePlantedTree: (fromRow: number, fromCol: number, toRow: number, toCol: number) => Promise<boolean>;
  isDeadTreeRemoved: (row: number, col: number) => boolean;
  getPlantedTree: (row: number, col: number) => PlantedTree | null;
  // Tree inventory
  treeInventory: Record<string, number>;
  purchaseTree: (treeId: string, cost: number) => Promise<boolean>;
  useTreeFromInventory: (treeId: string) => Promise<boolean>;
  getOwnedTreeTypes: () => string[];
  // Decay system
  updateLastXPTimestamp: () => Promise<void>;
  setLastXPTimestamp: (timestamp: number) => Promise<void>;
  daysSinceLastXP: number;
  isDecaying: boolean;
  lastXPGainTimestamp: number;
  /** Dev-only: rolls a random garden (size, density, species, growth) for screenshots. */
  debugGenerateGarden: (
    applyXP: (xp: number) => Promise<void>,
    opts?: { size?: GardenSizePreset; density?: GardenDensityPreset },
  ) => Promise<{ gridSize: number; treeCount: number }>;
}

/** Dev-only garden generator presets (see debugGenerateGarden). */
export type GardenSizePreset = 'small' | 'medium' | 'large';
export type GardenDensityPreset = 'sparse' | 'partial' | 'dense';

// Grid sizes each preset rolls between. MAX_GRID_SIZE (21) stays out of the
// pool: it is both the heaviest to render and reads as "finished" rather than
// inviting. Sizes are always odd - the grid grows by 2 from 5.
const SIZE_PRESETS: Record<GardenSizePreset, number[]> = {
  small: [5, 7],
  medium: [9, 11, 13],
  large: [15, 17, 19],
};

// Fraction of plantable tiles that get a tree. Ranges rather than fixed values
// so repeated rolls at the same preset still differ.
const DENSITY_PRESETS: Record<GardenDensityPreset, [number, number]> = {
  sparse: [0.10, 0.20],
  partial: [0.30, 0.50],
  dense: [0.72, 0.92],
};

// ─── Constants ────────────────────────────────────────────────────────────────

const STORAGE_KEY = '@GrowPray:gardenState';
const INVENTORY_STORAGE_KEY = '@GrowPray:treeInventory';

// Starting grid: 5×5 with center cross of 5 green tiles (center + 4 cardinal)
const INITIAL_GRID_SIZE = 5;

// ─── Progressive tier-based costs ─────────────────────────────────────────────
// Tiles are ordered ring-by-ring from center outward.
// Initial cross of 5 is skipped. Ring 1 diagonals (4 tiles) come first.
// Ring 1 diags + Ring 2 (indices 0-19)  = 5×5 tier  → 20 tiles
// Ring 3 (indices 20-43) = 7×7 tier  → 24 tiles
// Ring 4 (indices 44-75) = 9×9 tier  → 32 tiles
// Ring 5 (indices 76-115) = 11×11    → 40 tiles
// Ring 6 (indices 116-163) = 13×13   → 48 tiles
// Ring 7 (indices 164-219) = 15×15   → 56 tiles
// Ring 8 (indices 220-283) = 17×17   → 64 tiles
// Ring 9 (indices 284-355) = 19×19   → 72 tiles
// Ring 10 (indices 356+) = 21×21     → 80 tiles
//
// Two things this curve has to do at once, in priority order.
//
// FIRST, hook a new user. The 16th tile - the 5×5 → 7×7 gate - must land on
// the 5th prayer of day one. A newcomer to a habit app has not yet formed the
// habit, and making them wait days for the first visible reward is how you
// lose them. Hence the deliberately un-ring-aligned opening: tiles 0-7 cost 1
// and 8-19 cost 2, so the gate is 8×1 + 8×2 = 24 XP against a 25 XP first day.
// This constraint outranks smoothness - do not "tidy" these two bands into
// ring alignment without re-checking that gate.
//
// SECOND, keep the long game long. Cost then climbs geometrically so the
// curve bends upward without any single step feeling like a wall - the largest
// jump (4x, into the second tier) is the one the original shipped with and
// which tested fine. The first four tiers are identical to that original; the
// divergence starts at tier 5 and compounds:
//
//   5×5 → 7×7:     day 1   ← FREE CAP, the hook
//   7×7 → 9×9:     day 4        (premium only from here)
//   9×9 → 11×11:   day 9
//   11×11 → 13×13: 2.7 weeks
//   13×13 → 15×15: 5.6 weeks
//   15×15 → 17×17: 2.9 months
//   17×17 → 19×19: 7.3 months
//   19×19 → 21×21: 18.2 months  ← max SIZE
//   every tile recovered:  ~2.6 years
//
// Solved numerically against the real earning curve (consistency multiplier
// ramp + Jummah bonus, no purchased boosts). A 2x XP boost roughly halves all
// of it.
//
// Rings 9-10 deliberately cost LESS per tile than ring 8. They sit past the
// final expansion gate, so they gate nothing - they are only the last edge
// filling in. Continuing the geometric there priced them at 800-2200 XP each
// and pushed a complete garden out to 14 years; flattening them brings that to
// ~2.6 years without moving any expansion by more than a day or two.
//
// Rings 1-2 keep completion cost 0 (dead → recovered in one hop) so the first
// days stay responsive; the split phases begin at ring 3.

const tileCostToRecover = (tileIndex: number): number => {
  if (tileIndex < 8) return 1;        // 5×5 tier (inner) - sized for the day-1 gate
  if (tileIndex < 20) return 2;       // 5×5 tier (outer) - sized for the day-1 gate
  if (tileIndex < 44) return 1;       // ring 3  (7×7 tier)
  if (tileIndex < 76) return 3;       // ring 4  (9×9 tier)
  if (tileIndex < 116) return 5;      // ring 5  (11×11 tier)
  if (tileIndex < 164) return 15;     // ring 6  (13×13 tier)
  if (tileIndex < 220) return 43;     // ring 7  (15×15 tier)
  if (tileIndex < 284) return 127;    // ring 8  (17×17 tier)
  if (tileIndex < 356) return 56;     // ring 9  - past the last gate, fill only
  return 56;                           // ring 10 - past the last gate, fill only
};

const tileCostToComplete = (tileIndex: number): number => {
  if (tileIndex < 20) return 0;       // rings 1-2: instant complete (dead→recovered in one step)
  if (tileIndex < 44) return 2;       // ring 3   (per-ring totals: 1, 2, 3, 8,
  if (tileIndex < 76) return 5;       // ring 4    13, 38, 109, 317, then 140
  if (tileIndex < 116) return 8;      // ring 5    flat for the two ungated
  if (tileIndex < 164) return 23;     // ring 6    outer rings)
  if (tileIndex < 220) return 66;     // ring 7
  if (tileIndex < 284) return 190;    // ring 8
  if (tileIndex < 356) return 84;     // ring 9
  return 84;                           // ring 10
};

// Coin cost to skip a recovering → recovered transition
const skipCoinCost = (tileIndex: number): number => {
  const completeCost = tileCostToComplete(tileIndex);
  return Math.max(5, Math.floor(completeCost * 1.5));
};

// Dead tree removal coin reward
const DEAD_TREE_REMOVAL_REWARD = 5;

// Grid expansion
const GRID_EXPANSION_INCREMENT = 2;
export const MAX_GRID_SIZE = 21;

// ─── Tile Recovery Order Algorithm ────────────────────────────────────────────
// Ring by ring, cross-first then corners within each ring

function generateRecoveryOrder(maxGridSize: number): Array<{ row: number; col: number }> {
  const center = Math.floor(maxGridSize / 2);
  const order: Array<{ row: number; col: number }> = [];

  // Starting recovered tiles (cross of 5: center + 4 cardinal) - skip these
  const isInitialTile = (r: number, c: number) => {
    if (r === center && c === center) return true;
    if (r === center - 1 && c === center) return true;
    if (r === center + 1 && c === center) return true;
    if (r === center && c === center - 1) return true;
    if (r === center && c === center + 1) return true;
    return false;
  };

  const maxRing = center;

  for (let ring = 1; ring <= maxRing; ring++) {
    const ringTiles: Array<{ row: number; col: number; priority: number }> = [];

    for (let r = center - ring; r <= center + ring; r++) {
      for (let c = center - ring; c <= center + ring; c++) {
        const chebyshev = Math.max(Math.abs(r - center), Math.abs(c - center));
        if (chebyshev !== ring) continue;
        if (r < 0 || c < 0 || r >= maxGridSize || c >= maxGridSize) continue;
        if (isInitialTile(r, c)) continue;

        const isCross = r === center || c === center;
        const manhattan = Math.abs(r - center) + Math.abs(c - center);
        const priority = isCross ? 0 : manhattan;

        ringTiles.push({ row: r, col: c, priority });
      }
    }

    // Cross tiles first, then by manhattan, then clockwise
    ringTiles.sort((a, b) => {
      if (a.priority !== b.priority) return a.priority - b.priority;
      const angleA = Math.atan2(a.col - center, a.row - center);
      const angleB = Math.atan2(b.col - center, b.row - center);
      return angleA - angleB;
    });

    for (const tile of ringTiles) {
      order.push({ row: tile.row, col: tile.col });
    }
  }

  return order;
}

// Pre-compute full recovery schedule with cumulative XP thresholds
function buildRecoverySchedule(maxGridSize: number) {
  const order = generateRecoveryOrder(maxGridSize);
  const schedule: Array<{
    row: number;
    col: number;
    phase: 'recovering' | 'recovered';
    cumulativeXP: number;
    tileIndex: number;
  }> = [];

  let cumulativeXP = 0;

  for (let i = 0; i < order.length; i++) {
    const tile = order[i];
    const recoverCost = tileCostToRecover(i);
    const completeCost = tileCostToComplete(i);

    // Phase 1: Dead → Recovering
    cumulativeXP += recoverCost;
    schedule.push({
      row: tile.row,
      col: tile.col,
      phase: 'recovering',
      cumulativeXP,
      tileIndex: i,
    });

    // Phase 2: Recovering → Recovered
    cumulativeXP += completeCost;
    schedule.push({
      row: tile.row,
      col: tile.col,
      phase: 'recovered',
      cumulativeXP,
      tileIndex: i,
    });
  }

  return schedule;
}

// ─── Grid expansion check (single step, non-recursive) ─────────────────────
// Checks if the grid can expand by one step from currentGridSize.
// Returns whether expansion is possible and what the next size would be.

function canExpandOneStep(
  xp: number,
  schedule: ReturnType<typeof buildRecoverySchedule>,
  currentGridSize: number,
  maxGridSize: number
): { canExpand: boolean; nextSize: number } {
  if (currentGridSize >= maxGridSize) return { canExpand: false, nextSize: currentGridSize };

  const center = Math.floor(MAX_GRID_SIZE / 2);
  const half = Math.floor(currentGridSize / 2);

  // Count tiles in current grid that are fully recovered
  let tilesInGrid = 0;
  let tilesRecovered = 0;

  for (const entry of schedule) {
    if (entry.phase !== 'recovered') continue;
    const inGrid = Math.abs(entry.row - center) <= half &&
                   Math.abs(entry.col - center) <= half;
    if (!inGrid) continue;
    tilesInGrid++;
    if (xp >= entry.cumulativeXP) tilesRecovered++;
  }

  // Expand when 80%+ of current grid tiles are fully recovered
  if (tilesInGrid > 0 && tilesRecovered >= tilesInGrid * 0.8) {
    const newSize = Math.min(maxGridSize, currentGridSize + GRID_EXPANSION_INCREMENT);
    if (newSize > currentGridSize) {
      return { canExpand: true, nextSize: newSize };
    }
  }

  return { canExpand: false, nextSize: currentGridSize };
}

// ─── Initial recovered tiles ─────────────────────────────────────────────────

function getInitialRecoveredTiles(gridSize: number): Set<string> {
  const center = Math.floor(gridSize / 2);
  return new Set([
    `${center},${center}`,
    `${center - 1},${center}`,
    `${center + 1},${center}`,
    `${center},${center - 1}`,
    `${center},${center + 1}`,
  ]);
}

// ─── The Hook ─────────────────────────────────────────────────────────────────

const DEFAULT_GARDEN: GardenData = {
  gridSize: INITIAL_GRID_SIZE,
  tileOverrides: {},
  deadTreesRemoved: [],
  plantedTrees: {},
  lastExpansionSize: INITIAL_GRID_SIZE,
  lastXPGainTimestamp: Date.now(),
  clockKept: true,
};

// Tile transition tracking for ripple animation
export interface TileTransition {
  row: number;
  col: number;
  from: TileState;
  to: TileState;
  ring: number; // Chebyshev distance from center - used for stagger timing
}

// Stable empty default so the decay memo below is not invalidated every render.
const NO_RESTS: readonly RestSpan[] = [];

/**
 * Time since the last XP gain that counts towards decay, in days. Rest periods
 * are left out: a garden is promised to be as it was left when a rest ends.
 */
function idleDays(lastXPGainTimestamp: number, now: number, rests: readonly RestSpan[]): number {
  const idleMs = now - lastXPGainTimestamp - restOverlapMs(lastXPGainTimestamp, now, rests);
  return Math.max(0, idleMs) / 86400000;
}

export function useGardenState(
  xp: number,
  coins: number,
  onSpendCoins?: (amount: number) => void,
  userMaxGridSize?: number,
  /** Finished and running rest periods; time inside them does not decay the garden. */
  restSpans: readonly RestSpan[] = NO_RESTS,
  /** Whether `xp` is the saved amount yet. Until then it is 0. */
  xpLoaded: boolean = true,
): GardenStateResult {
  const effectiveMaxGrid = userMaxGridSize ?? MAX_GRID_SIZE;
  const [gardenData, setGardenData] = useState<GardenData>(DEFAULT_GARDEN);
  const [loading, setLoading] = useState(true);
  // Track whether initial catch-up has been done (for migrated users)
  const [initialSyncDone, setInitialSyncDone] = useState(false);
  const [treeInventory, setTreeInventory] = useState<Record<string, number>>({});

  // Pre-compute recovery schedule (never changes)
  const schedule = useMemo(() => buildRecoverySchedule(MAX_GRID_SIZE), []);

  // Initial 5 recovered tiles (cross) based on MAX_GRID_SIZE coordinate space
  const initialRecoveredSet = useMemo(() => getInitialRecoveredTiles(MAX_GRID_SIZE), []);

  // ─── Save ───────────────────────────────────────────────────────────────────
  // Declared before any effect that references it to avoid a temporal-dead-zone
  // error (effects below capture `saveGarden` in their dependency arrays).
  const saveGarden = useCallback(async (data: GardenData) => {
    try {
      await AsyncStorage.setItem(STORAGE_KEY, JSON.stringify(data));
    } catch (e) {
      console.error('Failed to save garden state:', e);
    }
  }, []);

  // Persist without making the caller wait, for interactions where the delay is
  // visible on screen. Writes are chained rather than fired independently so
  // they still land in the order they were issued - which is what awaiting the
  // save used to guarantee implicitly.
  const saveChainRef = useRef<Promise<void>>(Promise.resolve());
  const queueSaveGarden = useCallback((data: GardenData) => {
    saveChainRef.current = saveChainRef.current.then(() => saveGarden(data));
  }, [saveGarden]);

  // ─── Decay tracking: auto-update timestamp when XP increases ──────────────
  // Only XP that was earned. On every launch it also jumps from 0 to the saved
  // amount, and counting that as a prayer meant a garden could never fade.
  const prevXPRef = useRef<number | null>(null);
  const restSpansRef = useRef(restSpans);
  restSpansRef.current = restSpans;
  const fadeEdgeRef = useRef(0);
  useEffect(() => {
    if (loading || !xpLoaded) return;
    const before = prevXPRef.current;
    prevXPRef.current = xp;
    if (before === null || xp <= before) return;
    setGardenData(prev => {
      const now = Date.now();
      const faded = fadedDays(prev.fadeCarried ?? 0, idleDays(prev.lastXPGainTimestamp, now, restSpansRef.current));
      const updated = { ...prev, lastXPGainTimestamp: now, clockKept: true, fadeCarried: afterPrayer(faded, fadeEdgeRef.current) };
      saveGarden(updated);
      return updated;
    });
  }, [xp, xpLoaded, loading, saveGarden]);

  // The app can sit in the background for days, so look again when it comes back.
  const [asOf, setAsOf] = useState(() => Date.now());
  useEffect(() => {
    const sub = AppState.addEventListener('change', (state) => { if (state === 'active') setAsOf(Date.now()); });
    return () => sub.remove();
  }, []);

  // ─── Max ring reached (for decay calculation) ─────────────────────────────
  const maxRingReached = useMemo(() => {
    const center = Math.floor(MAX_GRID_SIZE / 2);
    let maxRing = 0;
    for (const entry of schedule) {
      if (xp < entry.cumulativeXP) break;
      const ring = Math.max(Math.abs(entry.row - center), Math.abs(entry.col - center));
      maxRing = Math.max(maxRing, ring);
    }
    return maxRing;
  }, [xp, schedule]);

  // ─── Load ───────────────────────────────────────────────────────────────────
  useEffect(() => {
    (async () => {
      try {
        const [stored, storedInventory] = await Promise.all([
          AsyncStorage.getItem(STORAGE_KEY),
          AsyncStorage.getItem(INVENTORY_STORAGE_KEY),
        ]);
        if (stored) {
          const saved = JSON.parse(stored) as GardenData;
          const parsed = loadClock(saved, Date.now());
          parsed.deadTreesRemoved = clearSharedTiles(parsed.deadTreesRemoved ?? [], parsed.plantedTrees ?? {});
          setGardenData(parsed);
          if (parsed !== saved) saveGarden(parsed);
        }
        if (storedInventory) {
          setTreeInventory(JSON.parse(storedInventory) as Record<string, number>);
        }
      } catch (e) {
        console.error('Failed to load garden state:', e);
      } finally {
        setLoading(false);
      }
    })();
  }, []);

  // ─── Save ───────────────────────────────────────────────────────────────────
  // (saveGarden defined earlier, above the decay effect that depends on it)

  // ─── Grid size (clamped to effective max) ───────────────────────────────────
  // If the user's saved grid exceeds their cap (e.g. free cap lowered from 11→7),
  // display the capped size. Data stays intact so upgrading restores the full grid.
  const gridSize = Math.min(gardenData.gridSize, effectiveMaxGrid);

  // ─── Initial catch-up for migrated users ────────────────────────────────────
  // On first load, silently bring grid size up to what XP supports.
  // This prevents migrated users (gridSize=5 but high XP) from needing to
  // tap through many expansion prompts.
  useEffect(() => {
    if (loading || initialSyncDone) return;
    setInitialSyncDone(true);
    let currentSize = gardenData.gridSize;
    while (currentSize < effectiveMaxGrid) {
      const { canExpand: can, nextSize } = canExpandOneStep(xp, schedule, currentSize, effectiveMaxGrid);
      if (!can) break;
      currentSize = nextSize;
    }
    if (currentSize > gardenData.gridSize) {
      const updated = { ...gardenData, gridSize: currentSize, lastExpansionSize: currentSize };
      setGardenData(updated);
      saveGarden(updated);
    }
  }, [loading]);

  // ─── Premium upgrade catch-up ──────────────────────────────────────────────
  // When effectiveMaxGrid increases (e.g. free→premium), silently expand
  // the grid to whatever XP supports, avoiding a barrage of expansion modals.
  const prevMaxGridRef = useRef(effectiveMaxGrid);
  useEffect(() => {
    if (loading || !initialSyncDone) return;
    if (effectiveMaxGrid <= prevMaxGridRef.current) {
      prevMaxGridRef.current = effectiveMaxGrid;
      return;
    }
    prevMaxGridRef.current = effectiveMaxGrid;
    let currentSize = gardenData.gridSize;
    while (currentSize < effectiveMaxGrid) {
      const { canExpand: can, nextSize } = canExpandOneStep(xp, schedule, currentSize, effectiveMaxGrid);
      if (!can) break;
      currentSize = nextSize;
    }
    if (currentSize > gardenData.gridSize) {
      const updated = { ...gardenData, gridSize: currentSize, lastExpansionSize: currentSize };
      setGardenData(updated);
      saveGarden(updated);
    }
  }, [effectiveMaxGrid, loading, initialSyncDone]);

  // ─── Opt-in expansion check ─────────────────────────────────────────────────
  // Checks if the garden CAN expand by one step (user must confirm)
  const expansionCheck = useMemo(() => {
    return canExpandOneStep(xp, schedule, gardenData.gridSize, effectiveMaxGrid);
  }, [xp, schedule, gardenData.gridSize, effectiveMaxGrid]);

  const canExpand = expansionCheck.canExpand;
  const pendingGridSize = expansionCheck.nextSize;

  // Check if grid is capped (user would expand further if limit were higher)
  const gridLimitReached = useMemo(() => {
    if (gardenData.gridSize < effectiveMaxGrid) return false;
    const { canExpand: wouldExpand } = canExpandOneStep(xp, schedule, gardenData.gridSize, MAX_GRID_SIZE);
    return wouldExpand;
  }, [gardenData.gridSize, effectiveMaxGrid, xp, schedule]);

  // ─── Confirm expansion (user opts in) ──────────────────────────────────────
  const confirmExpansion = useCallback(async () => {
    if (!canExpand) return;
    const updated = { ...gardenData, gridSize: pendingGridSize, lastExpansionSize: pendingGridSize };
    setGardenData(updated);
    await saveGarden(updated);
  }, [canExpand, pendingGridSize, gardenData, saveGarden]);

  // ─── Compute tile states from XP + schedule ────────────────────────────────
  const tileStatesFromXP = useMemo(() => {
    const states = new Map<string, TileState>();
    for (const entry of schedule) {
      if (xp < entry.cumulativeXP) break;
      states.set(`${entry.row},${entry.col}`, entry.phase);
    }
    return states;
  }, [xp, schedule]);

  // ─── Track tile transitions for ripple animation ──────────────────────────
  const [pendingTransitions, setPendingTransitions] = useState<TileTransition[]>([]);
  const prevTileStatesRef = useRef<Map<string, TileState>>(new Map());

  useEffect(() => {
    if (loading) return;
    const prev = prevTileStatesRef.current;
    const center = Math.floor(MAX_GRID_SIZE / 2);
    const transitions: TileTransition[] = [];

    for (const [key, newState] of tileStatesFromXP) {
      const oldState = prev.get(key) || 'dead';
      if (oldState !== newState) {
        const [rowStr, colStr] = key.split(',');
        const row = parseInt(rowStr, 10);
        const col = parseInt(colStr, 10);
        const ring = Math.max(Math.abs(row - center), Math.abs(col - center));
        transitions.push({ row, col, from: oldState, to: newState, ring });
      }
    }

    if (transitions.length > 0) {
      setPendingTransitions(transitions);
    }

    // Update ref for next comparison
    prevTileStatesRef.current = new Map(tileStatesFromXP);
  }, [tileStatesFromXP, loading]);

  const clearTransitions = useCallback(() => setPendingTransitions([]), []);

  // ─── Get tile state (main API) - includes decay ──────────────────────────
  // The rules are in lib/gardenFade. `step` is a whole number, so the tiles are
  // only worked out again when one of them would look different.
  const daysSinceLastXP = gardenData.lastXPGainTimestamp ? idleDays(gardenData.lastXPGainTimestamp, asOf, restSpans) : 0;
  const step = fadeStep(fadedDays(gardenData.fadeCarried ?? 0, daysSinceLastXP));
  const edge = fadeEdge(maxRingReached, gridSize);
  fadeEdgeRef.current = edge;
  const fadeAt = useCallback((row: number, col: number) => {
    if (initialRecoveredSet.has(`${row},${col}`)) return 'none'; // the middle five never fade
    const center = Math.floor(MAX_GRID_SIZE / 2);
    return ringFade(edge - Math.max(Math.abs(row - center), Math.abs(col - center)), step);
  }, [initialRecoveredSet, edge, step]);

  const getTileState = useCallback((row: number, col: number): TileState => {
    const key = `${row},${col}`;
    if (initialRecoveredSet.has(key)) return 'recovered';
    // From XP, or bought with coins
    const grown = gardenData.tileOverrides[key] || tileStatesFromXP.get(key) || 'dead';
    const fade = fadeAt(row, col);
    if (fade === 'bare') return 'dead';
    return fade === 'patchy' && grown === 'recovered' ? 'recovering' : grown;
  }, [initialRecoveredSet, gardenData.tileOverrides, tileStatesFromXP, fadeAt]);

  /** Ground that had started to grow and has faded. Prayer brings it back, so it is never for sale. */
  const isFaded = useCallback((row: number, col: number): boolean => {
    const key = `${row},${col}`;
    return fadeAt(row, col) !== 'none' && (gardenData.tileOverrides[key] || tileStatesFromXP.get(key) || 'dead') !== 'dead';
  }, [fadeAt, gardenData.tileOverrides, tileStatesFromXP]);

  // ─── Count tiles ──────────────────────────────────────────────────────────
  const { totalRecoveredTiles, totalRecoveringTiles } = useMemo(() => {
    let recovered = 5; // Initial cross of 5
    let recovering = 0;
    const center = Math.floor(MAX_GRID_SIZE / 2);
    const half = Math.floor(gridSize / 2);

    for (let r = center - half; r <= center + half; r++) {
      for (let c = center - half; c <= center + half; c++) {
        const key = `${r},${c}`;
        if (initialRecoveredSet.has(key)) continue;
        const state = getTileState(r, c);
        if (state === 'recovered') recovered++;
        else if (state === 'recovering') recovering++;
      }
    }
    return { totalRecoveredTiles: recovered, totalRecoveringTiles: recovering };
  }, [gridSize, getTileState, initialRecoveredSet]);

  // ─── Next recovery XP + progress ───────────────────────────────────────────
  const { nextRecoveryXP, currentRecoveryProgress } = useMemo(() => {
    let prevXP = 0;
    for (const entry of schedule) {
      const key = `${entry.row},${entry.col}`;
      if (gardenData.tileOverrides[key] === 'recovered' && entry.phase === 'recovered') {
        prevXP = entry.cumulativeXP;
        continue;
      }
      if (xp < entry.cumulativeXP) {
        const needed = entry.cumulativeXP;
        const progress = prevXP > 0 ? (xp - prevXP) / (needed - prevXP) : xp / needed;
        return { nextRecoveryXP: needed, currentRecoveryProgress: Math.max(0, Math.min(1, progress)) };
      }
      prevXP = entry.cumulativeXP;
    }
    return { nextRecoveryXP: 0, currentRecoveryProgress: 1 };
  }, [xp, schedule, gardenData.tileOverrides]);

  // ─── Recovery queue (next 5 upcoming events) ──────────────────────────────
  const recoveryQueue = useMemo(() => {
    const upcoming: typeof schedule = [];
    for (const entry of schedule) {
      if (xp < entry.cumulativeXP) {
        upcoming.push(entry);
        if (upcoming.length >= 5) break;
      }
    }
    return upcoming;
  }, [xp, schedule]);

  // ─── Skip recovery with coins ──────────────────────────────────────────────
  const getSkipCost = useCallback((row: number, col: number): number => {
    const key = `${row},${col}`;
    for (const entry of schedule) {
      if (`${entry.row},${entry.col}` === key && entry.phase === 'recovering') {
        return skipCoinCost(entry.tileIndex);
      }
    }
    return 20;
  }, [schedule]);

  const skipRecoveryWithCoins = useCallback(async (row: number, col: number): Promise<boolean> => {
    const key = `${row},${col}`;
    const state = getTileState(row, col);
    if (state !== 'recovering' || isFaded(row, col)) return false;

    const cost = getSkipCost(row, col);
    if (coins < cost) return false;

    onSpendCoins?.(cost);

    const updated = {
      ...gardenData,
      tileOverrides: { ...gardenData.tileOverrides, [key]: 'recovered' as TileState },
    };
    setGardenData(updated);
    await saveGarden(updated);
    return true;
  }, [gardenData, coins, getTileState, isFaded, getSkipCost, onSpendCoins, saveGarden]);

  // ─── Dead tree removal ─────────────────────────────────────────────────────
  const isDeadTreeRemoved = useCallback((row: number, col: number): boolean => {
    return gardenData.deadTreesRemoved.includes(`${row},${col}`);
  }, [gardenData.deadTreesRemoved]);

  const removeDeadTree = useCallback(async (row: number, col: number): Promise<number> => {
    const key = `${row},${col}`;
    
    // Use functional update to avoid stale closure issues when multiple trees removed simultaneously
    let wasAlreadyRemoved = false;
    setGardenData(prev => {
      if (prev.deadTreesRemoved.includes(key)) {
        wasAlreadyRemoved = true;
        return prev;
      }
      const updated = {
        ...prev,
        deadTreesRemoved: [...prev.deadTreesRemoved, key],
      };
      saveGarden(updated);
      return updated;
    });
    
    return wasAlreadyRemoved ? 0 : DEAD_TREE_REMOVAL_REWARD;
  }, [saveGarden]);

  // ─── Tree planting ─────────────────────────────────────────────────────────
  const getPlantedTree = useCallback((row: number, col: number): PlantedTree | null => {
    return gardenData.plantedTrees[`${row},${col}`] || null;
  }, [gardenData.plantedTrees]);

  const plantTree = useCallback(async (row: number, col: number, treeType: string, currentXP: number): Promise<boolean> => {
    const key = `${row},${col}`;
    if (getTileState(row, col) !== 'recovered') return false;
    if (deadTreeStands(row, col, gardenData.deadTreesRemoved)) return false;
    if (gardenData.plantedTrees[key]) return false;

    const updated = {
      ...gardenData,
      plantedTrees: {
        ...gardenData.plantedTrees,
        [key]: { type: treeType, plantedAtXP: currentXP },
      },
    };
    setGardenData(updated);
    await saveGarden(updated);
    return true;
  }, [gardenData, getTileState, saveGarden]);

  const removePlantedTree = useCallback(async (row: number, col: number): Promise<boolean> => {
    const key = `${row},${col}`;
    if (!gardenData.plantedTrees[key]) return false;

    const { [key]: _, ...remaining } = gardenData.plantedTrees;
    const updated = {
      ...gardenData,
      plantedTrees: remaining,
    };
    setGardenData(updated);
    await saveGarden(updated);
    return true;
  }, [gardenData, saveGarden]);

  /**
   * Remove several planted trees at once, in one state update and one write.
   *
   * Looping removePlantedTree would re-derive `gardenData` from a stale closure
   * on each call and keep only the last removal. Returns how many were removed.
   */
  const removePlantedTrees = useCallback(async (keys: string[]): Promise<number> => {
    const present = keys.filter(k => gardenData.plantedTrees[k]);
    if (present.length === 0) return 0;

    const remaining = { ...gardenData.plantedTrees };
    for (const k of present) delete remaining[k];

    const updated = { ...gardenData, plantedTrees: remaining };
    setGardenData(updated);
    queueSaveGarden(updated);
    return present.length;
  }, [gardenData, queueSaveGarden]);

  // ─── Move / swap a planted tree ─────────────────────────────────────────────
  // Relocates the tree at (from) to (to). If (to) already holds a tree the two
  // swap positions. Target must be a fully recovered tile and never the center
  // (main tree) tile. Dead-tree occupancy of the target is validated in the UI
  // layer (GardenScene knows the dead-tree positions), so it isn't rechecked here.
  const movePlantedTree = useCallback(async (
    fromRow: number, fromCol: number, toRow: number, toCol: number,
  ): Promise<boolean> => {
    const fromKey = `${fromRow},${fromCol}`;
    const toKey = `${toRow},${toCol}`;
    if (fromKey === toKey) return false;

    const moving = gardenData.plantedTrees[fromKey];
    if (!moving) return false;

    // Target must be fully recovered and not the center (main tree) tile.
    if (getTileState(toRow, toCol) !== 'recovered') return false;
    if (deadTreeStands(toRow, toCol, gardenData.deadTreesRemoved)) return false;
    const center = Math.floor(MAX_GRID_SIZE / 2);
    if (toRow === center && toCol === center) return false;

    const target = gardenData.plantedTrees[toKey];
    const nextPlanted = { ...gardenData.plantedTrees };
    if (target) {
      // Swap the two trees.
      nextPlanted[toKey] = moving;
      nextPlanted[fromKey] = target;
    } else {
      // Move into the empty tile.
      nextPlanted[toKey] = moving;
      delete nextPlanted[fromKey];
    }

    const updated = { ...gardenData, plantedTrees: nextPlanted };
    setGardenData(updated);
    // Persist in the background rather than awaiting it. Every rejection path
    // above returns before this point, so success is already decided here and
    // the write cannot change the outcome - but the caller keeps the drag ghost
    // on screen until this resolves, so awaiting a full JSON.stringify of the
    // garden plus an AsyncStorage write showed up as a visible stall on drop.
    queueSaveGarden(updated);
    return true;
  }, [gardenData, getTileState, queueSaveGarden]);

  // ─── Tree inventory ────────────────────────────────────────────────────────
  const saveInventory = useCallback(async (inv: Record<string, number>) => {
    try {
      await AsyncStorage.setItem(INVENTORY_STORAGE_KEY, JSON.stringify(inv));
    } catch (e) {
      console.error('Failed to save tree inventory:', e);
    }
  }, []);

  const purchaseTree = useCallback(async (treeId: string, cost: number): Promise<boolean> => {
    if (coins < cost) return false;
    if (!onSpendCoins) return false;
    
    onSpendCoins(cost);
    const updated = { ...treeInventory, [treeId]: (treeInventory[treeId] || 0) + 1 };
    setTreeInventory(updated);
    await saveInventory(updated);
    return true;
  }, [coins, treeInventory, onSpendCoins, saveInventory]);

  const useTreeFromInventory = useCallback(async (treeId: string): Promise<boolean> => {
    // Basic tree is free and unlimited
    if (treeId === 'Basic') return true;
    
    const count = treeInventory[treeId] || 0;
    if (count <= 0) return false;
    
    const updated = { ...treeInventory, [treeId]: count - 1 };
    setTreeInventory(updated);
    await saveInventory(updated);
    return true;
  }, [treeInventory, saveInventory]);

  const getOwnedTreeTypes = useCallback((): string[] => {
    // Return owned types sorted by their position in TREE_CATALOG so the
    // tree picker always matches the shop's display order.
    return TREE_CATALOG
      .filter(item => item.id === 'Basic' || (treeInventory[item.id] ?? 0) > 0)
      .map(item => item.id);
  }, [treeInventory]);

  // ─── Decay status ──────────────────────────────────────────────────────────
  const isDecaying = daysSinceLastXP > 1; // Past the 1-day grace period

  const updateLastXPTimestamp = useCallback(async () => {
    const updated = { ...gardenData, lastXPGainTimestamp: Date.now() };
    setGardenData(updated);
    await saveGarden(updated);
  }, [gardenData, saveGarden]);

  const setLastXPTimestamp = useCallback(async (timestamp: number) => {
    const updated = { ...gardenData, lastXPGainTimestamp: timestamp };
    setGardenData(updated);
    await saveGarden(updated);
  }, [gardenData, saveGarden]);

  // ─── Debug: generate a random garden for screenshots (dev only) ──────────
  // Rolls a fresh garden each call - random size, random planting density,
  // random species mix and growth stages - so App Store shots can be taken
  // without playing to that state. Writes garden data directly, bypassing
  // tile-state and inventory checks; this is a cosmetic snapshot, not real
  // progression.
  //
  // Two constraints shape this, both learned the hard way:
  //
  // 1. XP is set JUST BELOW the expansion gate for the chosen size. Tile
  //    recovery is forced via tileOverrides instead, which canExpandOneStep
  //    deliberately does not count. If XP alone were pushed high enough to
  //    recover the tiles, canExpand would flip true and the expansion modal
  //    would auto-open 500ms later, right over the shot.
  //
  // 2. Tree count is capped and density kept moderate. Planted trees are
  //    viewport-culled, but a fully-planted max grid viewed zoomed out has
  //    every tree genuinely on screen, so culling cannot help and ~340 live
  //    tree components drop the frame rate. Normal play never reaches that
  //    (you would have to buy hundreds of trees); only a debug fill can.
  //
  // 3. Growth stage is bounded per ring, never picked freely. In real play a
  //    tile can't be planted before its ring finishes recovering, and rings
  //    recover strictly inner-to-outer, so an outer tree can never have had
  //    more time to grow than an inner one. A naive random stage per tile
  //    could easily put a flourishing tree at the edge and a sapling in the
  //    centre - this derives each ring's ceiling from the real recovery
  //    schedule so that can't happen.
  const debugGenerateGarden = useCallback(async (
    applyXP: (xp: number) => Promise<void>,
    opts?: { size?: GardenSizePreset; density?: GardenDensityPreset },
  ): Promise<{ gridSize: number; treeCount: number }> => {
    // Only ever invoked from the __DEV__ Developer Tools modal; refuses to run
    // in a release build rather than relying on that gate alone.
    if (!__DEV__) return { gridSize: 0, treeCount: 0 };
    const pick = <T,>(arr: T[]): T => arr[Math.floor(Math.random() * arr.length)];

    // No preset given: roll across the whole pool, the original behaviour.
    const sizePool = opts?.size
      ? SIZE_PRESETS[opts.size]
      : [...SIZE_PRESETS.small, ...SIZE_PRESETS.medium, ...SIZE_PRESETS.large];
    const size = pick(sizePool);

    // Smallest XP at which this size could expand, minus one - see note 1.
    let lo = 0;
    let hi = schedule.length > 0 ? schedule[schedule.length - 1].cumulativeXP : 0;
    while (lo < hi) {
      const mid = Math.floor((lo + hi) / 2);
      if (canExpandOneStep(mid, schedule, size, MAX_GRID_SIZE).canExpand) hi = mid;
      else lo = mid + 1;
    }
    const targetXP = Math.max(0, lo - 1);
    await applyXP(targetXP);

    // Force every in-grid tile recovered so the garden reads as established.
    const center = Math.floor(MAX_GRID_SIZE / 2);
    const half = Math.floor(size / 2);
    const tileOverrides: Record<string, TileState> = {};
    const plantable: string[] = [];
    for (let row = center - half; row <= center + half; row++) {
      for (let col = center - half; col <= center + half; col++) {
        tileOverrides[`${row},${col}`] = 'recovered';
        // The centre tile renders the original tree separately.
        if (row === center && col === center) continue;
        plantable.push(`${row},${col}`);
      }
    }

    // Partial planting looks more like a real garden than wall-to-wall trees.
    // The old flat cap of 90 trees is gone: it silently overrode the density on
    // anything above ~11x11, so "dense" on a large garden would have come back
    // looking sparse. Density now means what it says, which does mean
    // dense + large is genuinely heavy to render (~320 trees on a 19x19) - it
    // is a screenshot tool, and the tree count is reported back so it is
    // visible rather than surprising.
    const [dLo, dHi] = DENSITY_PRESETS[opts?.density ?? 'partial'];
    const density = dLo + Math.random() * (dHi - dLo);
    const treeCount = Math.round(plantable.length * density);
    for (let i = plantable.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [plantable[i], plantable[j]] = [plantable[j], plantable[i]];
    }

    // ── Maturity must respect the same rule real play does: an outer ring
    // can never be planted before the ring inside it finishes recovering, so
    // it can never have had more time to grow. Rings recover strictly in
    // order (ring r completes in full before ring r+1 starts - see
    // generateRecoveryOrder), so the earliest an outer-ring tile could have
    // been planted is strictly later than the earliest an inner-ring tile
    // could have been. That gives every ring a hard maturity ceiling -
    // targetXP minus the XP at which that ring's first tile recovered -
    // which is non-increasing outward by construction, not by guesswork.
    const recoveredAtXP = new Map<string, number>();
    for (const entry of schedule) {
      if (entry.phase === 'recovered') recoveredAtXP.set(`${entry.row},${entry.col}`, entry.cumulativeXP);
    }
    const ringOf = (row: number, col: number) => Math.max(Math.abs(row - center), Math.abs(col - center));
    const ringEarliestXP = new Map<number, number>();
    for (const key of plantable) {
      const [r, c] = key.split(',').map(Number);
      const ring = ringOf(r, c);
      const xp = recoveredAtXP.get(key) ?? 0; // centre cross: recovered since XP 0
      const prev = ringEarliestXP.get(ring);
      if (prev === undefined || xp < prev) ringEarliestXP.set(ring, xp);
    }
    // No tiles beyond the garden's outer ring, so its ceiling is 0 - the
    // outermost ring's lower bound, keeping it from floating above 0.
    const ringCeiling = (ring: number) => Math.max(0, targetXP - (ringEarliestXP.get(ring) ?? targetXP));

    // Stage thresholds mirror TREE_STAGES in GardenScene.tsx (sapling 0,
    // growing 15, grown 75, flourishing 175+) - duplicated rather than
    // imported since that file pulls in the whole rendering module.
    const MATURE_XP = 175;
    const MID_XP = 15;

    // Majority fully grown, a small slice in the middle stages, a few
    // saplings - by weighted category rather than one flat random draw across
    // each ring's whole range, which produced too even a mix (as much visibly
    // young growth as mature).
    //
    // plantedAtXP may go negative - stage is just (currentXP - plantedAtXP),
    // so this is how a small, low-XP garden can still show grown trees near
    // the centre.
    const treeIds = TREE_CATALOG.map(item => item.id);
    const plantedTrees: Record<string, PlantedTree> = {};
    for (const key of plantable.slice(0, treeCount)) {
      const [row, col] = key.split(',').map(Number);
      const ring = ringOf(row, col);
      const upper = ringCeiling(ring);
      const lower = ringCeiling(ring + 1);

      const roll = Math.random();
      // [targetLo, targetHi]: the XP band this tree is aiming for, before
      // being clamped to what this ring's ceiling actually allows.
      const [targetLo, targetHi] = roll < 0.65 ? [MATURE_XP, Math.max(MATURE_XP, upper)]
        : roll < 0.90 ? [MID_XP, MATURE_XP]
        : [0, MID_XP];

      const lo = Math.max(lower, targetLo);
      const hi = Math.min(upper, targetHi);
      // The target band can be entirely outside what this ring allows - an
      // outer ring rolled "mature" but its ceiling never reaches 175, or an
      // old inner ring rolled "sapling" but its floor is already past 15.
      // Fall back to the ring's own full range so the tree still lands
      // somewhere valid, rather than clamping to a single boundary value that
      // would make every such tree in the ring identical.
      const maturity = lo <= hi ? lo + Math.random() * (hi - lo)
        : lower + Math.random() * (upper - lower);
      plantedTrees[key] = { type: pick(treeIds), plantedAtXP: targetXP - maturity };
    }

    const updated: GardenData = {
      gridSize: size,
      tileOverrides,
      deadTreesRemoved: [],
      plantedTrees,
      lastExpansionSize: size,
      lastXPGainTimestamp: Date.now(),
    };
    setGardenData(updated);
    await saveGarden(updated);
    return { gridSize: size, treeCount };
  }, [schedule, saveGarden]);

  return {
    gardenData,
    loading,
    getTileState,
    isFaded,
    totalRecoveredTiles,
    totalRecoveringTiles,
    nextRecoveryXP,
    currentRecoveryProgress,
    gridSize,
    canExpand,
    pendingGridSize,
    confirmExpansion,
    gridLimitReached,
    gardenFull: gridSize >= effectiveMaxGrid && effectiveMaxGrid < MAX_GRID_SIZE && totalRecoveredTiles >= gridSize * gridSize,
    recoveryQueue,
    pendingTransitions,
    clearTransitions,
    skipRecoveryWithCoins,
    getSkipCost,
    removeDeadTree,
    isDeadTreeRemoved,
    getPlantedTree,
    plantTree,
    removePlantedTree,
    removePlantedTrees,
    movePlantedTree,
    treeInventory,
    purchaseTree,
    useTreeFromInventory,
    getOwnedTreeTypes,
    updateLastXPTimestamp,
    setLastXPTimestamp,
    daysSinceLastXP,
    isDecaying,
    lastXPGainTimestamp: gardenData.lastXPGainTimestamp,
    debugGenerateGarden,
  };
}
