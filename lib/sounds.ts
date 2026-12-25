// ─── The app's sounds ────────────────────────────────────────────────────────
//
// Everything that makes a noise goes through here, so the silent switch, the
// Settings switches and the loudness are decided once.
//
// Sounds are loaded ahead of time: loading one at the moment it is needed takes
// up to 400ms, and a sound that lands after the thing it belongs to feels broken.
// Nothing here may throw or hold anything up. A sound that fails is just silent.

import { useSyncExternalStore } from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { Audio, InterruptionModeIOS } from 'expo-av';
import { beadVolume, loopFade, mayPlay } from './soundRules';

const FILES = {
  prayer: require('../assets/sounds/game/prayer.mp3'),
  ground: require('../assets/sounds/game/ground.mp3'),
  treeGrows: require('../assets/sounds/game/tree-grows.mp3'),
  bead: require('../assets/sounds/game/bead.mp3'),
  tasbihRound: require('../assets/sounds/game/tasbih-round.mp3'),
  coins: require('../assets/sounds/game/coins.mp3'),
  spend: require('../assets/sounds/game/spend.mp3'),
  hold: require('../assets/sounds/game/hold.mp3'),
  planted: require('../assets/sounds/game/planted.mp3'),
  lift: require('../assets/sounds/game/lift.mp3'),
  place: require('../assets/sounds/game/place.mp3'),
  cannot: require('../assets/sounds/game/cannot.mp3'),
  chop: require('../assets/sounds/Wood_Chopping_Noise.m4a'),
  qibla: require('../assets/sounds/game/qibla.mp3'),
  fivePrayers: require('../assets/sounds/game/five-prayers.mp3'),
  streak: require('../assets/sounds/game/streak.mp3'),
  bonus: require('../assets/sounds/game/bonus.mp3'),
  flourish: require('../assets/sounds/game/flourish.mp3'),
  freeze: require('../assets/sounds/game/freeze.mp3'),
  welcome: require('../assets/sounds/game/welcome.mp3'),
  week: require('../assets/sounds/game/week.mp3'),
  biggerGround: require('../assets/sounds/game/bigger-ground.mp3'),
  biggerCelebration: require('../assets/sounds/game/bigger-celebration.mp3'),
} as const;
export type SoundName = keyof typeof FILES;

/** The recordings were evened out against each other, so nearly all share one level. */
const LOUDNESS = 0.8;
const QUIETER: Partial<Record<SoundName, number>> = { ground: 0.7, treeGrows: 0.8, chop: 0.75 };
/** The same sound asked for again within this long plays once. */
const QUIET_MS = 350;
/** Enough bead copies that a new tap never has to cut the last one short. */
const BEADS = 4;

// ─── The two switches in Settings ────────────────────────────────────────────

const EFFECTS_KEY = '@GrowPray:soundEffects';
const GARDEN_KEY = '@GrowPray:gardenSounds';

type Settings = { effects: boolean; garden: boolean };
// Both are on until someone turns them off. The garden waits for the saved choice
// to be read, so it never starts up for someone who has turned it off.
let settings: Settings = { effects: true, garden: false };
const listeners = new Set<() => void>();

function change(next: Partial<Settings>) {
  settings = { ...settings, ...next };
  listeners.forEach((tell) => tell());
}

export function useSoundSettings(): Settings {
  return useSyncExternalStore(
    (tell) => { listeners.add(tell); return () => { listeners.delete(tell); }; },
    () => settings,
  );
}

export function setSoundEffects(on: boolean) {
  change({ effects: on });
  AsyncStorage.setItem(EFFECTS_KEY, on ? '1' : '0').catch(() => {});
  if (on) playSound('ground');
}

export function setGardenSounds(on: boolean) {
  change({ garden: on });
  AsyncStorage.setItem(GARDEN_KEY, on ? '1' : '0').catch(() => {});
}

// ─── Loading ─────────────────────────────────────────────────────────────────

const loaded: Partial<Record<SoundName, Audio.Sound[]>> = {};

const ready: Promise<unknown> = (async () => {
  try {
    const [effects, garden] = await Promise.all([AsyncStorage.getItem(EFFECTS_KEY), AsyncStorage.getItem(GARDEN_KEY)]);
    change({ effects: effects !== '0', garden: garden !== '0' });
  } catch { change({ garden: true }); }
  // Quiet when the phone is on silent, and never stops something the person is
  // already listening to, such as a recitation in another app.
  await Audio.setAudioModeAsync({
    playsInSilentModeIOS: false,
    interruptionModeIOS: InterruptionModeIOS.MixWithOthers,
    staysActiveInBackground: false,
    shouldDuckAndroid: false,
  }).catch(() => {});
})();

// One at a time and most used first, so this never competes with the garden loading.
(async () => {
  await ready;
  for (const name of Object.keys(FILES) as SoundName[]) {
    const copies: Audio.Sound[] = [];
    try {
      for (let i = 0; i < (name === 'bead' ? BEADS : 1); i++) {
        const { sound } = await Audio.Sound.createAsync(FILES[name], { shouldPlay: false });
        copies.push(sound);
      }
    } catch { /* silent */ }
    if (copies.length) loaded[name] = copies;
  }
})();

// ─── Playing ─────────────────────────────────────────────────────────────────

const lastPlayed: Partial<Record<SoundName, number>> = {};

function start(sound: Audio.Sound, volume: number) {
  // Rewinding, setting the level and playing in one call keeps them in order.
  sound.setStatusAsync({ positionMillis: 0, volume, shouldPlay: true }).catch(() => {});
}

/** Plays a sound, now or `delayMs` from now. Returns a way to call it off. */
export function playSound(name: SoundName, delayMs = 0): () => void {
  if (delayMs > 0) {
    const timer = setTimeout(() => playSound(name), delayMs);
    return () => clearTimeout(timer);
  }
  const sound = loaded[name]?.[0];
  const now = Date.now();
  if (sound && settings.effects && mayPlay(lastPlayed[name], now, QUIET_MS)) {
    lastPlayed[name] = now;
    start(sound, LOUDNESS * (QUIETER[name] ?? 1));
  }
  return () => stopSound(name);
}

export function stopSound(name: SoundName) {
  loaded[name]?.forEach((s) => { s.setStatusAsync({ shouldPlay: false }).catch(() => {}); });
}

let bead = 0;
let lastBead = -Infinity;
/** One tasbih bead. The copies take turns and nothing waits, however fast the tapping. */
export function playBead() {
  const beads = loaded.bead;
  const now = Date.now();
  const volume = beadVolume(Math.abs(now - lastBead));
  if (!beads || !settings.effects || volume === 0) return;
  lastBead = now;
  bead = (bead + 1) % beads.length;
  start(beads[bead], LOUDNESS * volume);
}

// ─── The garden in the background ────────────────────────────────────────────

const GARDEN = {
  day: require('../assets/sounds/game/garden-day.mp3'),
  night: require('../assets/sounds/game/garden-night.mp3'),
};
const FADE_MS = 3000;
const STEP_MS = 200;

/** Starts the garden's sounds, looping, and returns a way to fade them out. */
export function startGardenSounds(isDay: boolean): () => void {
  // Two copies take turns, each fading in while the other fades out, because a
  // single looping recording leaves a small gap at its join.
  const players: { sound: Audio.Sound; began: number; length: number }[] = [];
  let level = 0;
  let wanted = 1;
  let busy = false;
  let timer: ReturnType<typeof setInterval> | null = null;

  const add = async () => {
    busy = true;
    try {
      const { sound, status } = await Audio.Sound.createAsync(GARDEN[isDay ? 'day' : 'night'], { shouldPlay: wanted > 0, volume: 0 });
      if (wanted === 0) { sound.unloadAsync().catch(() => {}); return; }
      players.push({ sound, began: Date.now(), length: (status.isLoaded && status.durationMillis) || 44000 });
    } catch { /* silent */ } finally { busy = false; }
  };
  const finish = () => {
    if (timer) clearInterval(timer);
    timer = null;
    players.splice(0).forEach((p) => p.sound.unloadAsync().catch(() => {}));
  };

  add();
  timer = setInterval(() => {
    level += Math.sign(wanted - level) * Math.min(Math.abs(wanted - level), STEP_MS / (wanted ? 1500 : 700));
    if (wanted === 0 && level <= 0) { finish(); return; }
    const now = Date.now();
    for (const p of [...players]) {
      const at = now - p.began;
      if (at >= p.length) {
        players.splice(players.indexOf(p), 1);
        p.sound.unloadAsync().catch(() => {});
      } else {
        p.sound.setStatusAsync({ volume: LOUDNESS * level * loopFade(at, p.length, FADE_MS) }).catch(() => {});
      }
    }
    const newest = players[players.length - 1];
    if (wanted && !busy && (!newest || now - newest.began >= newest.length - FADE_MS)) add();
  }, STEP_MS);

  return () => { wanted = 0; };
}
