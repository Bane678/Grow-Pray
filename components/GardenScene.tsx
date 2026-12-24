import React, { useRef, useState, useEffect, useLayoutEffect, useMemo, useCallback } from 'react';
import { View, Text, StyleSheet, Image, Animated, Easing, Dimensions, type ViewStyle } from 'react-native';
import { GestureHandlerRootView, PinchGestureHandler, RotationGestureHandler, PanGestureHandler, State, Gesture, GestureDetector } from 'react-native-gesture-handler';
import { TileState, PlantedTree, TileTransition } from '../hooks/useGardenState';
import { TREE_CATALOG } from './ShopModal';
import { Underlay } from './onboarding/GardenPicture';
import { DEAD_TREE_PLACES } from '../lib/deadTrees';
import { standAt } from '../lib/treeFeet';
import { GroundTile } from './GroundTile';
import { GroundSides } from './GroundSides';
import { ARRIVAL_MS, GardenArrival, SETTLED_MS, THUMP_MS, arrivalShake, growIn, springUp } from './GardenArrival';
import { playSound, stopSound } from '../lib/sounds';
import { FADED_TREES } from './fadedTrees';
import { DEAD_ZONE, GAIN, normalAngle, panAfterTurn, restingAngle, spinOn, turnFor, turnPoint, twistFor, type Point } from '../lib/gardenTurn';
import { useReduceMotion } from './Celebrations';
import * as Haptics from 'expo-haptics';

const PARTICLE_IMAGES = [
    require('../assets/Garden Assets/Icons/particles/p0.png'),
    require('../assets/Garden Assets/Icons/particles/p1.png'),
    require('../assets/Garden Assets/Icons/particles/p2.png'),
    require('../assets/Garden Assets/Icons/particles/p3.png'),
    require('../assets/Garden Assets/Icons/particles/p4.png'),
    require('../assets/Garden Assets/Icons/particles/p5.png'),
    require('../assets/Garden Assets/Icons/particles/p6.png'),
    require('../assets/Garden Assets/Icons/particles/p7.png'),
    require('../assets/Garden Assets/Icons/particles/p8.png'),
    require('../assets/Garden Assets/Icons/particles/p9.png'),
    require('../assets/Garden Assets/Icons/particles/p10.png'),
    require('../assets/Garden Assets/Icons/particles/p11.png'),
];

const COLORS = {
    skyBg: '#0f1526',
};

// ─── Idle Ambient Animations ───────────────────────────────────────────────────
const { width: SCREEN_W, height: SCREEN_H } = Dimensions.get('window');

// ── Star field ────────────────────────────────────────────────────────────────
// Stars span the full sky but get smaller and dimmer toward the bottom,
// creating a natural gradient that avoids overcrowding.
const STAR_DATA = Array.from({ length: 18 }, (_, i) => {
    const yFrac = ((i * 31 + 7) % 92 + 4) / 100;           // 4–96% - full screen
    const depth = 1 - yFrac;                                 // 1 at top → 0 at bottom
    return {
        x:    ((i * 47 + 13) % 97) / 100,
        y:    yFrac,
        r:    (1.0 + (i % 3) * 0.6) * (0.5 + depth * 0.5), // smaller toward bottom
        dur:  1800 + (i * 119) % 1600,
        init: ((i * 173) % 1000) / 1000,
        peak: 0.15 + depth * 0.40,                           // max brightness: 0.55 top → 0.15 bottom
    };
});

const StarField = React.memo(function StarField() {
    const anims = useRef(STAR_DATA.map(s => new Animated.Value(s.init))).current;
    useEffect(() => {
        const loops = anims.map((anim, i) => Animated.loop(Animated.sequence([
            Animated.timing(anim, { toValue: 1,   duration: STAR_DATA[i].dur, easing: Easing.inOut(Easing.sin), useNativeDriver: true }),
            Animated.timing(anim, { toValue: 0.1, duration: STAR_DATA[i].dur, easing: Easing.inOut(Easing.sin), useNativeDriver: true }),
        ])));
        loops.forEach(l => l.start());
        return () => loops.forEach(l => l.stop());
    }, []);
    return (
        <>
            {STAR_DATA.map((s, i) => (
                <Animated.View key={`star-${i}`} pointerEvents="none" style={{
                    position: 'absolute',
                    left: s.x * SCREEN_W, top: s.y * SCREEN_H,
                    width: s.r * 2, height: s.r * 2, borderRadius: s.r,
                    backgroundColor: '#ffffff',
                    opacity: anims[i].interpolate({ inputRange: [0, 1], outputRange: [0.03, s.peak] }),
                }} />
            ))}
        </>
    );
});

// ── Cloud drift ───────────────────────────────────────────────────────────────
const CLOUD_SPECS = [
    { startX: -180, endX: SCREEN_W + 180, y: 0.06, w: 120, h: 28, dur: 62000, alpha: 0.07 },
    { startX: -120, endX: SCREEN_W + 120, y: 0.14, w:  80, h: 20, dur: 84000, alpha: 0.05 },
    { startX: -200, endX: SCREEN_W + 200, y: 0.22, w: 160, h: 36, dur: 98000, alpha: 0.06 },
];

const CloudDrift = React.memo(function CloudDrift({ isDay = true }: { isDay?: boolean }) {
    const anims = useRef(CLOUD_SPECS.map((c, i) => {
        const frac = i / CLOUD_SPECS.length;
        return new Animated.Value(c.startX + (c.endX - c.startX) * frac);
    })).current;

    // These "clouds" are flat white capsules. Over the daytime sky, which is
    // already painted with cloud, they blend in as intended - but over the
    // night sky they read as grey pills sitting on top of the art. Fade them
    // out with the sky rather than trying to restyle a capsule into a cloud.
    // 1500ms matches SkyBackground's day/night crossfade so they leave together.
    const dayFade = useRef(new Animated.Value(isDay ? 1 : 0)).current;
    useEffect(() => {
        Animated.timing(dayFade, {
            toValue: isDay ? 1 : 0,
            duration: 1500,
            useNativeDriver: true,
        }).start();
    }, [isDay, dayFade]);

    useEffect(() => {
        const loops = CLOUD_SPECS.map((c, i) => {
            const frac = i / CLOUD_SPECS.length;
            return Animated.loop(Animated.sequence([
                Animated.timing(anims[i], { toValue: c.endX,   duration: c.dur * (1 - frac), easing: Easing.linear, useNativeDriver: true }),
                Animated.timing(anims[i], { toValue: c.startX, duration: 0,                  useNativeDriver: true }),
                Animated.timing(anims[i], { toValue: c.endX,   duration: c.dur,               easing: Easing.linear, useNativeDriver: true }),
            ]));
        });
        loops.forEach(l => l.start());
        return () => loops.forEach(l => l.stop());
    }, []);
    return (
        <>
            {CLOUD_SPECS.map((c, i) => (
                <Animated.View key={`cloud-${i}`} pointerEvents="none" style={{
                    position: 'absolute',
                    top: c.y * SCREEN_H, width: c.w, height: c.h,
                    borderRadius: c.h / 2, backgroundColor: '#ffffff',
                    opacity: dayFade.interpolate({ inputRange: [0, 1], outputRange: [0, c.alpha] }),
                    transform: [{ translateX: anims[i] }],
                }} />
            ))}
        </>
    );
});

// ── Pollen / dust motes ───────────────────────────────────────────────────────
// Tree-anchored: motes spawn at actual tree canopy positions.
// Each grown tree gets 1 mote, flourishing gets 2. Hard cap of 12 for performance.
const MAX_MOTES = 12;

type MoteSpec = {
    spawnX: number;
    spawnY: number;
    dx: number;
    dy: number;
    size: number;
    dur: number;
    delay: number;
    wobble: number;
    restDur: number;
};

// Generate a deterministic mote spec from a tree position + seed index
function makeMoteSpec(spawnX: number, spawnY: number, seed: number): MoteSpec {
    // Fan angle: deterministic spread per seed
    const angleDeg = -40 - ((seed * 73 + 11) % 101);  // -40° to -140°
    const rad = (angleDeg * Math.PI) / 180;
    const dist = 55 + (seed * 13) % 65;
    return {
        spawnX,
        spawnY,
        dx: Math.cos(rad) * dist,
        dy: Math.sin(rad) * dist,
        size: 1.5 + (seed % 3) * 0.7,
        dur: 5500 + (seed * 390) % 3500,
        delay: (seed * 490) % 5000,
        wobble: 6 + (seed * 4) % 10,
        restDur: 700 + (seed * 370) % 1300,
    };
}

function DustMote({ spec }: { spec: MoteSpec }) {
    const opacity = useRef(new Animated.Value(0)).current;
    const tx      = useRef(new Animated.Value(0)).current;
    const ty      = useRef(new Animated.Value(0)).current;
    const wobble  = useRef(new Animated.Value(0)).current;

    useEffect(() => {
        // Organic lateral breath - perpendicular oscillation independent of drift
        const wobbleDur = 1400 + (spec.delay % 700);
        const wobbleLoop = Animated.loop(Animated.sequence([
            Animated.timing(wobble, { toValue: -spec.wobble, duration: wobbleDur, easing: Easing.inOut(Easing.sin), useNativeDriver: true }),
            Animated.timing(wobble, { toValue:  spec.wobble, duration: wobbleDur, easing: Easing.inOut(Easing.sin), useNativeDriver: true }),
            Animated.timing(wobble, { toValue:  0,           duration: wobbleDur, easing: Easing.inOut(Easing.sin), useNativeDriver: true }),
        ]));
        wobbleLoop.start();

        // Fully native-driven cycle: drift → invisible reset → rest → repeat
        // No JS setValue calls, so no cross-thread frame glitches.
        const fadeInDur  = spec.dur * 0.22;
        const holdDur    = spec.dur * 0.46;
        const fadeOutDur = spec.dur * 0.32;

        const cycle = Animated.loop(Animated.sequence([
            // Phase 1: emerge from tree canopy and drift outward
            Animated.parallel([
                Animated.sequence([
                    Animated.timing(opacity, { toValue: 0.48, duration: fadeInDur, easing: Easing.out(Easing.quad), useNativeDriver: true }),
                    Animated.timing(opacity, { toValue: 0.43, duration: holdDur, useNativeDriver: true }),
                    Animated.timing(opacity, { toValue: 0,    duration: fadeOutDur, easing: Easing.in(Easing.quad), useNativeDriver: true }),
                ]),
                Animated.timing(tx, { toValue: spec.dx, duration: spec.dur, easing: Easing.out(Easing.cubic), useNativeDriver: true }),
                Animated.timing(ty, { toValue: spec.dy, duration: spec.dur, easing: Easing.out(Easing.cubic), useNativeDriver: true }),
            ]),
            // Phase 2: guard - wait a frame to ensure opacity=0 is committed before position snaps
            Animated.delay(50),
            // Phase 3: invisible reset back to origin
            Animated.parallel([
                Animated.timing(tx, { toValue: 0, duration: 1, useNativeDriver: true }),
                Animated.timing(ty, { toValue: 0, duration: 1, useNativeDriver: true }),
            ]),
            // Phase 4: rest invisibly before next pollen release
            Animated.delay(spec.restDur),
        ]));

        // Stagger start per mote
        const t = setTimeout(() => cycle.start(), spec.delay);
        return () => { clearTimeout(t); cycle.stop(); wobbleLoop.stop(); };
    }, []);

    return (
        <Animated.View pointerEvents="none" style={{
            position: 'absolute',
            left: spec.spawnX - spec.size / 2,
            top:  spec.spawnY - spec.size / 2,
            width: spec.size * 4, height: spec.size * 4,
            opacity,
            transform: [
                // Animated.add merges primary drift + lateral wobble in one transform
                { translateX: Animated.add(tx, wobble) },
                { translateY: ty },
            ],
        }}>
            <Image source={ASSETS.pollenMote} style={{ width: spec.size * 4, height: spec.size * 4 }} resizeMode="contain" />
        </Animated.View>
    );
}

const FloatingParticles = React.memo(function FloatingParticles({ treePositions }: {
    treePositions: { x: number; y: number; isFlourishing: boolean }[];
}) {
    // Generate mote specs from tree positions - stable identity via useMemo
    const specs = useMemo(() => {
        const result: MoteSpec[] = [];
        let seed = 0;
        for (const tree of treePositions) {
            if (result.length >= MAX_MOTES) break;
            // Canopy offset: motes spawn above tree center
            const canopyY = tree.y - 20;
            // Small random scatter around canopy center
            const scatter1X = ((seed * 47 + 13) % 21) - 10;
            const scatter1Y = ((seed * 31 + 7) % 11) - 5;
            result.push(makeMoteSpec(tree.x + scatter1X, canopyY + scatter1Y, seed));
            seed++;
            // Flourishing trees get a second mote
            if (tree.isFlourishing && result.length < MAX_MOTES) {
                const scatter2X = ((seed * 59 + 23) % 21) - 10;
                const scatter2Y = ((seed * 37 + 11) % 11) - 5;
                result.push(makeMoteSpec(tree.x + scatter2X, canopyY + scatter2Y, seed));
                seed++;
            }
        }
        return result;
    }, [treePositions]);

    return <>{specs.map((s, i) => <DustMote key={i} spec={s} />)}</>;
});

// ── Falling Leaves ────────────────────────────────────────────────────────────
// Occasional small leaves drift down from the tree canopy zone.
// Sparse and gentle - long rest periods between each cycle.
const GARDEN_CX = SCREEN_W / 2;
const GARDEN_CY = SCREEN_H * 0.42;
const LEAF_COUNT = 3;
const LEAF_SPECS = Array.from({ length: LEAF_COUNT }, (_, i) => {
    const spawnX = GARDEN_CX + (((i * 67 + 11) % 51) - 25) / 25 * SCREEN_W * 0.18;
    const spawnY = GARDEN_CY - SCREEN_H * 0.04 + (((i * 37 + 7) % 31) - 15) / 15 * SCREEN_H * 0.03;
    const lateralDrift = ((i * 41 + 5) % 60) - 30;
    const fallDist = 60 + (i * 29) % 80;
    return {
        spawnX, spawnY,
        dx: lateralDrift,
        dy: fallDist,
        w: 3 + (i % 3) * 1.0,
        h: (3 + (i % 3) * 1.0) * (1.3 + (i % 2) * 0.3),
        dur: 4000 + (i * 670) % 3000,
        delay: (i * 2700) % 12000,
        restDur: 6000 + (i * 1170) % 8000,
        wobbleAmp: 8 + (i * 3) % 8,
        color: (['#c8a060', '#7da84e', '#d4b896', '#89a85c', '#e8a87c', '#a8c45a'] as const)[i % 6],
    };
});

function FallingLeaf({ spec }: { spec: typeof LEAF_SPECS[0] }) {
    const opacity = useRef(new Animated.Value(0)).current;
    const tx      = useRef(new Animated.Value(0)).current;
    const ty      = useRef(new Animated.Value(0)).current;
    const rotate  = useRef(new Animated.Value(0)).current;
    const wobble  = useRef(new Animated.Value(0)).current;

    useEffect(() => {
        const wobbleDur = 1200 + (spec.delay % 500);
        const wobbleLoop = Animated.loop(Animated.sequence([
            Animated.timing(wobble, { toValue:  spec.wobbleAmp, duration: wobbleDur, easing: Easing.inOut(Easing.sin), useNativeDriver: true }),
            Animated.timing(wobble, { toValue: -spec.wobbleAmp, duration: wobbleDur, easing: Easing.inOut(Easing.sin), useNativeDriver: true }),
            Animated.timing(wobble, { toValue:  0,              duration: wobbleDur, easing: Easing.inOut(Easing.sin), useNativeDriver: true }),
        ]));
        wobbleLoop.start();

        const fadeInDur  = spec.dur * 0.15;
        const holdDur    = spec.dur * 0.55;
        const fadeOutDur = spec.dur * 0.30;

        const cycle = Animated.loop(Animated.sequence([
            // Phase 1: drift and tumble
            Animated.parallel([
                Animated.sequence([
                    Animated.timing(opacity, { toValue: 0.55, duration: fadeInDur, easing: Easing.out(Easing.quad), useNativeDriver: true }),
                    Animated.timing(opacity, { toValue: 0.50, duration: holdDur, useNativeDriver: true }),
                    Animated.timing(opacity, { toValue: 0, duration: fadeOutDur, easing: Easing.in(Easing.quad), useNativeDriver: true }),
                ]),
                Animated.timing(tx, { toValue: spec.dx, duration: spec.dur, easing: Easing.inOut(Easing.sin), useNativeDriver: true }),
                Animated.timing(ty, { toValue: spec.dy, duration: spec.dur, easing: Easing.out(Easing.cubic), useNativeDriver: true }),
                Animated.timing(rotate, { toValue: 1, duration: spec.dur, easing: Easing.linear, useNativeDriver: true }),
            ]),
            // Phase 2: guard - wait a frame to ensure opacity=0 is committed before position snaps
            Animated.delay(50),
            // Phase 3: invisible instant reset (opacity is 0)
            Animated.parallel([
                Animated.timing(tx, { toValue: 0, duration: 1, useNativeDriver: true }),
                Animated.timing(ty, { toValue: 0, duration: 1, useNativeDriver: true }),
                Animated.timing(rotate, { toValue: 0, duration: 1, useNativeDriver: true }),
            ]),
            // Phase 4: rest before next leaf
            Animated.delay(spec.restDur),
        ]));

        const t = setTimeout(() => cycle.start(), spec.delay);
        return () => { clearTimeout(t); cycle.stop(); wobbleLoop.stop(); };
    }, []);

    return (
        <Animated.View pointerEvents="none" style={{
            position: 'absolute',
            left: spec.spawnX - spec.w * 2,
            top:  spec.spawnY - spec.h * 2,
            width: spec.w * 4,
            height: spec.h * 4,
            opacity,
            transform: [
                { translateX: Animated.add(tx, wobble) },
                { translateY: ty },
                { rotate: rotate.interpolate({ inputRange: [0, 1], outputRange: ['0deg', '540deg'] }) },
            ],
        }}>
            <Image source={ASSETS.fallingLeaf} style={{ width: spec.w * 4, height: spec.h * 4 }} resizeMode="contain" />
        </Animated.View>
    );
}

const FallingLeaves = React.memo(function FallingLeaves({ count }: { count: number }) {
    const visible = Math.min(count, LEAF_SPECS.length);
    return <>{LEAF_SPECS.slice(0, visible).map((s, i) => <FallingLeaf key={`leaf-${i}`} spec={s} />)}</>;
});

// Tile dimensions (actual asset is 1456x720, ~2:1 ratio)
const TILE_WIDTH = 1456;
const TILE_HEIGHT = 720;
const DISPLAY_SCALE = 0.08;
const SCALED_WIDTH = TILE_WIDTH * DISPLAY_SCALE;
const SCALED_HEIGHT = TILE_HEIGHT * DISPLAY_SCALE;

// Isometric step sizes
const STEP_X = SCALED_WIDTH / 2;
const STEP_Y = SCALED_HEIGHT / 2;

// ─── Turning the garden ──────────────────────────────────────────────────────
// How much the slanted view squashes the ground. See lib/gardenTurn.
const SQUASH = SCALED_HEIGHT / SCALED_WIDTH;

/** How many screens wide the garden is. The view steps back this far to show all of it. */
const farOut = (gridSize: number) => Math.max(1, (gridSize * SCALED_WIDTH) / SCREEN_W);

type Turn = NonNullable<ViewStyle['transform']>;
/** The ground turned by an angle: stretched square, turned, squashed again. */
const groundTurn = (rotate: any): any[] => [{ scaleY: SQUASH }, { rotate }, { scaleY: 1 / SQUASH }];
// Far past anything two fingers can do, so the angle is never cut short.
const ANGLES = 20;
const asAngle = (value: { interpolate: Animated.Value['interpolate'] }, sign: 1 | -1) => value.interpolate({
    inputRange: [-ANGLES, ANGLES],
    outputRange: [`${-ANGLES * sign}rad`, `${ANGLES * sign}rad`],
});

/**
 * Something standing at a spot on the ground. The ground under it turns; this
 * undoes the turn about that spot, so it moves round with the garden but stays
 * upright. It has no size of its own, and what is inside is placed around (0, 0).
 */
function Upright({ x, y, z, turn, children }: { x: number; y: number; z?: number; turn: Turn; children: React.ReactNode }) {
    return (
        <Animated.View pointerEvents="none" style={{ position: 'absolute', left: x, top: y, width: 0, height: 0, zIndex: z, transform: turn }}>
            {children}
        </Animated.View>
    );
}

// The order things are drawn in. The ground is at the bottom, then everything
// standing on it from back to front, then the marks that must never be hidden.
const Z_SELECTED = 900;
const Z_COVER = 950;
const Z_STANDING = 2000;
const Z_MARKS = 5000;

/** Which part of the garden to draw. Everything else is off the screen. */
type Cull =
    | { kind: 'window'; minX: number; maxX: number; minY: number; maxY: number }
    // While it turns, any spot this near the middle of the screen may swing into view.
    | { kind: 'turning'; at: Point; reach: number };

const ASSETS = {
    deadTile: require('../assets/Garden Assets/Ground Tiles/Dead_Tile.png'),
    recoveringTile: require('../assets/Garden Assets/Ground Tiles/Recovering_Tile.png'),
    recoveredTile: require('../assets/Garden Assets/Ground Tiles/Recovered_Tile.png'),
    sapling: require('../assets/Garden Assets/Tree Types/Basic Trees/Sapling_converted.png'),
    growingTree: require('../assets/Garden Assets/Tree Types/Basic Trees/Growing_Tree_converted.png'),
    grownTree: require('../assets/Garden Assets/Tree Types/Basic Trees/Grown_Tree_converted.png'),
    flourishingTree: require('../assets/Garden Assets/Tree Types/Basic Trees/Flourishing_Tree_converted.png'),
    deadTree: require('../assets/Garden Assets/Tree Types/Basic Trees/Dead_Tree.png'),
    // Palm tree sprites
    palmSapling:     require('../assets/Garden Assets/Tree Types/Palm Trees/Palm_Sapling.png'),
    palmGrowing:     require('../assets/Garden Assets/Tree Types/Palm Trees/Palm_Growing.png'),
    palmGrown:       require('../assets/Garden Assets/Tree Types/Palm Trees/Palm_Grown.png'),
    palmFlourishing: require('../assets/Garden Assets/Tree Types/Palm Trees/Palm_Flourishing.png'),
    // Willow tree sprites
    willowSapling:     require('../assets/Garden Assets/Tree Types/Willow Trees/Willow_Sapling.png'),
    willowGrowing:     require('../assets/Garden Assets/Tree Types/Willow Trees/Willow_Growing.png'),
    willowGrown:       require('../assets/Garden Assets/Tree Types/Willow Trees/Willow_Grown.png'),
    willowFlourishing: require('../assets/Garden Assets/Tree Types/Willow Trees/Willow_Flourishing.png'),
    // Oak tree sprites
    oakSapling:     require('../assets/Garden Assets/Tree Types/Oak Trees/Oak_Sapling.png'),
    oakGrowing:     require('../assets/Garden Assets/Tree Types/Oak Trees/Oak_Growing.png'),
    oakGrown:       require('../assets/Garden Assets/Tree Types/Oak Trees/Oak_Grown.png'),
    oakFlourishing: require('../assets/Garden Assets/Tree Types/Oak Trees/Oak_Flourishing.png'),
    // Cherry Blossom tree sprites
    cherryBlossomSapling:     require('../assets/Garden Assets/Tree Types/Cherry Blossom Trees/Cherry_Blossom_Sapling.png'),
    cherryBlossomGrowing:     require('../assets/Garden Assets/Tree Types/Cherry Blossom Trees/Cherry_Blossom_Growing.png'),
    cherryBlossomGrown:       require('../assets/Garden Assets/Tree Types/Cherry Blossom Trees/Cherry_Blossom_Grown.png'),
    cherryBlossomFlourishing: require('../assets/Garden Assets/Tree Types/Cherry Blossom Trees/Cherry_Blossom_Flourishing.png'),
    // Maple tree sprites
    mapleSapling:     require('../assets/Garden Assets/Tree Types/Maple Trees/Maple_Sapling.png'),
    mapleGrowing:     require('../assets/Garden Assets/Tree Types/Maple Trees/Maple_Growing.png'),
    mapleGrown:       require('../assets/Garden Assets/Tree Types/Maple Trees/Maple_Grown.png'),
    mapleFlourishing: require('../assets/Garden Assets/Tree Types/Maple Trees/Maple_Flourishing.png'),
    // Golden tree sprites
    goldenTreeSapling:     require('../assets/Garden Assets/Tree Types/Golden Trees/Golden_Tree_Sapling.png'),
    goldenTreeGrowing:     require('../assets/Garden Assets/Tree Types/Golden Trees/Golden_Tree_Growing.png'),
    goldenTreeGrown:       require('../assets/Garden Assets/Tree Types/Golden Trees/Golden_Tree_Grown.png'),
    goldenTreeFlourishing: require('../assets/Garden Assets/Tree Types/Golden Trees/Golden_Tree_Flourishing.png'),
    // Cedar tree sprites
    cedarSapling:     require('../assets/Garden Assets/Tree Types/Cedar Trees/Cedar_Sapling.png'),
    cedarGrowing:     require('../assets/Garden Assets/Tree Types/Cedar Trees/Cedar_Growing.png'),
    cedarGrown:       require('../assets/Garden Assets/Tree Types/Cedar Trees/Cedar_Grown.png'),
    cedarFlourishing: require('../assets/Garden Assets/Tree Types/Cedar Trees/Cedar_Flourished.png'),
    axeIcon: require('../assets/Garden Assets/Icons/Axe.png'),
    // Decoration sprites
    deadGrassTuft: require('../assets/Garden Assets/Ground Tiles/Dead_Grass_Tuft.png'),
    pebbles: require('../assets/Garden Assets/Ground Tiles/Pebbles.png'),
    wildflowers: require('../assets/Garden Assets/Ground Tiles/Wildflowers.png'),
    grassBlades: require('../assets/Garden Assets/Ground Tiles/Grass_Blades.png'),
    mushrooms: require('../assets/Garden Assets/Ground Tiles/Mushrooms.png'),
    clovers: require('../assets/Garden Assets/Ground Tiles/Clovers.png'),
    tuft1: require('../assets/Garden Assets/Ground Tiles/Tuft_1.png'),
    tuft2: require('../assets/Garden Assets/Ground Tiles/Tuft_2.png'),
    tuft3: require('../assets/Garden Assets/Ground Tiles/Tuft_3.png'),
    tuft4: require('../assets/Garden Assets/Ground Tiles/Tuft_4.png'),
    tuft5: require('../assets/Garden Assets/Ground Tiles/Tuft_5.png'),
    tuft6: require('../assets/Garden Assets/Ground Tiles/Tuft_6.png'),
    tuft7: require('../assets/Garden Assets/Ground Tiles/Tuft_7.png'),
    tuft8: require('../assets/Garden Assets/Ground Tiles/Tuft_8.png'),
    // Effect sprites
    emberMote: require('../assets/Garden Assets/Effects/Ember_Mote.png'),
    dewSparkle: require('../assets/Garden Assets/Effects/Dew_Sparkle.png'),
    pollenMote: require('../assets/Garden Assets/Effects/Pollen_Mote.png'),
    fallingLeaf:   require('../assets/Garden Assets/Effects/Falling_Leaf.png'),
    fruitCommon:   require('../assets/Garden Assets/Effects/Fruit_Common.png'),
    fruitPremium:  require('../assets/Garden Assets/Effects/Fruit_Premium.png'),
};

// Tree dimensions (actual asset is 848x1264)
const TREE_WIDTH = 848;
const TREE_HEIGHT = 1264;

// Vertical squash factor - compresses tree height to simulate a more overhead camera angle
// and reduce visual overlap between neighboring tiles. 1.0 = no squash, 0.7 = 30% shorter.
const TREE_SQUASH = 0.7;

// Tree growth stages with XP thresholds and scales
// Thresholds are XP earned SINCE planting. At ~25 XP/day (5 on-time prayers):
//   Sapling  → Growing:    ~1 day  (15 XP)
//   Growing  → Grown:      ~3 days (75 XP)
//   Grown    → Flourishing: ~1 week (175 XP)
const TREE_STAGES = [
    { name: 'sapling', minXP: 0, scale: 0.10, asset: 'sapling' },
    { name: 'growing', minXP: 15, scale: 0.12, asset: 'growingTree' },
    { name: 'grown', minXP: 75, scale: 0.14, asset: 'grownTree' },
    { name: 'flourishing', minXP: 175, scale: 0.16, asset: 'flourishingTree' },
] as const;

// Get current tree stage based on XP
const getTreeStage = (xp: number) => {
    for (let i = TREE_STAGES.length - 1; i >= 0; i--) {
        if (xp >= TREE_STAGES[i].minXP) {
            return TREE_STAGES[i];
        }
    }
    return TREE_STAGES[0];
};

// Dead tree dimensions (720x1472)
const DEAD_TREE_WIDTH = 720;
const DEAD_TREE_HEIGHT = 1472;
const DEAD_TREE_SCALE = 0.08;
const SCALED_DEAD_TREE_WIDTH = DEAD_TREE_WIDTH * DEAD_TREE_SCALE;
const SCALED_DEAD_TREE_HEIGHT = DEAD_TREE_HEIGHT * DEAD_TREE_SCALE * TREE_SQUASH;

/**
 * Where a tree's box goes so its trunk stands in the middle of the tile. The
 * boxes are wider than the picture, which sits in the middle of them.
 */
function standBox(name: string, width: number, height: number) {
    const picture = width * TREE_SQUASH;
    const spare = (width - picture) / 2;
    const at = standAt(name, picture, height);
    const [across, down] = at.transformOrigin.split(' ').map(parseFloat);
    return {
        left: at.left - spare,
        top: at.top,
        transformOrigin: `${((spare + (across / 100) * picture) / width) * 100}% ${down}%`,
    };
}
const DEAD_TREE_PLACE = standBox('deadTree', SCALED_DEAD_TREE_WIDTH, SCALED_DEAD_TREE_HEIGHT);


// Tile asset mapping
const TILE_ASSETS: Record<TileState, any> = {
    dead: ASSETS.deadTile,
    recovering: ASSETS.recoveringTile,
    recovered: ASSETS.recoveredTile,
};

// ─── LevelUpFX ────────────────────────────────────────────────────────────────
// Self-contained level-up celebration component.
// Fires sparkle burst + ring pulse + floating "Level Up!" text whenever
// `triggerKey` increments (triggerKey === 0 is the initial no-op state).
const NUM_FX_SPARKS = 10;
const FX_SPARK_RADIUS = 70;
const FX_RING_SIZE = 110;

const LevelUpFX = React.memo(function LevelUpFX({
    centerX,
    centerY,
    treeHeight,
    zIndex,
    triggerKey,
}: {
    centerX: number;
    centerY: number;
    treeHeight: number;
    zIndex: number;
    triggerKey: number;
}) {
    const [visible, setVisible] = useState(false);
    const sparkAnims = useRef(
        Array.from({ length: NUM_FX_SPARKS }, (_, i) => {
            const angle = (i / NUM_FX_SPARKS) * Math.PI * 2;
            return {
                tx: new Animated.Value(0),
                ty: new Animated.Value(0),
                opacity: new Animated.Value(0),
                targetX: Math.cos(angle) * FX_SPARK_RADIUS,
                targetY: Math.sin(angle) * FX_SPARK_RADIUS,
            };
        })
    ).current;
    const ringScale = useRef(new Animated.Value(0.5)).current;
    const ringOpacity = useRef(new Animated.Value(0)).current;
    const floatY = useRef(new Animated.Value(0)).current;
    const floatOpacity = useRef(new Animated.Value(0)).current;

    useEffect(() => {
        if (triggerKey === 0) return;

        // Reset all values
        sparkAnims.forEach(s => { s.tx.setValue(0); s.ty.setValue(0); s.opacity.setValue(0); });
        ringScale.setValue(0.5);
        ringOpacity.setValue(0);
        floatY.setValue(0);
        floatOpacity.setValue(0);
        setVisible(true);

        const sparkAnim = Animated.stagger(
            40,
            sparkAnims.map(s =>
                Animated.parallel([
                    Animated.timing(s.tx, { toValue: s.targetX, duration: 750, easing: Easing.out(Easing.cubic), useNativeDriver: true }),
                    Animated.timing(s.ty, { toValue: s.targetY, duration: 750, easing: Easing.out(Easing.cubic), useNativeDriver: true }),
                    Animated.sequence([
                        Animated.timing(s.opacity, { toValue: 1, duration: 80, useNativeDriver: true }),
                        Animated.timing(s.opacity, { toValue: 0, duration: 670, useNativeDriver: true }),
                    ]),
                ])
            )
        );

        const ringAnim = Animated.parallel([
            Animated.timing(ringScale, { toValue: 3.2, duration: 900, easing: Easing.out(Easing.cubic), useNativeDriver: true }),
            Animated.sequence([
                Animated.timing(ringOpacity, { toValue: 0.8, duration: 80, useNativeDriver: true }),
                Animated.timing(ringOpacity, { toValue: 0, duration: 820, useNativeDriver: true }),
            ]),
        ]);

        const textAnim = Animated.parallel([
            Animated.timing(floatY, { toValue: -75, duration: 1100, easing: Easing.out(Easing.cubic), useNativeDriver: true }),
            Animated.sequence([
                Animated.timing(floatOpacity, { toValue: 1, duration: 180, useNativeDriver: true }),
                Animated.delay(500),
                Animated.timing(floatOpacity, { toValue: 0, duration: 420, useNativeDriver: true }),
            ]),
        ]);

        Animated.parallel([sparkAnim, ringAnim, textAnim]).start(() => setVisible(false));
    }, [triggerKey]);

    if (!visible) return null;

    return (
        <>
            {/* Ring pulse - temporarily hidden */}
            {/* <Animated.View
                pointerEvents="none"
                style={{
                    position: 'absolute',
                    left: centerX - FX_RING_SIZE / 2,
                    top: centerY - FX_RING_SIZE / 2,
                    width: FX_RING_SIZE,
                    height: FX_RING_SIZE,
                    borderRadius: FX_RING_SIZE / 2,
                    borderWidth: 3,
                    borderColor: '#86efac',
                    backgroundColor: 'transparent',
                    zIndex: zIndex + 50,
                    opacity: ringOpacity,
                    transform: [{ scale: ringScale }],
                }}
            /> */}
            {/* Image particles */}
            {sparkAnims.map((s, i) => (
                <Animated.Image
                    key={`spark-fx-${i}`}
                    source={PARTICLE_IMAGES[i % PARTICLE_IMAGES.length]}
                    style={{
                        position: 'absolute',
                        left: centerX - 16,
                        top: centerY - treeHeight * 0.6 - 16,
                        width: 32,
                        height: 32,
                        zIndex: zIndex + 51,
                        opacity: s.opacity,
                        transform: [{ translateX: s.tx }, { translateY: s.ty }],
                    }}
                    resizeMode="contain"
                />
            ))}
            {/* Floating "Level Up!" text */}
            <Animated.View
                pointerEvents="none"
                style={{
                    position: 'absolute',
                    left: centerX - 55,
                    top: centerY - treeHeight * 0.7,
                    width: 110,
                    alignItems: 'center',
                    zIndex: zIndex + 52,
                    opacity: floatOpacity,
                    transform: [{ translateY: floatY }],
                }}
            >
                <Text style={{
                    color: '#fde047',
                    fontWeight: 'bold',
                    fontSize: 14,
                    textShadowColor: 'rgba(0,0,0,0.85)',
                    textShadowOffset: { width: 0, height: 1 },
                    textShadowRadius: 4,
                }}>Level Up!</Text>
            </Animated.View>
        </>
    );
});

// ─── Planted-tree sprite resolver ──────────────────────────────────────────────
// Pure helper (no hooks) that resolves which sprite / size / tint a planted tree
// should render at, accounting for growth stage and withering. Shared by the
// rendered tree (AnimatedPlantedTree) and the drag "ghost" shown while moving one.
function getPlantedTreeSprite(
    planted: PlantedTree,
    xp: number,
    tileState: TileState,
) {
    let { index: effectiveStageIndex } = getPlantedTreeStageWithIndex(xp, planted.plantedAtXP);

    const isDead = effectiveStageIndex < 0;
    if (!isDead && effectiveStageIndex >= TREE_STAGES.length) {
        effectiveStageIndex = TREE_STAGES.length - 1;
    }

    let ptWidth: number, ptHeight: number, ptAsset: any, ptName: string;
    if (isDead) {
        ptWidth = SCALED_DEAD_TREE_WIDTH * 0.9;
        ptHeight = SCALED_DEAD_TREE_HEIGHT * 0.9;
        ptAsset = ASSETS.deadTree;
        ptName = 'deadTree';
    } else {
        const effectiveStage = TREE_STAGES[effectiveStageIndex];
        const ptScale = effectiveStage.scale * 0.9;
        ptWidth = TREE_WIDTH * ptScale;
        ptHeight = TREE_HEIGHT * ptScale * TREE_SQUASH;
        ptAsset = ASSETS[effectiveStage.asset as keyof typeof ASSETS];
        ptName = effectiveStage.asset;
    }

    const catalogItem = planted.type !== 'Basic' ? TREE_CATALOG.find(t => t.id === planted.type) : null;
    // Use per-type custom sprite if available, otherwise fall back to tinted base sprite
    const stageName = !isDead ? TREE_STAGES[effectiveStageIndex]?.name : undefined;
    const customAssetKey = stageName ? catalogItem?.sprites?.[stageName as keyof NonNullable<typeof catalogItem>['sprites']] : undefined;
    if (customAssetKey && customAssetKey in ASSETS) {
        ptAsset = ASSETS[customAssetKey as keyof typeof ASSETS];
        ptName = customAssetKey;
    }
    // Apply per-tree scale override if defined for this stage
    if (!isDead && stageName && catalogItem?.scaleOverrides) {
        const overrideScale = catalogItem.scaleOverrides[stageName as keyof NonNullable<typeof catalogItem>['scaleOverrides']];
        if (overrideScale !== undefined) {
            ptWidth  = TREE_WIDTH  * overrideScale;
            ptHeight = TREE_HEIGHT * overrideScale * TREE_SQUASH;
        }
    }
    // A tree goes with its ground. The faded pictures share the healthy one's
    // size, trunk and foot, so only the picture changes.
    if (!isDead && tileState !== 'recovered') ptAsset = FADED_TREES[ptName]?.[tileState === 'dead' ? 1 : 0] ?? ptAsset;
    const tintStyle = (!isDead && !customAssetKey && catalogItem?.tint) ? { tintColor: catalogItem.tint } : {};
    return { effectiveStageIndex, isDead, ptWidth, ptHeight, ptAsset, tintStyle, place: standBox(ptName, ptWidth, ptHeight) };
}

// ─── AnimatedPlantedTree ───────────────────────────────────────────────────────
// Renders a single planted tree with level-up FX on stage advance.
// It is drawn around (0, 0), the middle of its tile: see Upright.
const AnimatedPlantedTree = React.memo(function AnimatedPlantedTree({
    swaySeed,
    planted,
    xp,
    tileState,
    editMode,
    swayDriver = null,
    dataReady = true,
}: {
    /** Any number of its own, so neighbours don't sway in step. */
    swaySeed: number;
    planted: PlantedTree;
    xp: number;
    tileState: TileState;
    editMode: boolean;
    /** Shared 0->1 sway clock for the whole garden; null disables sway. */
    swayDriver?: Animated.Value | null;
    /** Stored XP/garden data has landed; see the celebration guard below. */
    dataReady?: boolean;
}) {
    // Resolve sprite / size / tint (with withering penalty) via shared helper.
    const { effectiveStageIndex, ptWidth, ptHeight, ptAsset, tintStyle, place } =
        getPlantedTreeSprite(planted, xp, tileState);

    // Which tree is standing here. These two fields survive a move intact
    // (movePlantedTree relocates the object, it doesn't rebuild it) and never
    // change as a tree grows, so this identifies a specific tree across tiles.
    const treeIdentity = `${planted.type}:${planted.plantedAtXP}`;

    // Detect stage advances and fire level-up FX + scale bounce
    // Goes up when the tree grows, and when a prayer brings it back a step.
    const vigour = effectiveStageIndex * 3 + (tileState === 'recovered' ? 2 : tileState === 'recovering' ? 1 : 0);
    const prevVigourRef = useRef(vigour);
    const prevIdentityRef = useRef(treeIdentity);
    const [fxTrigger, setFxTrigger] = useState(0);
    const treeSizeAnim = useRef(new Animated.Value(1)).current;
    const jiggleAnim   = useRef(new Animated.Value(0)).current;

    // Sway is driven by ONE shared value for the whole garden, offset per tree,
    // exactly as the tiles' wind already works. Each tree used to run its own
    // four-step Animated.loop; on a 13x13 that was well over a hundred
    // concurrent loops, each updating a transform every frame on top of the pan
    // transform, which is what kept a zoomed-out swipe from holding 60fps.
    //
    // A single driver costs one loop no matter how large the garden gets. The
    // trade is that every tree now shares one period and differs only by phase,
    // which is the same trade the tiles already make and reads the same.
    const swayPhase = useMemo(
        () => (Math.abs(Math.round(swaySeed)) % 1000) / 1000,
        [swaySeed],
    );
    const swayRotate = useMemo(() => {
        if (!swayDriver) return '0rad';
        return Animated.add(swayDriver, swayPhase).interpolate({
            inputRange: [swayPhase, swayPhase + 0.25, swayPhase + 0.5, swayPhase + 0.75, swayPhase + 1],
            outputRange: ['0rad', '0.03rad', '0rad', '-0.03rad', '0rad'],
        });
    }, [swayDriver, swayPhase]);

    // iOS home-screen style jiggle while the garden is in edit mode.
    useEffect(() => {
        if (!editMode) {
            jiggleAnim.stopAnimation();
            jiggleAnim.setValue(0);
            return;
        }
        // Slower than the iOS original - these are trees in a calm garden, and
        // at the previous 140/280/140 the whole grid buzzed.
        const loop = Animated.loop(Animated.sequence([
            Animated.timing(jiggleAnim, { toValue:  1, duration: 230, easing: Easing.inOut(Easing.sin), useNativeDriver: true }),
            Animated.timing(jiggleAnim, { toValue: -1, duration: 460, easing: Easing.inOut(Easing.sin), useNativeDriver: true }),
            Animated.timing(jiggleAnim, { toValue:  0, duration: 230, easing: Easing.inOut(Easing.sin), useNativeDriver: true }),
        ]));
        loop.start();
        return () => loop.stop();
    }, [editMode]);

    // True only once a render has already been through here WITH the real data.
    // On launch `xp` is 0, so every tree first resolves to its earliest stage and
    // then jumps to its true one the moment storage answers. That jump is a stage
    // advance by every test below, so a mature garden fired this celebration on
    // EVERY tree at once - hundreds of JS-driven springs plus a LevelUpFX mount
    // each, all landing on the JS thread in the same tick. The springs then
    // advanced a frame at a time, which is the slow-motion popping on load.
    // Suppressing the first post-hydration transition costs nothing: there was no
    // level-up to celebrate, only a number arriving.
    const wasDataReadyRef = useRef(false);
    useEffect(() => {
        // This component is keyed by TILE, not by tree, so after a swap the same
        // instance is suddenly rendering a different tree. Comparing stage alone
        // meant dragging a flourishing tree onto a sapling's tile looked exactly
        // like a level-up and fired the whole celebration. Only celebrate when
        // the tree that advanced is the same one that was already standing here.
        const sameTree = prevIdentityRef.current === treeIdentity;
        // Read before updating: on the tick where data lands, both the flag and
        // the stage change arrive together, so gating on the CURRENT value would
        // still let the whole garden celebrate.
        const wasReady = wasDataReadyRef.current;
        wasDataReadyRef.current = dataReady;
        if (wasReady && sameTree && vigour > prevVigourRef.current) {
            setFxTrigger(n => n + 1);
            // Last of the three, after the prayer and the ground. One groan for
            // however many trees grew together.
            playSound('treeGrows', 1000);
            Animated.sequence([
                Animated.spring(treeSizeAnim, { toValue: 1.25, tension: 120, friction: 4, useNativeDriver: false }),
                Animated.spring(treeSizeAnim, { toValue: 1, tension: 80, friction: 8, useNativeDriver: false }),
            ]).start();
        }
        prevVigourRef.current = vigour;
        prevIdentityRef.current = treeIdentity;
    }, [vigour, treeIdentity, dataReady]);

    const posX = place.left;
    const posY = place.top;

    return (
        <>
            {/* Outer view: sway rotation on native driver (smooth, no JS overhead) */}
            <Animated.View
                pointerEvents="none"
                style={{
                    position: 'absolute',
                    left: posX,
                    top: posY,
                    width: ptWidth,
                    height: ptHeight,
                    transformOrigin: place.transformOrigin,
                    transform: [
                        { rotate: swayRotate },
                        { rotate: jiggleAnim.interpolate({ inputRange: [-1, 1], outputRange: ['-0.022rad', '0.022rad'] }) },
                    ],
                }}
            >
                {/* Inner view: level-up scale on JS driver so the image is re-rendered
                    at full resolution every frame - eliminates the grainy texture-stretch
                    artifact that native driver causes by rasterising at 1× then stretching. */}
                <Animated.View
                    style={{
                        width: ptWidth,
                        height: ptHeight,
                        transformOrigin: place.transformOrigin,
                        transform: [{ scale: treeSizeAnim }],
                    }}
                >
                    <Image
                        source={ptAsset}
                        style={{ width: ptWidth, height: ptHeight, ...tintStyle }}
                        resizeMode="contain"
                    />
                </Animated.View>
            </Animated.View>
            <LevelUpFX
                centerX={0}
                centerY={0}
                treeHeight={ptHeight}
                zIndex={0}
                triggerKey={fxTrigger}
            />
        </>
    );
});

// Temporary "just planted" spotlight - a soft ground glow plus a few expanding
// rings at a freshly placed tree so it's easy to spot. Fades itself out after
// ~3s and calls onDone so the parent can drop it. Grounded (flattened) to sit
// on the isometric floor rather than face the camera.
const JUST_PLANTED_COLOR = '#f4c77b'; // warm gold highlight
const JustPlantedPulse = React.memo(function JustPlantedPulse({
    x, y, zIndex, onDone,
}: { x: number; y: number; zIndex: number; onDone: () => void }) {
    const glow = useRef(new Animated.Value(0)).current;
    const r0 = useRef(new Animated.Value(0)).current;
    const r1 = useRef(new Animated.Value(0)).current;
    const r2 = useRef(new Animated.Value(0)).current;
    const rings = [r0, r1, r2];

    useEffect(() => {
        Animated.sequence([
            Animated.timing(glow, { toValue: 1, duration: 320, easing: Easing.out(Easing.quad), useNativeDriver: true }),
            Animated.delay(2000),
            Animated.timing(glow, { toValue: 0, duration: 680, easing: Easing.in(Easing.quad), useNativeDriver: true }),
        ]).start();
        const ringAnims = rings.map((a, i) => Animated.sequence([
            Animated.delay(i * 420),
            Animated.timing(a, { toValue: 1, duration: 1300, easing: Easing.out(Easing.quad), useNativeDriver: true }),
        ]));
        Animated.parallel(ringAnims).start();
        const t = setTimeout(onDone, 3000);
        return () => clearTimeout(t);
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, []);

    const RING_BASE = SCALED_WIDTH * 0.52;
    return (
        <View pointerEvents="none" style={{
            position: 'absolute',
            left: x,
            top: y,
            width: SCALED_WIDTH,
            height: SCALED_HEIGHT,
            zIndex,
            alignItems: 'center',
            justifyContent: 'center',
        }}>
            {/* Soft ground glow */}
            <Animated.View style={{
                position: 'absolute',
                width: RING_BASE * 1.5,
                height: RING_BASE * 1.5,
                borderRadius: RING_BASE,
                backgroundColor: JUST_PLANTED_COLOR,
                opacity: glow.interpolate({ inputRange: [0, 1], outputRange: [0, 0.3] }),
                transform: [{ scaleY: 0.5 }],
            }} />
            {/* Expanding rings */}
            {rings.map((a, i) => (
                <Animated.View key={i} style={{
                    position: 'absolute',
                    width: RING_BASE,
                    height: RING_BASE,
                    borderRadius: RING_BASE / 2,
                    borderWidth: 2.5,
                    borderColor: JUST_PLANTED_COLOR,
                    opacity: a.interpolate({ inputRange: [0, 0.15, 1], outputRange: [0, 0.75, 0] }),
                    transform: [
                        { scaleY: 0.5 },
                        { scale: a.interpolate({ inputRange: [0, 1], outputRange: [0.3, 1.8] }) },
                    ],
                }} />
            ))}
        </View>
    );
});

// AnimatedTile component - keeps previous tile underneath to prevent black flash during swap
// Supports ripple animation: scale + opacity spring on state transition
// ─── Tile decoration data ─────────────────────────────────────────────────────
// Deterministic decoration placement per tile - seeded by row+col so positions
// are stable across re-renders while still looking sparse and random.
// Bare earth has a stone or a dry tuft here and there. Grass has clumps standing
// up out of it, so it looks grown rather than painted on.
const DEAD_DECORATIONS = [ASSETS.deadGrassTuft, ASSETS.pebbles];
const PLAIN_TUFTS = [ASSETS.tuft1, ASSETS.tuft2, ASSETS.tuft3, ASSETS.tuft4, ASSETS.tuft5];
const FLOWER_TUFTS = [ASSETS.tuft6, ASSETS.tuft7, ASSETS.tuft8];
export const TUFT_PICTURES: number[] = [...PLAIN_TUFTS, ...FLOWER_TUFTS];
const RECOVERED_DECORATIONS = [ASSETS.wildflowers, ASSETS.mushrooms];
const DECO_SIZE = 16; // display size in px for each decoration sprite
const TUFT_RATIO = 22 / 38;

function seededUnit(seed: number) {
    const v = Math.sin(seed * 12.9898) * 43758.5453;
    return v - Math.floor(v);
}

interface Decoration { asset: any; x: number; y: number; width: number; height: number; flipX: boolean }

/** What grows on a tile, placed from its middle and listed back to front. */
function getTileDecorations(row: number, col: number, state: TileState, hasTree: boolean, sparse: boolean): Decoration[] {
    const seed = row * 92821 + col * 68917 + (state === 'dead' ? 11 : 29);
    const roll = seededUnit(seed + 1);
    const list: Decoration[] = [];
    const add = (asset: any, x: number, y: number, width: number, height: number, n: number) =>
        list.push({ asset, x, y, width, height, flipX: seededUnit(seed + n * 97 + 11) > 0.5 });
    const tuft = (n: number, x: number, y: number, size: number) => {
        const pool = seededUnit(seed + n * 31 + 5) < 0.24 ? FLOWER_TUFTS : PLAIN_TUFTS;
        const width = size * (0.86 + seededUnit(seed + n * 53) * 0.3);
        add(pool[Math.floor(seededUnit(seed + n * 41 + 3) * pool.length)], x, y, width, width * TUFT_RATIO, n);
    };

    if (state === 'recovered') {
        // Beside the trunk, never in front of it.
        const side = roll > 0.5 ? 1 : -1;
        if (hasTree) {
            if (!sparse && seededUnit(seed + 2) < 0.6) tuft(1, side * (25 + roll * 5), 2 + roll * 4, 19);
        } else {
            tuft(1, side * (14 + roll * 12), -8 - seededUnit(seed + 6) * 4, 22);
            if (!sparse) {
                if (seededUnit(seed + 4) < 0.16) add(RECOVERED_DECORATIONS[Math.floor(seededUnit(seed + 3) * 2)], side * 6, 1, DECO_SIZE, DECO_SIZE, 4);
                tuft(2, -side * (17 + seededUnit(seed + 7) * 10), 1 + seededUnit(seed + 8) * 5, 24);
                if (roll < 0.62) tuft(3, side * seededUnit(seed + 9) * 13, 13 + seededUnit(seed + 10) * 4, 23);
            }
        }
    } else if (!hasTree) {
        if (state === 'recovering') {
            // The first shoots coming through.
            if (!sparse && roll < 0.75) tuft(1, (roll - 0.4) * 60, (seededUnit(seed + 6) - 0.4) * 20, 15);
        } else {
            // Sparse on purpose: many tiles have nothing at all.
            const count = roll < 0.14 ? 2 : roll < 0.4 ? 1 : 0;
            for (let i = 0; i < count; i++) {
                const n = seed + i * 97;
                add(
                    DEAD_DECORATIONS[Math.floor(seededUnit(n + 3) * 2)],
                    (seededUnit(n + 5) - 0.5) * 0.5 * SCALED_WIDTH, (seededUnit(n + 7) - 0.5) * 0.36 * SCALED_HEIGHT, DECO_SIZE, DECO_SIZE, i,
                );
            }
        }
    }
    return list.sort((p, q) => p.y - q.y);
}

// ─── Ember Mote ──────────────────────────────────────────────────────────────
// Slow-drifting glowing ember sprite above dead tiles. Haunting atmospheric feel.
const EMBER_SIZE = 10;
const EmberMote = React.memo(function EmberMote({
    cx, cy, zIndex, seed,
}: { cx: number; cy: number; zIndex: number; seed: number }) {
    const opacity = useRef(new Animated.Value(0)).current;
    const tx = useRef(new Animated.Value(0)).current;
    const ty = useRef(new Animated.Value(0)).current;
    const dur = 6000 + (seed * 370) % 4000;
    const driftX = ((seed * 13 + 7) % 30) - 15;
    const driftY = -((seed * 11 + 3) % 20) - 10; // always floats upward
    const delay = (seed * 490) % 6000;

    useEffect(() => {
        const cycle = Animated.loop(Animated.sequence([
            Animated.parallel([
                Animated.sequence([
                    Animated.timing(opacity, { toValue: 0.6, duration: dur * 0.25, easing: Easing.out(Easing.quad), useNativeDriver: true }),
                    Animated.timing(opacity, { toValue: 0.5, duration: dur * 0.45, useNativeDriver: true }),
                    Animated.timing(opacity, { toValue: 0, duration: dur * 0.30, easing: Easing.in(Easing.quad), useNativeDriver: true }),
                ]),
                Animated.timing(tx, { toValue: driftX, duration: dur, easing: Easing.inOut(Easing.sin), useNativeDriver: true }),
                Animated.timing(ty, { toValue: driftY, duration: dur, easing: Easing.out(Easing.cubic), useNativeDriver: true }),
            ]),
            Animated.parallel([
                Animated.timing(tx, { toValue: 0, duration: 1, useNativeDriver: true }),
                Animated.timing(ty, { toValue: 0, duration: 1, useNativeDriver: true }),
            ]),
            Animated.delay(2000 + (seed * 310) % 3000),
        ]));
        const t = setTimeout(() => cycle.start(), delay);
        return () => { clearTimeout(t); cycle.stop(); };
    }, []);

    return (
        <Animated.View pointerEvents="none" style={{
            position: 'absolute',
            left: cx - EMBER_SIZE / 2,
            top: cy - EMBER_SIZE - 5,
            width: EMBER_SIZE, height: EMBER_SIZE,
            zIndex: zIndex + 2,
            opacity,
            transform: [{ translateX: tx }, { translateY: ty }],
        }}>
            <Image source={ASSETS.emberMote} style={{ width: EMBER_SIZE, height: EMBER_SIZE }} resizeMode="contain" />
        </Animated.View>
    );
});

// ─── Dew Sparkle ─────────────────────────────────────────────────────────────
// Gentle pulsing dew drop on recovered tiles. 1-2 per tile.
const DEW_SIZE = 8;
const DewSparkle = React.memo(function DewSparkle({
    cx, cy, zIndex, seed,
}: { cx: number; cy: number; zIndex: number; seed: number }) {
    const opacity = useRef(new Animated.Value(0)).current;
    const dur = 3000 + (seed * 230) % 2000;
    const delay = (seed * 370) % 4000;

    useEffect(() => {
        const cycle = Animated.loop(Animated.sequence([
            Animated.timing(opacity, { toValue: 0.7, duration: dur * 0.4, easing: Easing.inOut(Easing.sin), useNativeDriver: true }),
            Animated.timing(opacity, { toValue: 0.1, duration: dur * 0.6, easing: Easing.inOut(Easing.sin), useNativeDriver: true }),
        ]));
        const t = setTimeout(() => cycle.start(), delay);
        return () => { clearTimeout(t); cycle.stop(); };
    }, []);

    return (
        <Animated.View pointerEvents="none" style={{
            position: 'absolute',
            left: cx - DEW_SIZE / 2,
            top: cy - DEW_SIZE / 2,
            width: DEW_SIZE, height: DEW_SIZE,
            zIndex: zIndex + 2,
            opacity,
        }}>
            <Image source={ASSETS.dewSparkle} style={{ width: DEW_SIZE, height: DEW_SIZE }} resizeMode="contain" />
        </Animated.View>
    );
});

// Pre-computed wind shimmer phase type - shared across all tiles from one animation loop
type WindShimmerPhase = {
    opacity: Animated.AnimatedInterpolation<number>;
    translateX: Animated.AnimatedInterpolation<number>;
};

const AnimatedTile = React.memo(function AnimatedTile({
    row,
    col,
    state,
    screenX,
    screenY,
    zIndex,
    animDelay,
    windShimmer,
}: {
    row: number;
    col: number;
    state: TileState;
    screenX: number;
    screenY: number;
    zIndex: number;
    animDelay?: number; // ms delay for staggered ripple (undefined = no animation)
    windShimmer?: WindShimmerPhase;
}) {
    const prevStateRef = useRef<TileState>(state);
    const [prevState, setPrevState] = useState<TileState>(state);
    const scaleAnim = useRef(new Animated.Value(1)).current;
    const opacityAnim = useRef(new Animated.Value(1)).current;

    // The ripple drops the tile to 0.3 opacity / 0.7 scale and springs it back.
    // Both halves have to be owned, because the tile can go away in between:
    //
    //  - the stagger delay is up to ~1.2s on a big expansion, and culling
    //    unmounts and remounts tiles freely while it runs. An uncancelled
    //    timeout fired into a dead component, and a re-run scheduled a second
    //    one on top of the first, so a tile could be dimmed by a late timer with
    //    nothing left running to bring it back - it just stayed faded.
    //  - the same on unmount mid-spring: the tile is left part-way down.
    //
    // So: one timer at a time, cancelled on re-run and on unmount, and the
    // values snapped back to their resting state on the way out.
    const rippleTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
    useEffect(() => {
        if (prevStateRef.current !== state) {
            setPrevState(prevStateRef.current);
            prevStateRef.current = state;

            // Run ripple animation with stagger delay
            const delay = animDelay ?? 0;
            const runAnimation = () => {
                rippleTimerRef.current = null;
                // Start from small + transparent
                scaleAnim.setValue(0.7);
                opacityAnim.setValue(0.3);

                Animated.parallel([
                    Animated.spring(scaleAnim, {
                        toValue: 1,
                        tension: 120,
                        friction: 8,
                        useNativeDriver: true,
                    }),
                    Animated.timing(opacityAnim, {
                        toValue: 1,
                        duration: 250,
                        easing: Easing.out(Easing.quad),
                        useNativeDriver: true,
                    }),
                ]).start(() => setPrevState(state));
            };

            if (delay > 0) {
                if (rippleTimerRef.current) clearTimeout(rippleTimerRef.current);
                rippleTimerRef.current = setTimeout(runAnimation, delay);
            } else {
                runAnimation();
            }
        }
    }, [state]);

    // A tile must never be left mid-ripple. Whatever is in flight when this
    // instance goes away is cancelled and the values are returned to rest, so a
    // remount at the same key can't inherit a half-faded tile.
    useEffect(() => () => {
        if (rippleTimerRef.current) {
            clearTimeout(rippleTimerRef.current);
            rippleTimerRef.current = null;
        }
        scaleAnim.stopAnimation();
        opacityAnim.stopAnimation();
        scaleAnim.setValue(1);
        opacityAnim.setValue(1);
    }, [scaleAnim, opacityAnim]);

    return (
        <View
            pointerEvents="none"
            style={{
                position: 'absolute',
                left: screenX,
                top: screenY,
                width: SCALED_WIDTH,
                height: SCALED_HEIGHT,
                zIndex,
            }}
        >
            <Animated.View style={{
                width: SCALED_WIDTH,
                height: SCALED_HEIGHT,
                transform: [{ scale: scaleAnim }],
                opacity: opacityAnim,
            }}>
                {/* Previous tile underneath as fallback to prevent black flash */}
                {prevState !== state && (
                    <GroundTile ground={prevState} row={row} col={col} width={SCALED_WIDTH} height={SCALED_HEIGHT} />
                )}
                {/* Current tile on top */}
                <GroundTile ground={state} row={row} col={col} width={SCALED_WIDTH} height={SCALED_HEIGHT} />
                {/* Wind shimmer overlay - recovered tiles only, driven by shared animation */}
                {state === 'recovered' && windShimmer && (
                    <Animated.View pointerEvents="none" style={{
                        position: 'absolute',
                        width: SCALED_WIDTH,
                        height: SCALED_HEIGHT,
                        opacity: windShimmer.opacity,
                        transform: [{ translateX: windShimmer.translateX }],
                    }}>
                        <GroundTile ground="recovered" row={row} col={col} width={SCALED_WIDTH} height={SCALED_HEIGHT} tint="#ffffff" />
                    </Animated.View>
                )}
            </Animated.View>
        </View>
    );
});

// ─── Isometric diamond hit-test ─────────────────────────────────────────────
// Converts a screen-space tap (relative to grid container) into the correct
// grid tile (row, col) using diamond (rhombus) hit-testing.
// Taps arrive already turned back, so this never needs to know the angle.
// Returns null if tapped outside all tiles.
function screenToTile(
    tapX: number,
    tapY: number,
    gridSize: number,
    startRow: number,
    startCol: number,
): { row: number; col: number } | null {
    const maxLocal = gridSize - 1;
    const centerOffsetX = maxLocal * STEP_X;

    // Convert tap to isometric coordinates:
    // screenX = (col - row) * STEP_X + centerOffsetX
    // screenY = (col + row) * STEP_Y
    // Tile center is offset by (SCALED_WIDTH/2, SCALED_HEIGHT/2) from top-left
    const relX = tapX - SCALED_WIDTH / 2 - centerOffsetX;
    const relY = tapY - SCALED_HEIGHT / 2;

    // Solve for the tile, in whole and part tiles
    const a = relX / STEP_X; // col - row
    const b = relY / STEP_Y; // col + row
    const partCol = (a + b) / 2;
    const partRow = (b - a) / 2;
    const col = Math.round(partCol);
    const row = Math.round(partRow);

    // Counted in tiles, each one is a plain square, so the nearest is the one tapped,
    // right out to its corners.
    if (row < 0 || row > maxLocal || col < 0 || col > maxLocal) return null;
    return { row: row + startRow, col: col + startCol };
}

// Get planted tree growth stage based on XP earned since planting
// Returns both the stage and the stage index (for decay regression)
const getPlantedTreeStageWithIndex = (currentXP: number, plantedAtXP: number) => {
    const treeXP = currentXP - plantedAtXP;
    for (let i = TREE_STAGES.length - 1; i >= 0; i--) {
        if (treeXP >= TREE_STAGES[i].minXP) {
            return { stage: TREE_STAGES[i], index: i };
        }
    }
    return { stage: TREE_STAGES[0], index: 0 };
};

// Chopping animation component - 3 distinct axe swings synced to Wood_Chopping_Noise.m4a
// The sound has 3 chop hits at ~0.5s, ~1.3s, ~2.3s in a 3s file.
// Chops 1 & 2: moderate swing (axe getting in). Chop 3: big swing (tree felled).
const CHOP_DURATION_MS = 3000; // Matches the full sound length

const ChoppingAnimation = React.memo(function ChoppingAnimation({
    onComplete,
}: {
    onComplete: () => void;
}) {
    const swingAnim = useRef(new Animated.Value(0.5)).current; // 0.5 = centered
    const treeShake = useRef(new Animated.Value(0)).current;
    const progressAnim = useRef(new Animated.Value(0)).current;
    const dissolveOpacity = useRef(new Animated.Value(1)).current;
    const dissolveScale = useRef(new Animated.Value(1)).current;
    const rewardOpacity = useRef(new Animated.Value(0)).current;
    const rewardTranslateY = useRef(new Animated.Value(0)).current;

    useEffect(() => {
        const startChopAnimation = () => {

        // ── Helper: one chop = swing + shake in sync ──
        // Wind-up lifts the axe BACK (negative rotation), then the strike swings it
        // DOWN/FORWARD (positive rotation) into the tree. The tree shakes at the
        // exact frame the strike peaks, not after.
        const makeChop = (amplitude: number, windUpDur: number, shakeIntensity: number) => {
            const strikeDur = windUpDur * 0.45;   // strike is fast and snappy
            const reboundDur = windUpDur * 0.7;
            const liftBack = 0.5 - 0.5 * amplitude;  // negative rotation = raise axe
            const strikeDown = 0.5 + 0.5 * amplitude; // positive rotation = swing into tree
            const shakeD = 35;

            return Animated.parallel([
                // Axe swing: lift back → strike down → rebound to center
                Animated.sequence([
                    Animated.timing(swingAnim, { toValue: liftBack,   duration: windUpDur, easing: Easing.out(Easing.quad),  useNativeDriver: true }),
                    Animated.timing(swingAnim, { toValue: strikeDown, duration: strikeDur, easing: Easing.in(Easing.cubic),  useNativeDriver: true }),
                    Animated.timing(swingAnim, { toValue: 0.5,        duration: reboundDur, easing: Easing.out(Easing.quad), useNativeDriver: true }),
                ]),
                // Tree shake fires at impact (after windUp + strikeDur)
                Animated.sequence([
                    Animated.delay(windUpDur + strikeDur),
                    Animated.timing(treeShake, { toValue:  shakeIntensity,       duration: shakeD, useNativeDriver: true }),
                    Animated.timing(treeShake, { toValue: -shakeIntensity * 0.6, duration: shakeD, useNativeDriver: true }),
                    Animated.timing(treeShake, { toValue:  shakeIntensity * 0.3, duration: shakeD, useNativeDriver: true }),
                    Animated.timing(treeShake, { toValue:  0,                    duration: shakeD, useNativeDriver: true }),
                ]),
            ]);
        };

        // ── 3-chop sequence synced to sound hits at ~0.5s, ~1.3s, ~2.3s ──
        const chopSequence = Animated.sequence([
            // Chop 1: moderate (wind-up 350ms + strike ~158ms + rebound ~245ms ≈ 753ms)
            // Impact at ~508ms - matches first sound hit at ~500ms
            makeChop(0.6, 350, 2.5),
            // Gap to chop 2
            Animated.delay(50),
            // Chop 2: slightly harder
            makeChop(0.65, 360, 3),
            // Gap to final chop
            Animated.delay(80),
            // Chop 3: big finishing blow - tree felled
            makeChop(0.9, 420, 6),
            // Let the final shake settle
            Animated.delay(120),
        ]);

        chopSequence.start(({ finished }) => {
            if (!finished) return;
            // ── Dissolve phase: fade + shrink tree, float "+5" reward ──
            Animated.parallel([
                Animated.timing(dissolveOpacity, {
                    toValue: 0,
                    duration: 600,
                    easing: Easing.out(Easing.quad),
                    useNativeDriver: true,
                }),
                Animated.timing(dissolveScale, {
                    toValue: 0.3,
                    duration: 600,
                    easing: Easing.in(Easing.quad),
                    useNativeDriver: true,
                }),
                Animated.sequence([
                    Animated.timing(rewardOpacity, { toValue: 1, duration: 150, useNativeDriver: true }),
                    Animated.delay(450),
                    Animated.timing(rewardOpacity, { toValue: 0, duration: 400, useNativeDriver: true }),
                ]),
                Animated.timing(rewardTranslateY, {
                    toValue: -40,
                    duration: 1000,
                    easing: Easing.out(Easing.quad),
                    useNativeDriver: true,
                }),
            ]).start(({ finished: dissolveFinished }) => {
                if (dissolveFinished) {
                    setTimeout(() => onComplete(), 100);
                }
            });
        });

        // Progress bar fills over the chop duration
        Animated.timing(progressAnim, {
            toValue: 1,
            duration: CHOP_DURATION_MS,
            easing: Easing.linear,
            useNativeDriver: false,
        }).start();

        }; // end startChopAnimation

        playSound('chop');
        startChopAnimation();
        return () => stopSound('chop');
    }, []);

    const rotation = swingAnim.interpolate({
        inputRange: [0, 0.5, 1],
        outputRange: ['-25deg', '0deg', '25deg'],
    });

    return (
        <>
            {/* Tree + axe wrapped in dissolve container */}
            <Animated.View style={{
                opacity: dissolveOpacity,
                transform: [{ scale: dissolveScale }, { translateX: treeShake }],
                width: SCALED_DEAD_TREE_WIDTH,
                height: SCALED_DEAD_TREE_HEIGHT,
            }}>
                {/* Swinging axe */}
                <Animated.View style={{
                    position: 'absolute',
                    top: SCALED_DEAD_TREE_HEIGHT * 0.05,
                    left: (SCALED_DEAD_TREE_WIDTH / 2) - 24,
                    width: 48,
                    height: 48,
                    zIndex: 10,
                    transform: [{ rotate: rotation }],
                }}>
                    <Image
                        source={ASSETS.axeIcon}
                        style={{
                            width: 48,
                            height: 48,
                            shadowColor: '#000000',
                            shadowOffset: { width: 0, height: 2 },
                            shadowOpacity: 0.3,
                            shadowRadius: 3,
                        }}
                        resizeMode="contain"
                    />
                </Animated.View>

                {/* Dead tree image */}
                <Image
                    source={ASSETS.deadTree}
                    style={{ width: SCALED_DEAD_TREE_WIDTH, height: SCALED_DEAD_TREE_HEIGHT }}
                    resizeMode="contain"
                />
            </Animated.View>

            {/* Progress bar below tree */}
            <Animated.View style={{
                position: 'absolute',
                bottom: 0,
                left: SCALED_DEAD_TREE_WIDTH * 0.15,
                width: SCALED_DEAD_TREE_WIDTH * 0.7,
                height: 4,
                backgroundColor: 'rgba(0,0,0,0.3)',
                borderRadius: 2,
                overflow: 'hidden',
                opacity: dissolveOpacity,
            }}>
                <Animated.View style={{
                    width: progressAnim.interpolate({
                        inputRange: [0, 1],
                        outputRange: ['0%', '100%'],
                    }),
                    height: '100%',
                    backgroundColor: '#4ade80',
                }} />
            </Animated.View>

            {/* "+5 🪙" reward floats up */}
            <Animated.View style={{
                position: 'absolute',
                top: SCALED_DEAD_TREE_HEIGHT * 0.25,
                left: 0,
                right: 0,
                alignItems: 'center',
                opacity: rewardOpacity,
                transform: [{ translateY: rewardTranslateY }],
            }}>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 3 }}>
                    <Text style={{
                        color: '#fbbf24',
                        fontWeight: 'bold',
                        fontSize: 16,
                        textShadowColor: 'rgba(0,0,0,0.7)',
                        textShadowOffset: { width: 0, height: 1 },
                        textShadowRadius: 3,
                    }}>+5</Text>
                    <Image
                        source={require('../assets/Garden Assets/Icons/Icon_Coin.png')}
                        style={{ width: 16, height: 16 }}
                        resizeMode="contain"
                    />
                </View>
            </Animated.View>
        </>
    );
});

interface IsometricGridProps {
    xp: number;
    gridSize: number;
    /** Keeps whatever stands on the ground upright as the ground turns. */
    turn: Turn;
    /** The angle the garden is resting at. */
    viewAngle: number;
    /** The angle used for what stands in front of what. Follows a turn in steps. */
    orderAngle: number;
    /** The garden getting bigger: the clock it runs on, and whether the new ground is still coming up. */
    arrival: { clock: Animated.Value; rising: boolean } | null;
    getTileState: (row: number, col: number) => TileState;
    isDeadTreeRemoved: (row: number, col: number) => boolean;
    getPlantedTree: (row: number, col: number) => PlantedTree | null;
    choppingTrees: Set<string>;
    pendingTransitions?: TileTransition[];
    onTilePress?: (row: number, col: number, state: TileState) => void;
    onDeadTreePress?: (row: number, col: number) => void;
    /** A dead tree was tapped while another is already being felled. */
    onChopBusy?: () => void;
    onPlantPress?: (row: number, col: number) => void;
    onPlantedTreePress?: (row: number, col: number) => void;
    onMoveTree?: (fromRow: number, fromCol: number, toRow: number, toCol: number) => void | boolean | Promise<boolean>;
    editMode?: boolean;
    /** Tiles marked for removal in edit mode, as "row,col". */
    selectedTrees?: Set<string>;
    onToggleTreeSelection?: (row: number, col: number) => void;
    justPlantedTile?: { row: number; col: number; seq: number } | null;
    onChoppingComplete?: (row: number, col: number) => void;
    onStageChange?: (stage: string) => void;
    isZoomedOut?: boolean;
    /**
     * The garden is covered - another tab is up, or a modal is open. The tiles
     * stay mounted (see the freeze note in GardenScene) but nothing about them
     * is visible, so every ambient clock must stop.
     */
    paused?: boolean;
    /** See GardenSceneProps.dataReady - gates the per-tree level-up celebration. */
    dataReady?: boolean;
    /** Content-space slice currently on screen; anything outside is not rendered. */
    cull?: Cull;
    onCenterTreeLoaded?: () => void;
    // Refs to the outer scroll/zoom handlers so the tree-move gesture can block
    // them while a tree is being dragged.
    panRef?: React.Ref<any>;
    pinchRef?: React.Ref<any>;
    twistRef?: React.Ref<any>;
}

function IsometricGrid({
    xp = 0,
    gridSize = 5,
    turn,
    viewAngle,
    orderAngle,
    arrival,
    getTileState,
    isDeadTreeRemoved,
    getPlantedTree,
    choppingTrees,
    pendingTransitions,
    onTilePress,
    onDeadTreePress,
    onChopBusy,
    onPlantPress,
    onPlantedTreePress,
    onMoveTree,
    editMode = false,
    selectedTrees,
    onToggleTreeSelection,
    justPlantedTile,
    onChoppingComplete,
    onStageChange,
    isZoomedOut = false,
    paused = false,
    dataReady = true,
    cull,
    onCenterTreeLoaded,
    panRef,
    pinchRef,
    twistRef,
}: IsometricGridProps) {
    const [currentStage, setCurrentStage] = useState(getTreeStage(xp));
    const glowAnim  = useRef(new Animated.Value(0)).current;
    const scaleAnim  = useRef(new Animated.Value(1)).current;
    const centerSwayAnim = useRef(new Animated.Value(0)).current;

    // Only one view, so this is cheap - but an always-running loop keeps the
    // native animation driver ticking every frame for the life of the app, so
    // it stops with the rest of them while the garden is covered.
    useEffect(() => {
        if (paused) {
            centerSwayAnim.stopAnimation();
            return;
        }
        const loop = Animated.loop(Animated.sequence([
            Animated.timing(centerSwayAnim, { toValue:  1, duration: 1750, easing: Easing.inOut(Easing.sin), useNativeDriver: true }),
            Animated.timing(centerSwayAnim, { toValue:  0, duration: 1750, easing: Easing.inOut(Easing.sin), useNativeDriver: true }),
            Animated.timing(centerSwayAnim, { toValue: -1, duration: 1750, easing: Easing.inOut(Easing.sin), useNativeDriver: true }),
            Animated.timing(centerSwayAnim, { toValue:  0, duration: 1750, easing: Easing.inOut(Easing.sin), useNativeDriver: true }),
        ]));
        loop.start();
        return () => loop.stop();
    }, [paused, centerSwayAnim]);

    const [prevStageName, setPrevStageName] = useState(currentStage.name);

    // ─── Center-tree level-up FX ────────────────────────────────────────────────
    // triggerKey increments on each stage advance; <LevelUpFX> handles the animation.
    const [centerFxTrigger, setCenterFxTrigger] = useState(0);

    // Dead trees visible in current grid
    const visibleDeadTrees = useMemo(() => {
        const maxCenter = 10; // center of MAX_GRID_SIZE=21
        const half = Math.floor(gridSize / 2);
        return DEAD_TREE_PLACES.filter(({ row, col }) => {
            // Must be within current visible grid
            if (Math.abs(row - maxCenter) > half || Math.abs(col - maxCenter) > half) return false;
            // Only hide if the tree was explicitly removed by user
            if (isDeadTreeRemoved(row, col)) return false;
            return true;
        });
    }, [gridSize, isDeadTreeRemoved]);

    // Update tree stage when XP changes.
    // Same hydration guard as the planted trees: on launch xp is 0, so the centre
    // tree "advances" through every stage the moment storage answers. It is one
    // native-driven tree so it never lagged, but it did mean a bogus level-up
    // celebration - glow, bounce, FX burst and an onStageChange callback - on
    // every single cold start of a mature garden.
    const wasCenterReadyRef = useRef(false);
    useEffect(() => {
        const newStage = getTreeStage(xp);
        const wasReady = wasCenterReadyRef.current;
        wasCenterReadyRef.current = dataReady;
        if (newStage.name !== prevStageName) {
            setPrevStageName(newStage.name);
            setCurrentStage(newStage);
            if (!wasReady) return;   // data landing, not a level-up
            playSound('treeGrows', 1000);
            onStageChange?.(newStage.name);

            // ── Glow and scale bounce ──────────────────────────────────────────
            Animated.parallel([
                Animated.sequence([
                    Animated.timing(glowAnim, {
                        toValue: 1,
                        duration: 300,
                        useNativeDriver: true,
                    }),
                    Animated.timing(glowAnim, {
                        toValue: 0,
                        duration: 800,
                        useNativeDriver: true,
                    }),
                ]),
                Animated.sequence([
                    Animated.spring(scaleAnim, {
                        toValue: 1.25,
                        tension: 120,
                        friction: 4,
                        useNativeDriver: true,
                    }),
                    Animated.spring(scaleAnim, {
                        toValue: 1,
                        tension: 80,
                        friction: 8,
                        useNativeDriver: true,
                    }),
                ]),
            ]).start();

            // ── Level-up FX: delegated to LevelUpFX component ─────────────────
            setCenterFxTrigger(n => n + 1);
        } else {
            setCurrentStage(newStage);
        }
    }, [xp, dataReady]);

    // Calculate tree dimensions based on current stage
    const treeScale = currentStage.scale;
    const scaledTreeWidth = TREE_WIDTH * treeScale;
    const scaledTreeHeight = TREE_HEIGHT * treeScale * TREE_SQUASH;
    const treeAsset = ASSETS[currentStage.asset as keyof typeof ASSETS];
    const treePlace = standBox(currentStage.asset, scaledTreeWidth, scaledTreeHeight);

    // We render only the visible portion of the MAX_GRID_SIZE=21 coordinate space
    const maxCenter = 10; // Math.floor(21 / 2)
    const half = Math.floor(gridSize / 2);
    const startRow = maxCenter - half;
    const endRow = maxCenter + half;
    const startCol = maxCenter - half;
    const endCol = maxCenter + half;

    // Offset to center the isometric diamond
    const centerOffsetX = (gridSize - 1) * STEP_X;
    const maxLocal = gridSize - 1;

    // Where a tile is drawn on the ground, before the garden is turned.
    const tileScreenXY = useCallback((row: number, col: number) => {
        const r = row - startRow;
        const c = col - startCol;
        return { x: (c - r) * STEP_X + centerOffsetX, y: (c + r) * STEP_Y, zIndex: r + c };
    }, [startRow, startCol, centerOffsetX]);
    /** A tile's middle from the garden's middle, once the garden is turned. */
    const turnedCenter = useCallback((row: number, col: number, angle: number) => {
        const r = row - maxCenter;
        const c = col - maxCenter;
        return turnPoint({ x: (c - r) * STEP_X, y: (c + r) * STEP_Y }, angle, SQUASH);
    }, [maxCenter]);
    /** Nearer the front is drawn later, whichever way the garden faces. */
    const standingZ = useCallback(
        (row: number, col: number) => Z_STANDING + Math.round(turnedCenter(row, col, orderAngle).y),
        [turnedCenter, orderAngle],
    );

    // ─── The garden getting bigger ───────────────────────────────────────────
    // GardenArrival draws the new ground coming up. Here, that ring is left out
    // until it lands, and what grows in the garden springs up after the thump.
    const rising = !!arrival?.rising;
    const onNewRing = useCallback(
        (row: number, col: number) => Math.max(Math.abs(row - maxCenter), Math.abs(col - maxCenter)) === half,
        [half],
    );
    const isNewGround = useCallback((row: number, col: number) => rising && onNewRing(row, col), [rising, onNewRing]);
    const clock = arrival?.clock;
    // One set of movements for each distance from the middle, shared by everything there.
    const springs = useMemo(() => {
        const made = new Map<string, any>();
        return (row: number, col: number, small: boolean) => {
            if (!clock) return undefined;
            const isNew = onNewRing(row, col);
            const away = Math.round(Math.hypot(row - maxCenter, col - maxCenter));
            const key = `${away},${small},${isNew}`;
            if (!made.has(key)) {
                if (isNew) {
                    const size = growIn(clock, away);
                    made.set(key, [{ scale: size }]);
                } else {
                    const { lift, tall } = springUp(clock, away, small, farOut(gridSize));
                    made.set(key, [{ translateY: lift }, { scaleY: tall }]);
                }
            }
            return made.get(key);
        };
    }, [clock, onNewRing, gridSize]);

    // ─── Shared wind shimmer - 1 animation loop, 8 phase groups ────────────
    // Instead of 200+ per-tile Animated.loops, one native-driven value drives all tiles.
    // Each tile picks a pre-interpolated phase based on (row+col) for a wave-sweep effect.
    const windAnim = useRef(new Animated.Value(0)).current;
    const windPhases = useRef<WindShimmerPhase[]>(
        Array.from({ length: 8 }, (_, i) => {
            const phase = i / 8;
            const shifted = Animated.add(windAnim, phase);
            return {
                opacity: shifted.interpolate({
                    inputRange: [phase, phase + 0.5, phase + 1.0],
                    outputRange: [0, 0.06, 0],
                }),
                translateX: shifted.interpolate({
                    inputRange: [phase, phase + 0.5, phase + 1.0],
                    outputRange: [-4, 4, -4],
                }),
            };
        })
    ).current;

    useEffect(() => {
        // Stopped when zoomed out, and whenever the garden is covered. The
        // shimmer is a 0.06-opacity overlay on a tile drawn ~25px wide -
        // invisible - but with every tile mounted at that zoom, the shared clock
        // was writing opacity+translateX to hundreds of views per frame on the
        // UI thread, forever. The UI thread is also where scrolling and every
        // native-driver animation run, which is why a zoomed-out garden made the
        // WHOLE app stutter. Zoomed in, culling caps the attached views at a few
        // dozen and the clock is cheap.
        //
        // `paused` covers the other half of that: leaving the garden hides it at
        // alpha 0 but keeps it mounted, so zoomed in and off on another tab the
        // clock went right on driving every tile it had - which is the same
        // stutter, just somewhere the garden isn't even on screen to justify it.
        if (isZoomedOut || paused) {
            windAnim.stopAnimation();
            windAnim.setValue(0);
            return;
        }
        const loop = Animated.loop(
            Animated.timing(windAnim, { toValue: 1, duration: 10000, easing: Easing.linear, useNativeDriver: true })
        );
        loop.start();
        return () => loop.stop();
    }, [isZoomedOut, paused]);

    // ── Axe badge dimming while a tree is being felled ───────────────────────
    // One shared value for every axe badge, so the withdrawal eases in and out
    // instead of every other axe blinking off and back on the instant a chop
    // starts and ends. It only animates across the two ~220ms transitions, so
    // unlike a continuous loop it costs nothing while idle.
    const AXE_DIM = 0.55;   // clearly dimmed, still clearly THERE
    const axeDim = useRef(new Animated.Value(1)).current;
    const anyChopping = choppingTrees.size > 0;
    useEffect(() => {
        Animated.timing(axeDim, {
            toValue: anyChopping ? AXE_DIM : 1,
            duration: 220,
            easing: Easing.inOut(Easing.quad),
            useNativeDriver: true,
        }).start();
    }, [anyChopping, axeDim]);

    // ── Shared tree sway ─────────────────────────────────────────────────────
    // One clock for every planted tree, offset per tree (see AnimatedPlantedTree).
    // Stopped entirely when zoomed out: a 0.03rad lean on a tree drawn at ~25px
    // is not perceptible, and skipping it drops one transform update per tree
    // per frame in exactly the view where the garden is largest and the frame
    // budget tightest. Same reasoning as the tile effects and particles above.
    // Stopped while covered too - a mature garden is hundreds of transform
    // writes per frame, and none of them land anywhere the user can see.
    const treeSway = useRef(new Animated.Value(0)).current;
    useEffect(() => {
        if (isZoomedOut || paused) {
            treeSway.stopAnimation();
            treeSway.setValue(0);
            return;
        }
        const loop = Animated.loop(
            Animated.timing(treeSway, { toValue: 1, duration: 7000, easing: Easing.linear, useNativeDriver: true })
        );
        loop.start();
        return () => loop.stop();
    }, [isZoomedOut, paused, treeSway]);

    // Build animation delay map from pending transitions
    // Stagger: 120ms per ring distance from center, so inner tiles animate first
    const animDelayMap = useMemo(() => {
        const map = new Map<string, number>();
        if (!pendingTransitions || pendingTransitions.length === 0) return map;
        const minRing = Math.min(...pendingTransitions.map(t => t.ring));
        for (const t of pendingTransitions) {
            const ringOffset = t.ring - minRing;
            map.set(`${t.row},${t.col}`, ringOffset * 120);
        }
        return map;
    }, [pendingTransitions]);

    // Build dead-tree lookup set for O(1) checks instead of O(n) .some() per tile
    const deadTreeSet = useMemo(() => {
        const s = new Set<string>();
        for (const dt of visibleDeadTrees) s.add(`${dt.row},${dt.col}`);
        return s;
    }, [visibleDeadTrees]);

    // Tiles that currently have any tree asset on them (main, planted, or dead).
    const treeOccupiedTileSet = useMemo(() => {
        const set = new Set<string>();
        set.add(`${maxCenter},${maxCenter}`); // main center tree

        for (const dt of visibleDeadTrees) {
            set.add(`${dt.row},${dt.col}`);
        }

        for (let row = startRow; row <= endRow; row++) {
            for (let col = startCol; col <= endCol; col++) {
                if (row === maxCenter && col === maxCenter) continue;
                if (getPlantedTree(row, col)) {
                    set.add(`${row},${col}`);
                }
            }
        }

        return set;
    }, [startRow, endRow, startCol, endCol, maxCenter, visibleDeadTrees, getPlantedTree]);

    // ─── Tap highlight state ─────────────────────────────────────────────────
    const [tapHighlight, setTapHighlight] = useState<{ x: number; y: number; zIndex: number; tileState: TileState } | null>(null);
    const tapHighlightOpacity = useRef(new Animated.Value(0)).current;

    const showTapHighlight = useCallback((row: number, col: number) => {
        const { x, y } = tileScreenXY(row, col);
        setTapHighlight({ x, y, zIndex: Z_MARKS, tileState: getTileState(row, col) });
        tapHighlightOpacity.setValue(0.65);
        Animated.timing(tapHighlightOpacity, {
            toValue: 0,
            duration: 600,
            easing: Easing.out(Easing.cubic),
            useNativeDriver: true,
        }).start(() => setTapHighlight(null));
    }, [tileScreenXY, tapHighlightOpacity, getTileState]);

    // ─── Grid-level tap handler with isometric diamond hit-testing ────────────
    // `tone` picks the flash colour: 'error' for a rejected drop, 'neutral' for
    // putting a tree back where it came from - which is a cancellation, not a
    // mistake, and shouldn't be scolded.
    const [errorFlash, setErrorFlash] = useState<{ x: number; y: number; zIndex: number; tone: 'error' | 'neutral' } | null>(null);
    const errorFlashOpacity = useRef(new Animated.Value(0)).current;

    const flashError = useCallback((row: number, col: number, tone: 'error' | 'neutral' = 'error') => {
        const { x, y } = tileScreenXY(row, col);
        setErrorFlash({ x, y, zIndex: Z_MARKS + 2, tone });
        errorFlashOpacity.setValue(tone === 'neutral' ? 0.5 : 0.75);
        Animated.timing(errorFlashOpacity, {
            toValue: 0,
            duration: 520,
            easing: Easing.out(Easing.cubic),
            useNativeDriver: true,
        }).start(() => setErrorFlash(null));
    }, [tileScreenXY]);

    const handleGridTap = useCallback((x: number, y: number) => {
        // In edit mode a tap selects a tree for removal. Trees are lifted by
        // holding, so a tap is free to mean something else.
        //
        // Tapping empty ground deliberately does nothing rather than leaving
        // edit mode: now that the garden can be panned while editing, a tap
        // that lands on nothing is far more likely to be a stray finger than
        // an intent to exit. Leaving is the Done button's job.
        if (editMode) {
            const hit = screenToTile(x, y, gridSize, startRow, startCol);
            if (!hit) return;
            if (hit.row === maxCenter && hit.col === maxCenter) return; // main tree
            if (!getPlantedTree(hit.row, hit.col)) return;
            onToggleTreeSelection?.(hit.row, hit.col);
            return;
        }

        // ── Priority: dead-tree sprite bounding-box check ──────────────────────
        // Dead trees are much taller than their tile's diamond (trunk extends well
        // above the tile). screenToTile maps taps on the trunk to the wrong tile,
        // causing the white flash but no removal. We check the visual sprite bounds
        // first so ANY tap on the tree (trunk, branches, base) triggers the press.
        // Its own tile counts as well: the ground beside the trunk used to fall
        // through to planting, which put a second tree on top of the dead one.
        const under = screenToTile(x, y, gridSize, startRow, startCol);
        const byTile = under && visibleDeadTrees.find((dt) => dt.row === under.row && dt.col === under.col);
        for (const dt of byTile ? [byTile] : visibleDeadTrees) {
            const dtState = getTileState(dt.row, dt.col);
            if (dtState !== 'recovering' && dtState !== 'recovered') continue;
            if (choppingTrees.has(`${dt.row},${dt.col}`)) continue;

            // How far the tap is from the tree's foot, as it looks on screen.
            const foot = tileScreenXY(dt.row, dt.col);
            const off = turnPoint({ x: x - foot.x - SCALED_WIDTH / 2, y: y - foot.y - SCALED_HEIGHT / 2 }, viewAngle, SQUASH);

            if (dt === byTile || (Math.abs(off.x) <= SCALED_DEAD_TREE_WIDTH / 2 &&
                off.y >= DEAD_TREE_PLACE.top + SCALED_DEAD_TREE_HEIGHT * 0.1 && off.y <= SCALED_HEIGHT / 2)) {
                // Only one tree can be felled at a time. This used to be a silent
                // no-op in the parent, which is indistinguishable from having
                // missed the tree entirely - so say so, here, at the moment the
                // user is asking the question.
                if (choppingTrees.size > 0) {
                    flashError(dt.row, dt.col, 'neutral');
                    playSound('cannot');
                    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning).catch(() => {});
                    onChopBusy?.();
                    return;
                }
                if (dtState === 'recovered') showTapHighlight(dt.row, dt.col);
                onDeadTreePress?.(dt.row, dt.col);
                return;
            }
        }

        // ── Normal isometric diamond hit test ───────────────────────────────────
        const hit = screenToTile(x, y, gridSize, startRow, startCol);
        if (!hit) return;
        const { row, col } = hit;
        const state = getTileState(row, col);

        if (state === 'recovered') {
            showTapHighlight(row, col);
        }

        const isBeingChopped = choppingTrees.has(`${row},${col}`);
        if (isBeingChopped) return;

        if (state === 'recovering' && onTilePress) {
            onTilePress(row, col, state);
        } else if (state === 'recovered') {
            if (row === maxCenter && col === maxCenter) return;
            const planted = getPlantedTree(row, col);
            if (!planted && onPlantPress) {
                onPlantPress(row, col);
            } else if (planted && onPlantedTreePress) {
                const { index: stageIndex } = getPlantedTreeStageWithIndex(xp, planted.plantedAtXP);
                if (stageIndex >= 0) {
                    onPlantedTreePress(row, col);
                }
            }
        }
    }, [gridSize, startRow, startCol, tileScreenXY, viewAngle,
        getTileState, visibleDeadTrees, choppingTrees,
        onDeadTreePress, onTilePress, onPlantPress, onPlantedTreePress, getPlantedTree, xp, showTapHighlight,
        editMode, onToggleTreeSelection, maxCenter, flashError, onChopBusy]);

    // ─── Hold-to-move (drag a planted tree like an iOS home-screen icon) ──────
    // A long-press (~500ms) on a planted tree lifts it; it then follows the finger
    // and, on release, moves to the target tile (swapping if occupied) or springs
    // back with a red error flash if the target is invalid.
    const [draggingTree, setDraggingTree] = useState<{
        fromRow: number; fromCol: number; planted: PlantedTree;
        tileCenterX: number; tileCenterY: number;
    } | null>(null);
    const draggingRef = useRef<typeof draggingTree>(null);
    draggingRef.current = draggingTree;

    const dragTranslate = useRef(new Animated.ValueXY({ x: 0, y: 0 })).current;
    const dragWiggle = useRef(new Animated.Value(0)).current;
    const wiggleLoopRef = useRef<Animated.CompositeAnimation | null>(null);
    const dragFrom = useRef<Point>({ x: 0, y: 0 });
    const settledRef = useRef(true); // guards against onEnd + onFinalize double-firing

    const [hoverTile, setHoverTile] = useState<{ row: number; col: number; valid: boolean } | null>(null);
    const lastHoverKeyRef = useRef<string | null>(null);

    // Whether a tile can receive a dragged tree. Occupied tiles are valid (swap);
    // the center (main tree), non-recovered tiles, standing dead trees and the
    // tree's own origin tile are not.
    const isValidDropTarget = useCallback((row: number, col: number): boolean => {
        const d = draggingRef.current;
        if (!d) return false;
        if (row === d.fromRow && col === d.fromCol) return false;
        if (row === maxCenter && col === maxCenter) return false;
        if (getTileState(row, col) !== 'recovered') return false;
        if (deadTreeSet.has(`${row},${col}`)) return false;
        return true;
    }, [maxCenter, getTileState, deadTreeSet]);

    const startWiggle = useCallback(() => {
        dragWiggle.setValue(0);
        wiggleLoopRef.current = Animated.loop(Animated.sequence([
            Animated.timing(dragWiggle, { toValue:  1, duration: 110, easing: Easing.inOut(Easing.sin), useNativeDriver: false }),
            Animated.timing(dragWiggle, { toValue: -1, duration: 220, easing: Easing.inOut(Easing.sin), useNativeDriver: false }),
            Animated.timing(dragWiggle, { toValue:  0, duration: 110, easing: Easing.inOut(Easing.sin), useNativeDriver: false }),
        ]));
        wiggleLoopRef.current.start();
    }, []);

    const stopWiggle = useCallback(() => {
        wiggleLoopRef.current?.stop();
        wiggleLoopRef.current = null;
        dragWiggle.setValue(0);
    }, []);

    // Begin a drag: identify the tree under the finger, lift it, fire haptic.
    const beginDrag = useCallback((px: number, py: number) => {
        const hit = screenToTile(px, py, gridSize, startRow, startCol);
        if (!hit) return;
        if (hit.row === maxCenter && hit.col === maxCenter) return; // main tree can't move
        const planted = getPlantedTree(hit.row, hit.col);
        if (!planted) return;
        // Don't pick up a fully-withered (dead) planted tree - matches the tap gate.
        const { index: stageIdx } = getPlantedTreeStageWithIndex(xp, planted.plantedAtXP);
        if (stageIdx < 0) return;

        const { x, y } = tileScreenXY(hit.row, hit.col);
        dragFrom.current = { x: px, y: py };
        dragTranslate.setValue({ x: 0, y: 0 });
        lastHoverKeyRef.current = null;
        setHoverTile(null);
        setDraggingTree({
            fromRow: hit.row, fromCol: hit.col, planted,
            tileCenterX: x + SCALED_WIDTH / 2,
            tileCenterY: y + SCALED_HEIGHT / 2,
        });
        Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium).catch(() => {});
        playSound('lift');
        startWiggle();
    }, [gridSize, startRow, startCol, maxCenter, getPlantedTree, xp, tileScreenXY, startWiggle]);

    // Update the hover highlight as the finger crosses tiles.
    const updateDragHover = useCallback((px: number, py: number) => {
        if (!draggingRef.current) return;
        const hit = screenToTile(px, py, gridSize, startRow, startCol);
        const key = hit ? `${hit.row},${hit.col}` : null;
        if (key === lastHoverKeyRef.current) return;
        lastHoverKeyRef.current = key;
        if (!hit) { setHoverTile(null); return; }
        setHoverTile({ row: hit.row, col: hit.col, valid: isValidDropTarget(hit.row, hit.col) });
    }, [gridSize, startRow, startCol, isValidDropTarget]);

    // Snap the lifted tree back to its origin, then drop the ghost immediately
    // so the jiggling tile tree reappears. A short timing (not a spring) is used
    // because a spring's completion callback only fires after its long settle
    // tail - which left the tree frozen at origin for ~1s before jiggling again.
    const snapBack = useCallback(() => {
        Animated.timing(dragTranslate, {
            toValue: { x: 0, y: 0 },
            duration: 140,
            easing: Easing.out(Easing.quad),
            useNativeDriver: false,
        }).start(() => setDraggingTree(null));
    }, []);

    // Finish a drag: commit the move/swap or snap back with an error flash.
    // The ghost is kept on screen until the move is confirmed committed, so the
    // tree can never disappear - it either lands on the target or springs back.
    // That confirmation is now state-only and resolves in a microtask; the
    // garden is persisted in the background, because awaiting the disk write
    // here left the ghost hanging over the already-swapped tiles.
    const endDrag = useCallback(async (px: number, py: number) => {
        const d = draggingRef.current;
        stopWiggle();
        setHoverTile(null);
        lastHoverKeyRef.current = null;
        if (!d) return;

        const hit = Number.isNaN(px) ? null : screenToTile(px, py, gridSize, startRow, startCol);

        // Dropping a tree back on the tile it came from is a cancelled move, not
        // a failed one. It used to fall through to the invalid branch and get the
        // full rejection treatment - red flash, error haptic, error sound - for
        // picking a tree up and changing your mind.
        if (hit && hit.row === d.fromRow && hit.col === d.fromCol) {
            flashError(hit.row, hit.col, 'neutral');
            Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
            playSound('place');
            snapBack();
            return;
        }

        if (hit && isValidDropTarget(hit.row, hit.col)) {
            // Resolves as soon as the move is committed to state.
            const committed = await onMoveTree?.(d.fromRow, d.fromCol, hit.row, hit.col);
            if (committed) {
                Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
                playSound('place');
                setDraggingTree(null);
            } else {
                // Rejected unexpectedly - snap back rather than leave it stranded.
                flashError(hit.row, hit.col);
                Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error).catch(() => {});
                playSound('cannot');
                snapBack();
            }
        } else {
            if (hit) flashError(hit.row, hit.col);
            Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error).catch(() => {});
            playSound('cannot');
            snapBack();
        }
    }, [gridSize, startRow, startCol, isValidDropTarget, onMoveTree, flashError, stopWiggle, snapBack]);

    // Clean up any running wiggle loop on unmount.
    useEffect(() => () => { wiggleLoopRef.current?.stop(); }, []);

    // ── Gestures: quick tap (plant/remove/skip/chop) vs long-press drag (move) ──
    const tapGesture = useMemo(() => Gesture.Tap()
        .maxDuration(400)
        .onEnd((e, success) => { if (success) handleGridTap(e.x, e.y); })
        .runOnJS(true), [handleGridTap]);

    const moveGesture = useMemo(() => {
        // A ~500ms long-press (matching iOS icon-move) lifts a tree, in edit
        // mode as well as out of it. Edit mode used to lift instantly, which
        // meant every drag grabbed whatever tree was under the finger and the
        // garden could not be panned or zoomed at all while editing. Requiring
        // the hold leaves plain drags to the outer pan/pinch handlers and frees
        // a tap to mean "select".
        let g = Gesture.Pan()
            .activateAfterLongPress(500)
            .maxPointers(1)
            .onStart((e) => { settledRef.current = false; beginDrag(e.x, e.y); })
            .onUpdate((e) => {
                if (!draggingRef.current) return;
                // Not translationX/Y: those ignore the zoom and which way the garden faces.
                dragTranslate.setValue({ x: e.x - dragFrom.current.x, y: e.y - dragFrom.current.y });
                updateDragHover(e.x, e.y);
            })
            .onEnd((e) => {
                if (settledRef.current) return;
                settledRef.current = true;
                endDrag(e.x, e.y);
            })
            .onFinalize(() => {
                if (settledRef.current) return;
                settledRef.current = true;
                endDrag(NaN, NaN); // gesture cancelled → snap back
            })
            .runOnJS(true);
        // Block the outer scroll/zoom handlers while a tree is being dragged.
        const blockRefs = [panRef, pinchRef, twistRef].filter(Boolean) as any[];
        if (blockRefs.length) g = g.blocksExternalGesture(...blockRefs);
        return g;
    }, [beginDrag, updateDragHover, endDrag, panRef, pinchRef, twistRef, editMode]);

    const composedGesture = useMemo(() => Gesture.Exclusive(moveGesture, tapGesture), [moveGesture, tapGesture]);

    // ── "Just planted" spotlight ─────────────────────────────────────────────
    // When the parent reports a freshly planted tile (seq bumps each plant),
    // drop a temporary pulse at that tile so the new tree is easy to find.
    const [plantPulse, setPlantPulse] = useState<{ row: number; col: number; seq: number } | null>(null);
    useEffect(() => {
        if (!justPlantedTile) return;
        setPlantPulse(justPlantedTile);
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [justPlantedTile?.seq]);

    // Memoize the tile elements - only rebuilt when grid state actually changes
    /**
     * Is this tile, or something `up` pixels tall standing on it, near the screen?
     *
     * Deliberately tolerant: the window already carries a margin, and when it is
     * absent (no pan data yet) everything renders, so culling can only ever
     * remove things that are genuinely off-screen.
     */
    const isNearViewport = useCallback((row: number, col: number, up = 0) => {
        if (!cull) return true;
        const at = turnedCenter(row, col, viewAngle);
        if (cull.kind === 'turning') {
            return Math.hypot(at.x - cull.at.x, (at.y - cull.at.y) / SQUASH) <= cull.reach;
        }
        return at.x + SCALED_WIDTH / 2 >= cull.minX && at.x - SCALED_WIDTH / 2 <= cull.maxX
            && at.y + SCALED_HEIGHT / 2 >= cull.minY && at.y - up - SCALED_HEIGHT / 2 <= cull.maxY;
    }, [cull, turnedCenter, viewAngle]);

    /** Stands something on a tile. `lift` breaks ties on the same tile. */
    const standing = (row: number, col: number, lift: number, key: string, children: React.ReactNode, cover = false) => {
        const { x, y } = tileScreenXY(row, col);
        return (
            <Upright key={key} x={x + SCALED_WIDTH / 2} y={y + SCALED_HEIGHT / 2} z={cover ? Z_COVER : standingZ(row, col) + lift} turn={turn}>
                <Animated.View pointerEvents="none" style={{ position: 'absolute', width: 0, height: 0, transform: springs(row, col, cover) ?? [] }}>
                    {children}
                </Animated.View>
            </Upright>
        );
    };

    const tiles = useMemo(() => {
        const result: React.ReactElement[] = [];
        for (let row = startRow; row <= endRow; row++) {
            for (let col = startCol; col <= endCol; col++) {
                // Still rising: GardenArrival draws it until it lands.
                if (isNewGround(row, col) || !isNearViewport(row, col)) continue;
                const { x: screenX, y: screenY, zIndex } = tileScreenXY(row, col);
                const state = getTileState(row, col);

                result.push(
                    <AnimatedTile
                        key={`${row}-${col}`}
                        row={row}
                        col={col}
                        state={state}
                        screenX={screenX}
                        screenY={screenY}
                        zIndex={zIndex}
                        animDelay={animDelayMap.get(`${row},${col}`)}
                        windShimmer={isZoomedOut ? undefined : windPhases[(row + col * 2) % 8]}
                    />
                );
            }
        }
        return result;
    }, [startRow, endRow, startCol, endCol, tileScreenXY, isNewGround, getTileState, animDelayMap, isNearViewport, isZoomedOut]);

    // Clumps of grass, flowers and stones. Always behind the trees: they are too
    // short to hide one, and it saves sorting them again as the garden turns.
    const groundCover = useMemo(() => {
        const result: React.ReactElement[] = [];
        for (let row = startRow; row <= endRow; row++) {
            for (let col = startCol; col <= endCol; col++) {
                if (isNewGround(row, col) || !isNearViewport(row, col, 20)) continue;
                const hasTree = (row === maxCenter && col === maxCenter) || treeOccupiedTileSet.has(`${row},${col}`);
                const cover = getTileDecorations(row, col, getTileState(row, col), hasTree, gridSize > 13);
                if (cover.length === 0) continue;
                result.push(standing(row, col, 0, `cover-${row}-${col}`, cover.map((d, i) => (
                    <Image
                        key={i} source={d.asset} fadeDuration={0} resizeMode="contain"
                        style={{
                            position: 'absolute', left: d.x - d.width / 2, top: d.y - d.height * 0.9, width: d.width, height: d.height,
                            transform: d.flipX ? [{ scaleX: -1 }] : [],
                        }}
                    />
                )), true));
            }
        }
        return result;
    }, [startRow, endRow, startCol, endCol, tileScreenXY, turn, springs, isNewGround, getTileState, treeOccupiedTileSet, isNearViewport, gridSize]);

    // Memoize ambient tile effects - embers on dead, dew sparkles on recovered
    const tileEffects = useMemo(() => {
        if (isZoomedOut) return [];
        const effects: React.ReactElement[] = [];
        for (let row = startRow; row <= endRow; row++) {
            for (let col = startCol; col <= endCol; col++) {
                const state = getTileState(row, col);
                const seed = row * 17 + col * 31;
                const hasTree = treeOccupiedTileSet.has(`${row},${col}`);

                if (hasTree) continue;
                if (isNewGround(row, col) || !isNearViewport(row, col)) continue;

                if (state === 'dead') {
                    // Sparse embers on dead tiles.
                    if (seed % 100 < 16) {
                        effects.push(standing(row, col, 2, `ember-${row}-${col}`, (
                            <EmberMote cx={0} cy={0} zIndex={0} seed={seed} />
                        )));
                    }
                }
            }
        }
        return effects;
    }, [isZoomedOut, startRow, endRow, startCol, endCol, tileScreenXY, standingZ, turn, springs, isNewGround, getTileState, treeOccupiedTileSet, isNearViewport]);

    // Memoize dead tree elements
    const deadTreeElements = useMemo(() => {
        return visibleDeadTrees.map(({ row, col }) => {
            // Dead trees are much taller than a tile, so allow for their height.
            if (isNewGround(row, col) || !isNearViewport(row, col, SCALED_DEAD_TREE_HEIGHT)) return null;
            const { left: posX, top: posY } = DEAD_TREE_PLACE;
            const stand = (tree: React.ReactNode) => standing(row, col, 1, `dead-tree-${row}-${col}`, tree);

            const tileState = getTileState(row, col);
            const isTappable = (tileState === 'recovering' || tileState === 'recovered') && onDeadTreePress;
            const isBeingChopped = choppingTrees.has(`${row},${col}`);

            if (isTappable) {
                if (isBeingChopped) {
                    return stand((
                        <View
                            pointerEvents="none"
                            style={{
                                position: 'absolute',
                                left: posX,
                                top: posY,
                                width: SCALED_DEAD_TREE_WIDTH,
                                height: SCALED_DEAD_TREE_HEIGHT,
                            }}
                        >
                            <ChoppingAnimation
                                onComplete={() => onChoppingComplete?.(row, col)}
                            />
                        </View>
                    ));
                }

                return stand((
                    <View
                        pointerEvents="none"
                        style={{
                            position: 'absolute',
                            left: posX,
                            top: posY,
                            width: SCALED_DEAD_TREE_WIDTH,
                            height: SCALED_DEAD_TREE_HEIGHT,
                        }}
                    >
                        {/* The axe badge IS the "you can chop this" affordance,
                            so it withdraws while another tree is being felled -
                            the limit is visible before the tap, not only after
                            one is rejected. */}
                        <Animated.View style={{
                            position: 'absolute',
                            top: SCALED_DEAD_TREE_HEIGHT * 0.05,
                            left: (SCALED_DEAD_TREE_WIDTH / 2) - 24,
                            width: 48,
                            height: 48,
                            zIndex: 10,
                            opacity: axeDim,
                            shadowColor: '#ffffff',
                            shadowOffset: { width: 0, height: 0 },
                            // Constant: fading this alongside opacity made the
                            // badge read as vanishing rather than dimming.
                            shadowOpacity: 0.9,
                            shadowRadius: 3,
                        }}>
                            <Image
                                source={ASSETS.axeIcon}
                                style={{
                                    width: 48,
                                    height: 48,
                                    shadowColor: '#000000',
                                    shadowOffset: { width: 0, height: 2 },
                                    shadowOpacity: 0.3,
                                    shadowRadius: 3,
                                }}
                                resizeMode="contain"
                            />
                        </Animated.View>
                        <Image
                            source={ASSETS.deadTree}
                            style={{ width: SCALED_DEAD_TREE_WIDTH, height: SCALED_DEAD_TREE_HEIGHT }}
                            resizeMode="contain"
                        />
                    </View>
                ));
            }

            return stand((
                <View
                    pointerEvents="none"
                    style={{
                        position: 'absolute',
                        left: posX,
                        top: posY,
                        width: SCALED_DEAD_TREE_WIDTH,
                        height: SCALED_DEAD_TREE_HEIGHT,
                    }}
                >
                    <Image
                        source={ASSETS.deadTree}
                        style={{ width: SCALED_DEAD_TREE_WIDTH, height: SCALED_DEAD_TREE_HEIGHT }}
                        resizeMode="contain"
                    />
                </View>
            ));
        });
    }, [visibleDeadTrees, tileScreenXY, standingZ, turn, springs, isNewGround, axeDim, getTileState, choppingTrees, onDeadTreePress, onChoppingComplete, isNearViewport]);

    // Memoize planted tree elements - each renders as an AnimatedPlantedTree component
    // which owns its own stage-tracking state and level-up FX. The tile currently
    // being dragged is skipped here; its lifted "ghost" is rendered separately.
    const draggingKey = draggingTree ? `${draggingTree.fromRow},${draggingTree.fromCol}` : null;
    const plantedTreeElements = useMemo(() => {
        const elements: React.ReactElement[] = [];
        for (let row = startRow; row <= endRow; row++) {
            for (let col = startCol; col <= endCol; col++) {
                if (row === maxCenter && col === maxCenter) continue;
                if (draggingKey === `${row},${col}`) continue; // hidden while dragging
                const planted = getPlantedTree(row, col);
                if (!planted) continue;

                const tileState = getTileState(row, col);
                // Trees rise well above their tile, so allow for the sprite.
                if (!isNearViewport(row, col, TREE_HEIGHT * 0.16 * TREE_SQUASH)) continue;

                const { x, y } = tileScreenXY(row, col);
                elements.push(standing(row, col, 1, `planted-${row}-${col}`, (
                    <AnimatedPlantedTree
                        swaySeed={(x + SCALED_WIDTH / 2) * 7 + (y + SCALED_HEIGHT / 2) * 13}
                        planted={planted}
                        xp={xp}
                        tileState={tileState}
                        editMode={editMode}
                        swayDriver={isZoomedOut ? null : treeSway}
                        dataReady={dataReady}
                    />
                )));
            }
        }
        return elements;
    }, [startRow, endRow, startCol, endCol, tileScreenXY, standingZ, turn, springs, xp, getPlantedTree, getTileState, draggingKey, editMode, isNearViewport, isZoomedOut, treeSway, dataReady]);

    // Container sized to fit the isometric diamond
    const containerWidth = (gridSize - 1) * STEP_X * 2 + SCALED_WIDTH;
    const containerHeight = (gridSize - 1) * STEP_Y * 2 + SCALED_HEIGHT;

    // Touch-blocking is handled externally via pointerEvents on the wrapper.
    return (
        <GestureDetector gesture={composedGesture}>
            <Animated.View style={{ position: 'relative', width: containerWidth, height: containerHeight }}>
            {/* Earth under the tiles: their corners don't quite meet, and sky showed through. */}
            <View pointerEvents="none" style={{ position: 'absolute', left: rising ? SCALED_WIDTH : 0, top: rising ? SCALED_HEIGHT : 0 }}>
                <Underlay width={containerWidth - (rising ? 2 * SCALED_WIDTH : 0)} size={gridSize - (rising ? 2 : 0)} />
            </View>
            {tiles}
            {groundCover}

            {/* Trees chosen for removal: the tile beneath lights up, so the tree
                is never covered by its own highlight. */}
            {editMode && selectedTrees && Array.from(selectedTrees, (key) => {
                const [row, col] = key.split(',').map(Number);
                const { x, y } = tileScreenXY(row, col);
                return (
                    <Image
                        key={`selected-${key}`}
                        source={TILE_ASSETS.recovered}
                        style={{
                            position: 'absolute', left: x, top: y, width: SCALED_WIDTH, height: SCALED_HEIGHT,
                            tintColor: '#fbbf24', opacity: 0.6, zIndex: Z_SELECTED,
                        }}
                        resizeMode="contain"
                    />
                );
            })}

            {/* Ambient tile effects - embers & dew sparkles */}
            {tileEffects}

            {/* Tap highlight - subtle outline around diamond edge of tapped tile */}
            {tapHighlight && (
                <Animated.View
                    pointerEvents="none"
                    style={{
                        position: 'absolute',
                        left: tapHighlight.x,
                        top: tapHighlight.y,
                        width: SCALED_WIDTH,
                        height: SCALED_HEIGHT,
                        zIndex: tapHighlight.zIndex,
                        opacity: tapHighlightOpacity,
                    }}
                >
                    <Image
                        source={TILE_ASSETS[tapHighlight.tileState]}
                        style={{ width: SCALED_WIDTH, height: SCALED_HEIGHT, tintColor: '#ffffff' }}
                        resizeMode="contain"
                    />
                </Animated.View>
            )}
            
            {/* Dead trees on dead/recovering tiles (memoized) */}
            {deadTreeElements}
            
            {/* Planted trees on recovered tiles (memoized) */}
            {plantedTreeElements}

            {/* Temporary spotlight on a freshly planted tree */}
            {plantPulse && standing(plantPulse.row, plantPulse.col, -1, 'pulse', (
                <JustPlantedPulse
                    key={plantPulse.seq}
                    x={-SCALED_WIDTH / 2}
                    y={-SCALED_HEIGHT / 2}
                    zIndex={0}
                    onDone={() => setPlantPulse(p => (p && p.seq === plantPulse.seq ? null : p))}
                />
            ))}

            {/* Main tree on center tile - changes based on XP */}
            {standing(maxCenter, maxCenter, 1, 'main', (<>
            <Animated.View
                pointerEvents="none"
                style={{
                    position: 'absolute',
                    ...treePlace,
                    width: scaledTreeWidth,
                    height: scaledTreeHeight,
                    transform: [
                        { scale: scaleAnim },
                        { rotate: centerSwayAnim.interpolate({ inputRange: [-1, 1], outputRange: ['-0.03rad', '0.03rad'] }) },
                    ],
                }}
            >
                {/* Glow effect behind tree */}
                <Animated.View
                    style={{
                        position: 'absolute',
                        width: scaledTreeWidth * 1.5,
                        height: scaledTreeHeight * 0.8,
                        borderRadius: scaledTreeWidth,
                        backgroundColor: '#4ade80',
                        opacity: glowAnim.interpolate({
                            inputRange: [0, 1],
                            outputRange: [0, 0.4],
                        }),
                        top: scaledTreeHeight * 0.3,
                        left: -scaledTreeWidth * 0.25,
                    }}
                />
                <Image
                    source={treeAsset}
                    style={{
                        width: scaledTreeWidth,
                        height: scaledTreeHeight,
                    }}
                    resizeMode="contain"
                    onLoad={onCenterTreeLoaded}
                    // A failed decode must not strand the app on the splash -
                    // the splash is gated on this one image reporting back.
                    onError={onCenterTreeLoaded}
                />
            </Animated.View>

            {/* ── Level-up FX for center tree ──────────────────────────────── */}
            <LevelUpFX
                centerX={0}
                centerY={0}
                treeHeight={scaledTreeHeight}
                zIndex={0}
                triggerKey={centerFxTrigger}
            />
            </>))}

            {/* ── Hold-to-move overlays ─────────────────────────────────────── */}
            {/* Hover highlight on the tile under the finger while dragging */}
            {draggingTree && hoverTile && (() => {
                const { x, y } = tileScreenXY(hoverTile.row, hoverTile.col);
                return (
                    <View
                        pointerEvents="none"
                        style={{
                            position: 'absolute',
                            left: x,
                            top: y,
                            width: SCALED_WIDTH,
                            height: SCALED_HEIGHT,
                            zIndex: Z_MARKS + 1,
                            opacity: hoverTile.valid ? 0.6 : 0.25,
                        }}
                    >
                        <Image
                            source={TILE_ASSETS.recovered}
                            style={{ width: SCALED_WIDTH, height: SCALED_HEIGHT, tintColor: hoverTile.valid ? '#4ade80' : '#94a3b8' }}
                            resizeMode="contain"
                        />
                    </View>
                );
            })()}

            {/* Red error flash on an invalid drop target */}
            {errorFlash && (
                <Animated.View
                    pointerEvents="none"
                    style={{
                        position: 'absolute',
                        left: errorFlash.x,
                        top: errorFlash.y,
                        width: SCALED_WIDTH,
                        height: SCALED_HEIGHT,
                        zIndex: errorFlash.zIndex,
                        opacity: errorFlashOpacity,
                    }}
                >
                    <Image
                        source={TILE_ASSETS.recovered}
                        style={{
                            width: SCALED_WIDTH,
                            height: SCALED_HEIGHT,
                            // Same grey the hover indicator uses for a tile that
                            // isn't a move, so cancelling reads consistently.
                            tintColor: errorFlash.tone === 'neutral' ? '#94a3b8' : '#ef4444',
                        }}
                        resizeMode="contain"
                    />
                </Animated.View>
            )}

            {/* Lifted "ghost" of the tree being dragged - follows the finger */}
            {draggingTree && (() => {
                const sprite = getPlantedTreeSprite(draggingTree.planted, xp, 'recovered');
                return (
                    <Animated.View
                        pointerEvents="none"
                        style={{
                            position: 'absolute',
                            left: draggingTree.tileCenterX,
                            top: draggingTree.tileCenterY,
                            zIndex: Z_MARKS + 3,
                            transform: [{ translateX: dragTranslate.x }, { translateY: dragTranslate.y }],
                        }}
                    >
                        <Upright x={0} y={0} turn={turn}>
                            <Animated.View
                                style={{
                                    position: 'absolute',
                                    ...sprite.place,
                                    width: sprite.ptWidth,
                                    height: sprite.ptHeight,
                                    shadowColor: '#000000',
                                    shadowOffset: { width: 0, height: 6 },
                                    shadowOpacity: 0.35,
                                    shadowRadius: 8,
                                    transform: [
                                        { scale: 1.15 },
                                        { rotate: dragWiggle.interpolate({ inputRange: [-1, 1], outputRange: ['-3deg', '3deg'] }) },
                                    ],
                                }}
                            >
                                <Image
                                    source={sprite.ptAsset}
                                    style={{ width: sprite.ptWidth, height: sprite.ptHeight, ...sprite.tintStyle }}
                                    resizeMode="contain"
                                />
                            </Animated.View>
                        </Upright>
                    </Animated.View>
                );
            })()}
            </Animated.View>
        </GestureDetector>
    );
}

const MemoIsometricGrid = React.memo(IsometricGrid);

interface GardenSceneProps {
    xp?: number;
    gridSize?: number;
    getTileState: (row: number, col: number) => TileState;
    isDeadTreeRemoved: (row: number, col: number) => boolean;
    getPlantedTree: (row: number, col: number) => PlantedTree | null;
    choppingTrees: Set<string>;
    pendingTransitions?: TileTransition[];
    onTilePress?: (row: number, col: number, state: TileState) => void;
    onDeadTreePress?: (row: number, col: number) => void;
    /** A dead tree was tapped while another is already being felled. */
    onChopBusy?: () => void;
    onPlantPress?: (row: number, col: number) => void;
    onPlantedTreePress?: (row: number, col: number) => void;
    onMoveTree?: (fromRow: number, fromCol: number, toRow: number, toCol: number) => void | boolean | Promise<boolean>;
    editMode?: boolean;
    /** Tiles marked for removal in edit mode, as "row,col". */
    selectedTrees?: Set<string>;
    onToggleTreeSelection?: (row: number, col: number) => void;
    justPlantedTile?: { row: number; col: number; seq: number } | null;
    /** Goes up each time the garden gets bigger. */
    grew?: number;
    onChoppingComplete?: (row: number, col: number) => void;
    frozen?: boolean;
    /**
     * Skip the freeze debounce and hide on the spot. Set when the freeze comes
     * from leaving the garden tab, which is deliberate and lasting - the 80ms
     * debounce only exists to ride out transient modal flicker, and waiting it
     * out let the garden show through the incoming page.
     */
    hideImmediately?: boolean;
    /** Drives the cloud ambience, which fades out at night (see CloudDrift). */
    isDay?: boolean;
    /**
     * XP and garden data have finished loading from storage. Until this flips,
     * `xp` is still its initial 0 and every tree resolves to its earliest stage,
     * so the jump to the real value is a data artefact and not a level-up.
     * See the celebration guard in AnimatedPlantedTree.
     */
    dataReady?: boolean;
    onRenderReady?: () => void;
    /** Dev-only: fires on a plain double-tap anywhere on the scene. Used as
     * a reliable fallback for Screenshot Mode's chrome toggle - see the
     * call site in App.tsx for why. */
    onDoubleTap?: () => void;
}

export const GardenScene = React.memo(function GardenScene({
    xp = 0,
    gridSize = 5,
    getTileState,
    isDeadTreeRemoved,
    getPlantedTree,
    choppingTrees,
    pendingTransitions,
    onTilePress,
    onDeadTreePress,
    onChopBusy,
    onPlantPress,
    onPlantedTreePress,
    onMoveTree,
    editMode = false,
    selectedTrees,
    onToggleTreeSelection,
    justPlantedTile,
    grew = 0,
    onChoppingComplete,
    frozen = false,
    hideImmediately = false,
    isDay = true,
    dataReady = true,
    onRenderReady,
    onDoubleTap,
}: GardenSceneProps) {
    // ── Fire onRenderReady when the center tree image actually decodes ──────
    // onLoad fires on the native thread once the bitmap is decoded and ready
    // to paint - a true signal that the garden's most prominent element is visible.
    const renderReadyFired = useRef(false);
    const handleCenterTreeLoaded = useCallback(() => {
        if (renderReadyFired.current || !onRenderReady) return;
        renderReadyFired.current = true;
        onRenderReady();
    }, [onRenderReady]);

    // ── Native-driver opacity for freeze - no React re-render ──────────────
    // We use an Animated.Value instead of useState so that hiding/showing the
    // garden when a modal opens doesn't trigger React reconciliation (which
    // would force IsometricGrid to re-render all N×N tiles).
    // Delayed 80ms on freeze to filter transient flickers from notifications.
    const gardenOpacity = useRef(new Animated.Value(frozen ? 0 : 1)).current;
    const frozenTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
    // This value is NOT what hides the garden on a tab switch. A native-driven
    // value reaches the screen in its own message, which can land a frame or more
    // after React's commit, and the tab pages are translucent, so the garden
    // showed through them until it did. `hideImmediately` is a plain style on the
    // wrapper in the render below, so it arrives with the page itself.
    useLayoutEffect(() => {
        if (frozen) {
            // Touch is detached on the same tick (see pointerEvents below), but
            // a gesture may already have been mid-flight when the modal opened.
            // Commit and zero it here so the offset can't be left half-applied,
            // which would otherwise fight the next drag or pin the garden
            // against a clamp bound.
            if (momentumRef.current) { momentumRef.current.stop(); momentumRef.current = null; }
            clearMomentumClamps();
            settleTurnNow();
            baseX.stopAnimation(v => { lastBaseX.current = v; baseX.setValue(v); });
            baseY.stopAnimation(v => { lastBaseY.current = v; baseY.setValue(v); });
            dragX.setValue(0);
            dragY.setValue(0);
            if (hideImmediately) {
                // Tab switch: the wrapper below hides the garden, so this only
                // makes sure it is ready to be shown again on the way back.
                gardenOpacity.setValue(1);
            } else {
                frozenTimerRef.current = setTimeout(() => {
                    Animated.timing(gardenOpacity, { toValue: 0, duration: 0, useNativeDriver: true }).start();
                }, 80);
            }
        } else {
            if (frozenTimerRef.current) {
                clearTimeout(frozenTimerRef.current);
                frozenTimerRef.current = null;
            }
            Animated.timing(gardenOpacity, { toValue: 1, duration: 0, useNativeDriver: true }).start();
        }
        return () => {
            if (frozenTimerRef.current) clearTimeout(frozenTimerRef.current);
        };
    }, [frozen, hideImmediately]);
    // ── Which way the garden faces ────────────────────────────────────────
    // Both change only when a turn ends, except orderAngle, which follows along
    // in steps so nearer trees keep standing in front of farther ones.
    const [viewAngle, setViewAngle] = useState(0);
    const [orderAngle, setOrderAngle] = useState(0);
    /** While turning: the middle of the screen, in the garden's measurements. */
    const [turningAt, setTurningAt] = useState<Point | null>(null);

    // ── Particle count based on grown/flourishing trees ───────────────────
    // Compute screen positions of mature trees for tree-anchored pollen motes.
    // Also count mature trees for falling leaves (ambient, not tree-anchored).
    const { treePositions, leafCount } = useMemo(() => {
        const positions: { x: number; y: number; isFlourishing: boolean }[] = [];
        let grownCount = 0;
        const half = Math.floor(gridSize / 2);
        const maxCenter = 10;
        const startRow = maxCenter - half;
        const startCol = maxCenter - half;
        const middle = { x: (gridSize * SCALED_WIDTH) / 2, y: (gridSize * SCALED_HEIGHT) / 2 };
        /** A tile so many rows and columns from the middle, with the garden turned. */
        const placeOf = (r: number, c: number) => {
            const p = turnPoint({ x: (c - r) * STEP_X, y: (c + r) * STEP_Y }, viewAngle, SQUASH);
            return { x: middle.x + p.x, y: middle.y + p.y };
        };

        for (let row = 0; row < gridSize; row++) {
            for (let col = 0; col < gridSize; col++) {
                const planted = getPlantedTree(startRow + row, startCol + col);
                if (!planted) continue;
                const treeXP = xp - planted.plantedAtXP;
                const stage = getTreeStage(treeXP);
                if (stage.name === 'grown' || stage.name === 'flourishing') {
                    grownCount++;
                    // Compute screen position in the grid's coordinate space
                    positions.push({ ...placeOf(row - half, col - half), isFlourishing: stage.name === 'flourishing' });
                }
            }
        }

        // Also check center tree (main tree)
        const centerStage = getTreeStage(xp);
        if (centerStage.name === 'grown' || centerStage.name === 'flourishing') {
            grownCount++;
            positions.push({ ...placeOf(0, 0), isFlourishing: centerStage.name === 'flourishing' });
        }

        return {
            treePositions: positions,
            leafCount: Math.min(LEAF_COUNT, Math.round(grownCount * 0.75)),
        };
    }, [gridSize, xp, getPlantedTree, viewAngle]);

    // ── Gesture translation: fully on UI thread via Reanimated ──────────────
    // ── Gesture translation: offset (committed) + drag (live) ─────────────
    // Both driven on the native thread - zero JS involvement during drag or fling.
    const baseX  = useRef(new Animated.Value(0)).current;
    const baseY  = useRef(new Animated.Value(0)).current;
    const dragX  = useRef(new Animated.Value(0)).current;
    const dragY  = useRef(new Animated.Value(0)).current;
    // Animated.add produces a native-driver-compatible derived value
    const panX   = useRef(Animated.add(baseX, dragX)).current;
    const panY   = useRef(Animated.add(baseY, dragY)).current;
    const baseScaleAnim  = useRef(new Animated.Value(1)).current;
    const pinchScaleAnim = useRef(new Animated.Value(1)).current;
    const displayScale   = useRef(Animated.multiply(baseScaleAnim, pinchScaleAnim)).current;

    // The turn so far, and the fingers' twist on top of it.
    const spinBase  = useRef(new Animated.Value(0)).current;
    const spinTwist = useRef(new Animated.Value(0)).current;
    // The middle of the screen, which the garden turns about.
    const pivotX = useRef(new Animated.Value(0)).current;
    const pivotY = useRef(new Animated.Value(0)).current;
    // Eases the garden back when a turn would leave it past the edge.
    const nudgeX = useRef(new Animated.Value(0)).current;
    const nudgeY = useRef(new Animated.Value(0)).current;
    const { groundTransform, uprightTransform, sidesTransform, facing } = useMemo(() => {
        const live = spinTwist.interpolate({
            inputRange: [-ANGLES, -DEAD_ZONE, DEAD_ZONE, ANGLES],
            outputRange: [turnFor(-ANGLES), 0, 0, turnFor(ANGLES)],
        });
        return {
            groundTransform: [
                { translateX: pivotX }, { translateY: pivotY },
                ...groundTurn(asAngle(live, 1)),
                { translateX: Animated.multiply(pivotX, -1) }, { translateY: Animated.multiply(pivotY, -1) },
                ...groundTurn(asAngle(spinBase, 1)),
            ] as any,
            uprightTransform: groundTurn(asAngle(Animated.add(spinBase, live) as any, -1)) as Turn,
            // The sides turn themselves, so they are only carried along: the same
            // move as the ground's middle, with the turn taken out again.
            sidesTransform: [
                { translateX: pivotX }, { translateY: pivotY },
                ...groundTurn(asAngle(live, 1)),
                { translateX: Animated.multiply(pivotX, -1) }, { translateY: Animated.multiply(pivotY, -1) },
                ...groundTurn(asAngle(live, -1)),
            ] as any,
            facing: Animated.add(spinBase, live) as any,
        };
    }, [spinBase, spinTwist, pivotX, pivotY]);

    const lastBaseX   = useRef(0);
    const lastBaseY   = useRef(0);
    const baseScale   = useRef(1);
    const momentumRef = useRef<Animated.CompositeAnimation | null>(null);

    const [isZoomedOut, setIsZoomedOut] = useState(false);
    // Committed zoom level - drives the pan clamp bounds and re-renders the
    // clamped transform when zoom settles.
    const [viewScale, setViewScale] = useState(1);

    // ── Viewport culling ─────────────────────────────────────────────────────
    // Tile count grows with the square of the grid, so a maxed-out garden asks
    // for ~440 tiles plus their trees, embers and dead sprites - a few thousand
    // native views and a hundred-odd animation loops, all of it mounted whether
    // or not it is anywhere near the screen. Past a certain size that is enough
    // to stop the device keeping up with the gesture, and the garden stops
    // responding to drags entirely.
    //
    // The four grid loops below therefore skip anything outside the viewport.
    // The loops themselves still run - a few hundred iterations of arithmetic is
    // nothing - but they no longer create elements for tiles nobody can see.
    //
    // Panning is native-driven, so the offset is not in JS. These listeners pull
    // it back, but only commit a re-render once the garden has moved half a tile,
    // which keeps culling off the per-frame path.
    const [panSnapshot, setPanSnapshot] = useState({ x: 0, y: 0 });
    const lastCulledPan = useRef({ x: 0, y: 0 });
    /** Where the garden is right now, flings and drags included. */
    const panNow = useRef({ x: 0, y: 0 });
    const panning = useRef(false);
    const pinchNow = useRef(1);
    // Whether the window we last rendered already contained the whole garden.
    const committedCoversAll = useRef(false);
    useEffect(() => {
        const threshold = SCALED_WIDTH / 2;
        const cw = gridSize * SCALED_WIDTH;
        const ch = gridSize * SCALED_HEIGHT;
        const s = Math.max(viewScale, 0.01);
        const margin = SCALED_WIDTH * 2;

        // Does the cull window at this offset already contain the entire garden?
        // Mirrors `cull` exactly - if it drifts from that, culling and
        // this check disagree and tiles pop.
        const coversAll = (x: number, y: number) =>
            cw / 2 + (-SCREEN_W / 2 - x) / s - margin <= 0 &&
            cw / 2 + (SCREEN_W / 2 - x) / s + margin >= cw &&
            ch / 2 + (-SCREEN_H / 2 - y) / s - margin <= 0 &&
            ch / 2 + (SCREEN_H / 2 - y) / s + margin >= ch;

        // Resync on zoom - the effect re-subscribes when viewScale changes.
        committedCoversAll.current = coversAll(lastCulledPan.current.x, lastCulledPan.current.y);

        const onChange = (axis: 'x' | 'y') => ({ value }: { value: number }) => {
            panNow.current[axis] = value;
            const last = lastCulledPan.current;
            const next = axis === 'x' ? { x: value, y: last.y } : { x: last.x, y: value };
            if (Math.abs(next.x - last.x) < threshold && Math.abs(next.y - last.y) < threshold) return;
            lastCulledPan.current = next;

            // Zoomed out far enough that nothing is being culled: the element
            // set is identical wherever the garden is dragged to, so a re-render
            // costs a full rebuild of every grid loop and produces the same
            // output. That was the dropped-frame case - a big garden entirely on
            // screen, rebuilt every half tile of travel for no visible change.
            const nextCovers = coversAll(next.x, next.y);
            if (nextCovers && committedCoversAll.current) return;

            committedCoversAll.current = nextCovers;
            setPanSnapshot(next);
        };
        const idX = panX.addListener(onChange('x'));
        const idY = panY.addListener(onChange('y'));
        return () => { panX.removeListener(idX); panY.removeListener(idY); };
    }, [panX, panY, gridSize, viewScale]);

    const pinchRef = useRef(null);
    const twistRef = useRef(null);
    const panRef   = useRef(null);

    // Dev-only double-tap-anywhere fallback (see onDoubleTap doc comment).
    // A new-API Gesture wrapping the old-API PanGestureHandler/PinchGestureHandler
    // below - this is the supported way the two coexist. numberOfTaps(2)
    // only fires on two quick, close-together taps, which normal single-tap
    // planting and pan/pinch gestures don't produce, so it shouldn't compete
    // with them in practice.
    const doubleTapGesture = useMemo(() => {
        const g = Gesture.Tap().numberOfTaps(2).maxDuration(300);
        if (onDoubleTap) g.onEnd((_e, success) => { if (success) onDoubleTap(); });
        return g;
    }, [onDoubleTap]);

    // Native-driven: translationX/Y map straight to dragX/Y with no JS hop
    const onPanGestureEvent = Animated.event(
        [{ nativeEvent: { translationX: dragX, translationY: dragY } }],
        { useNativeDriver: true },
    );

    const onPinchGestureEvent = Animated.event(
        [{ nativeEvent: { scale: pinchScaleAnim } }],
        { useNativeDriver: true, listener: (e: any) => { pinchNow.current = e.nativeEvent.scale; } },
    );

    // ── Content-aware pan / zoom bounds ──────────────────────────────────────
    // The garden diamond's bounding box at scale 1. It's centred in the viewport
    // at pan (0,0), so bounds are symmetric around centre.
    /**
     * The slice of the garden currently on screen, measured from its middle.
     *
     * The wrapper is centre-aligned, then translated by the pan and scaled about
     * its centre, so a point `d` from the content centre lands at
     * `viewportCentre + pan + d * scale`. Solving for the visible range of `d`
     * and that gives the bounds below.
     *
     * The margin keeps a ring of off-screen tiles mounted so a fling doesn't
     * outrun the half-tile cull threshold and expose a blank edge.
     */
    const cull = useMemo<Cull>(() => {
        const zoom = Math.max(viewScale, 0.01);
        // Two tiles of slack against a cull threshold of half a tile - enough
        // that a fling can never outrun the window, without mounting a whole
        // extra screen's worth of tiles nobody sees.
        const margin = SCALED_WIDTH * 2;
        if (turningAt) {
            return { kind: 'turning', at: turningAt, reach: Math.hypot(SCREEN_W / 2, SCREEN_H / 2 / SQUASH) / zoom + margin };
        }
        return {
            kind: 'window',
            minX: (-SCREEN_W / 2 - panSnapshot.x) / zoom - margin,
            maxX: (SCREEN_W / 2 - panSnapshot.x) / zoom + margin,
            minY: (-SCREEN_H / 2 - panSnapshot.y) / zoom - margin,
            maxY: (SCREEN_H / 2 - panSnapshot.y) / zoom + margin,
        };
    }, [viewScale, panSnapshot, turningAt]);

    const contentW = gridSize * SCALED_WIDTH;
    const contentH = gridSize * SCALED_HEIGHT;

    // Minimum zoom is tied to garden size: you can pull back until the whole
    // garden fits (with a little margin) and no further - a small garden can't
    // shrink to a speck, a large one can zoom out enough to see all of it.
    const fitScale = Math.min(SCREEN_W / contentW, SCREEN_H / contentH);
    const MIN_SCALE = Math.max(0.14, Math.min(0.9, fitScale * 0.9));
    const MAX_SCALE = 4;

    // The pannable "environment" - a bounded region, larger than the garden and
    // scaling with it, that the user can roam freely within (up/down as well as
    // side to side). Bounds are the greater of (a) enough to bring each garden
    // edge to the viewport edge, and (b) a roam margin that scales with garden
    // size - then capped so at least KEEP_MIN px of garden always stays on
    // screen, so it can never be lost. The rendered transform is hard-clamped to
    // this, so the limit holds even mid-drag/fling.
    const REST_PAD = 18;
    const KEEP_MIN = 100; // px of garden that must always remain visible
    const restBounds = (scale: number) => {
        const roam = 120 + Math.max(contentW, contentH) * scale * 0.18;
        const axis = (content: number, screen: number) => {
            const scaled = content * scale;
            const edge = Math.max(0, (scaled - screen) / 2);      // reach the garden edge
            const cap = scaled / 2 + screen / 2 - KEEP_MIN;       // don't lose the garden
            return Math.max(REST_PAD, Math.min(cap, edge + roam));
        };
        return { x: axis(contentW, SCREEN_W), y: axis(contentH, SCREEN_H) };
    };
    const clampToRest = (x: number, y: number, scale: number) => {
        const b = restBounds(scale);
        return { x: Math.max(-b.x, Math.min(b.x, x)), y: Math.max(-b.y, Math.min(b.y, y)) };
    };

    const onPinchStateChange = (event: any) => {
        if (event.nativeEvent.state === State.END || event.nativeEvent.state === State.CANCELLED) {
            const raw = baseScale.current * event.nativeEvent.scale;
            const clamped = Math.max(MIN_SCALE, Math.min(MAX_SCALE, raw));
            baseScale.current = clamped;
            baseScaleAnim.setValue(clamped);
            pinchScaleAnim.setValue(1);
            pinchNow.current = 1;
            setViewScale(clamped); // re-render the clamp with the new bounds
            const nowZoomedOut = clamped <= MIN_SCALE * 1.05;
            setIsZoomedOut(prev => prev === nowZoomedOut ? prev : nowZoomedOut);
            // Zooming changes the bounds - pull the offset back into range.
            const c = clampToRest(lastBaseX.current, lastBaseY.current, clamped);
            baseX.setValue(c.x);
            baseY.setValue(c.y);
            lastBaseX.current = c.x;
            lastBaseY.current = c.y;
        }
    };

    // Listeners that keep a momentum fling inside bounds: when a decaying axis
    // crosses its bound we stop it and softly spring it to the edge (a soft wall).
    const momentumClampIds = useRef<{ x?: string; y?: string }>({});
    const clearMomentumClamps = () => {
        if (momentumClampIds.current.x) baseX.removeListener(momentumClampIds.current.x);
        if (momentumClampIds.current.y) baseY.removeListener(momentumClampIds.current.y);
        momentumClampIds.current = {};
    };

    // ── Turning with two fingers ─────────────────────────────────────────────
    const angleNow = useRef(0);      // the resting angle
    const orderNow = useRef(0);      // the angle the drawing order was made for
    const pivot = useRef<Point>({ x: 0, y: 0 });
    const turning = useRef(false);   // past the dead zone, so something is moving
    const settling = useRef<number | null>(null); // the turn it is easing to

    const onTwistGestureEvent = Animated.event(
        [{ nativeEvent: { rotation: spinTwist } }],
        {
            useNativeDriver: true,
            listener: (e: any) => {
                const turn = turnFor(e.nativeEvent.rotation);
                if (turn === 0 && !turning.current) return;
                if (!turning.current) {
                    turning.current = true;
                    setTurningAt(pivot.current);
                }
                // Re-sorting redraws the trees, so do it in steps, not every frame.
                const angle = angleNow.current + turn;
                if (Math.abs(angle - orderNow.current) > (isZoomedOut ? 0.36 : 0.24)) {
                    orderNow.current = angle;
                    setOrderAngle(angle);
                }
            },
        },
    );

    /** Makes a finished turn the garden's resting position. Nothing moves on screen. */
    const keepTurn = (turn: number) => {
        settling.current = null;
        turning.current = false;
        const zoom = baseScale.current * pinchNow.current;
        const move = panAfterTurn(pivot.current, turn, zoom, SQUASH);
        const from = panning.current ? { x: lastBaseX.current, y: lastBaseY.current } : panNow.current;
        const to = { x: from.x + move.x, y: from.y + move.y };
        const inside = clampToRest(to.x, to.y, zoom);
        if (momentumRef.current) { momentumRef.current.stop(); momentumRef.current = null; }
        clearMomentumClamps();
        const angle = normalAngle(angleNow.current + turn);
        angleNow.current = angle;
        orderNow.current = angle;
        lastBaseX.current = inside.x;
        lastBaseY.current = inside.y;
        // The listener catches up a moment later. A drag still going corrects this itself.
        panNow.current = { ...inside };
        baseX.setValue(inside.x);
        baseY.setValue(inside.y);
        spinBase.setValue(angle);
        spinTwist.setValue(0);
        if (Math.hypot(to.x - inside.x, to.y - inside.y) > 0.5) {
            nudgeX.setValue(to.x - inside.x);
            nudgeY.setValue(to.y - inside.y);
            Animated.parallel([nudgeX, nudgeY].map((v) =>
                Animated.timing(v, { toValue: 0, duration: 260, easing: Easing.out(Easing.quad), useNativeDriver: true }))).start();
        }
        setViewAngle(angle);
        setOrderAngle(angle);
        setTurningAt(null);
    };
    /** Finishes any turn still easing into place, for whatever comes next. */
    const settleTurnNow = () => {
        if (settling.current !== null) {
            const turn = settling.current;
            settling.current = null;
            spinTwist.stopAnimation();
            keepTurn(turn);
        } else if (turning.current) {
            // Covered part way through a turn: go back to where it was.
            keepTurn(0);
        }
    };

    const onTwistStateChange = (event: any) => {
        const { state, rotation, velocity } = event.nativeEvent;
        if (state === State.ACTIVE) {
            settleTurnNow();
            if (momentumRef.current) { momentumRef.current.stop(); momentumRef.current = null; }
            clearMomentumClamps();
            // Set inside the dead zone, where moving the pivot shows nothing.
            const zoom = baseScale.current * pinchNow.current;
            const at = clampToRest(panNow.current.x, panNow.current.y, baseScale.current);
            pivot.current = { x: -at.x / zoom, y: -at.y / zoom };
            pivotX.setValue(pivot.current.x);
            pivotY.setValue(pivot.current.y);
        }
        if (event.nativeEvent.oldState === State.ACTIVE) {
            const turn = turnFor(rotation);
            if (turn === 0) {
                // Only a pinch with slightly crooked fingers, or turned and turned back.
                if (turning.current) keepTurn(0); else spinTwist.setValue(0);
                return;
            }
            // A quick flick carries on a little, like a plate on a table.
            const on = spinOn(turn, velocity);
            const rest = restingAngle(angleNow.current + on) - angleNow.current;
            const far = Math.abs(rest - turn);
            if (far < 0.002) { keepTurn(rest); return; }
            settling.current = rest;
            if (far > 0.17) {
                orderNow.current = angleNow.current + (turn + rest) / 2;
                setOrderAngle(orderNow.current);
            }
            Animated.timing(spinTwist, {
                toValue: twistFor(rest), duration: 200 + Math.min(320, far * 480), easing: Easing.out(Easing.cubic), useNativeDriver: true,
            }).start(({ finished }) => {
                if (!finished || settling.current === null) return;
                Haptics.selectionAsync().catch(() => {});
                keepTurn(rest);
            });
        }
    };

    // ── The garden getting bigger ────────────────────────────────────────────
    // Worked out while drawing, not after, so the new ground never shows early.
    const reduceMotion = useReduceMotion();
    const [landed, setLanded] = useState(grew);
    const [over, setOver] = useState(grew);
    const rising = grew !== landed && !reduceMotion;
    const playing = grew !== over && !reduceMotion;
    const clock = useRef(new Animated.Value(0)).current;
    const shaking = useMemo(() => arrivalShake(clock, farOut(gridSize)), [clock, gridSize]);
    const arrival = useMemo(() => (playing ? { clock, rising } : null), [playing, rising, clock]);
    useEffect(() => {
        if (grew === over) return;
        if (reduceMotion) { setLanded(grew); setOver(grew); return; }
        clock.setValue(0);
        const anim = Animated.timing(clock, { toValue: 1, duration: ARRIVAL_MS, easing: Easing.linear, useNativeDriver: true });
        anim.start();
        const { Light, Medium, Heavy } = Haptics.ImpactFeedbackStyle;
        // Building with the rumble, then one hard knock as it lands.
        const feel = [[90, Light], [250, Light], [400, Medium], [540, Medium], [670, Medium], [790, Heavy], [900, Heavy], [1010, Heavy], [THUMP_MS, Heavy], [THUMP_MS + 70, Heavy], [THUMP_MS + 240, Light]] as const;
        const timers = feel.map(([ms, style]) => setTimeout(() => { Haptics.impactAsync(style).catch(() => {}); }, ms));
        timers.push(setTimeout(() => setLanded(grew), SETTLED_MS), setTimeout(() => setOver(grew), ARRIVAL_MS + 60));
        return () => { timers.forEach(clearTimeout); anim.stop(); };
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [grew, reduceMotion]);
    const middle = 10; // the middle of the largest garden, as in IsometricGrid
    // Leaves are shaken from these when it lands. Fixed at the start of each one.
    const leafy = useMemo(() => {
        if (!playing) return [];
        const spots: Point[] = [{ x: 0, y: 0 }];
        const reach = Math.floor(gridSize / 2);
        for (let r = -reach; r <= reach; r++) {
            for (let c = -reach; c <= reach; c++) {
                if (getPlantedTree(middle + r, middle + c)) spots.push(turnPoint({ x: (c - r) * STEP_X, y: (c + r) * STEP_Y }, angleNow.current, SQUASH));
            }
        }
        return spots;
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [playing, grew]);
    const arrivalProps = {
        clock, size: gridSize, middle, angle: viewAngle, width: SCALED_WIDTH, height: SCALED_HEIGHT, ground: getTileState, trees: leafy, k: farOut(gridSize), blocks: rising,
    };

    // ── Making room ──────────────────────────────────────────────────────────
    // When the garden gets bigger, step back until the whole of it can be seen,
    // or the new ground would come up beyond the edge of the screen.
    const seenGrew = useRef(grew);
    useEffect(() => {
        if (seenGrew.current === grew) return;
        seenGrew.current = grew;
        settleTurnNow();
        const to = Math.min(baseScale.current, Math.max(MIN_SCALE * 1.06, fitScale * 0.97));
        baseScale.current = to;
        lastBaseX.current = 0;
        lastBaseY.current = 0;
        const ease = { duration: 460, easing: Easing.out(Easing.cubic), useNativeDriver: true };
        Animated.parallel([
            Animated.timing(baseScaleAnim, { toValue: to, ...ease }),
            Animated.timing(baseX, { toValue: 0, ...ease }),
            Animated.timing(baseY, { toValue: 0, ...ease }),
        ]).start(() => setViewScale(baseScale.current));
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [grew]);

    const onPanStateChange = (event: any) => {
        const { state, velocityX, velocityY, translationX, translationY } = event.nativeEvent;
        if (state === State.ACTIVE) panning.current = true;

        if (state === State.BEGAN) {
            // Halt any in-flight momentum or rubber-band spring and sync refs.
            clearMomentumClamps();
            if (momentumRef.current) { momentumRef.current.stop(); momentumRef.current = null; }
            baseX.stopAnimation(v => { lastBaseX.current = v; baseX.setValue(v); });
            baseY.stopAnimation(v => { lastBaseY.current = v; baseY.setValue(v); });
            dragX.setValue(0);
            dragY.setValue(0);
        }

        if (state === State.END || state === State.CANCELLED || state === State.FAILED) {
            // Commit the clamped position. The rendered transform is hard-clamped
            // to the same bounds, so the garden never visually left view during
            // the drag - committing the clamp here just keeps the logical offset
            // in sync (no jump).
            panning.current = false;
            const s = baseScale.current;
            const clamped = clampToRest(lastBaseX.current + translationX, lastBaseY.current + translationY, s);
            baseX.setValue(clamped.x);
            baseY.setValue(clamped.y);
            dragX.setValue(0);
            dragY.setValue(0);
            lastBaseX.current = clamped.x;
            lastBaseY.current = clamped.y;

            const speed = Math.sqrt(velocityX ** 2 + velocityY ** 2);
            // Letting go of a turn should not also throw the garden.
            const turned = turning.current || settling.current !== null;
            if (state === State.END && speed > 80 && !turned) {
                // Fling with a hard wall: pin the offset to the edge on contact so
                // the logical base can't drift far past the (already clamped) view.
                momentumClampIds.current.x = baseX.addListener(({ value }) => {
                    const b = restBounds(baseScale.current).x;
                    if (value > b || value < -b) {
                        baseX.stopAnimation();
                        if (momentumClampIds.current.x) { baseX.removeListener(momentumClampIds.current.x); momentumClampIds.current.x = undefined; }
                        const c = Math.max(-b, Math.min(b, value));
                        baseX.setValue(c);
                        lastBaseX.current = c;
                    }
                });
                momentumClampIds.current.y = baseY.addListener(({ value }) => {
                    const b = restBounds(baseScale.current).y;
                    if (value > b || value < -b) {
                        baseY.stopAnimation();
                        if (momentumClampIds.current.y) { baseY.removeListener(momentumClampIds.current.y); momentumClampIds.current.y = undefined; }
                        const c = Math.max(-b, Math.min(b, value));
                        baseY.setValue(c);
                        lastBaseY.current = c;
                    }
                });
                momentumRef.current = Animated.parallel([
                    Animated.decay(baseX, { velocity: velocityX / 1000, deceleration: 0.997, useNativeDriver: true }),
                    Animated.decay(baseY, { velocity: velocityY / 1000, deceleration: 0.997, useNativeDriver: true }),
                ]);
                momentumRef.current.start(({ finished }) => {
                    momentumRef.current = null;
                    clearMomentumClamps();
                    if (finished) {
                        baseX.stopAnimation(v => { lastBaseX.current = v; });
                        baseY.stopAnimation(v => { lastBaseY.current = v; });
                    }
                });
            }
        }
    };

    // Hard-clamp the rendered pan so the garden can never be moved past its
    // bounds - this is what stops a drag/fling from pushing it out of view. The
    // bounds follow the committed zoom level (viewScale) and garden size.
    const clampBoundX = restBounds(viewScale).x;
    const clampBoundY = restBounds(viewScale).y;
    const clampedPanX = panX.interpolate({
        inputRange: [-clampBoundX, clampBoundX],
        outputRange: [-clampBoundX, clampBoundX],
        extrapolate: 'clamp',
    });
    const clampedPanY = panY.interpolate({
        inputRange: [-clampBoundY, clampBoundY],
        outputRange: [-clampBoundY, clampBoundY],
        extrapolate: 'clamp',
    });

    const shownPanX = Animated.add(clampedPanX, nudgeX);
    const shownPanY = Animated.add(clampedPanY, nudgeY);

    // Remove any lingering momentum-clamp listeners on unmount.
    useEffect(() => () => {
        if (momentumClampIds.current.x) baseX.removeListener(momentumClampIds.current.x);
        if (momentumClampIds.current.y) baseY.removeListener(momentumClampIds.current.y);
        momentumRef.current?.stop();
    }, []);

    return (
        <GestureHandlerRootView style={styles.container}>
            {/* ── Sky ambience - behind gesture layer ──────────────────────── */}
            <View style={[StyleSheet.absoluteFill, { zIndex: 0 }]} pointerEvents="none">
                <StarField />
                {/* The clouds belong to the garden: over a page they are just pale pills. */}
                <View collapsable={false} style={[StyleSheet.absoluteFill, { opacity: hideImmediately ? 0 : 1 }]}>
                    <CloudDrift isDay={isDay} />
                </View>
            </View>

            {/* Everything that must vanish on the frame a tab page appears. */}
            <View collapsable={false} style={{ flex: 1, opacity: hideImmediately ? 0 : 1 }}>
            <GestureDetector gesture={doubleTapGesture}>
            <PanGestureHandler
                ref={panRef}
                simultaneousHandlers={[pinchRef, twistRef]}
                onGestureEvent={onPanGestureEvent}
                onHandlerStateChange={onPanStateChange}
                minPointers={1}
                maxPointers={2}
                avgTouches
            >
                {/* pointerEvents, not just opacity: a modal covering the garden
                    used to leave these handlers live underneath it. If one
                    opened while a pan was in flight the handler never received
                    its END, so dragX/dragY were never committed or reset and
                    the garden stopped responding to swipes once the modal
                    closed - while other tabs, with their own handlers, were
                    fine. Detaching touch while covered means a gesture can
                    never be left half-finished. */}
                <Animated.View style={styles.canvasContainer} pointerEvents={frozen || rising ? 'none' : 'auto'}>
                    <PinchGestureHandler
                        ref={pinchRef}
                        simultaneousHandlers={[panRef, twistRef]}
                        onGestureEvent={onPinchGestureEvent}
                        onHandlerStateChange={onPinchStateChange}
                    >
                        <Animated.View style={styles.canvasContainer}>
                    <RotationGestureHandler
                        ref={twistRef}
                        simultaneousHandlers={[panRef, pinchRef]}
                        onGestureEvent={onTwistGestureEvent}
                        onHandlerStateChange={onTwistStateChange}
                    >
                        <Animated.View style={styles.canvasContainer}>
                            <Animated.View style={[styles.scaleWrapper, { transform: [{ translateX: shownPanX }, { translateY: shownPanY }, { scale: displayScale }] }]}>
                                {/* gardenOpacity is an Animated.Value - changes via native driver, no React re-render */}
                                <Animated.View style={{ opacity: gardenOpacity }} pointerEvents="box-none">
                                <Animated.View style={{ transform: playing ? shaking : [] }} pointerEvents="box-none">
                                {playing && <GardenArrival {...arrivalProps} layer="behind" />}
                                <Animated.View pointerEvents="none" style={{ position: 'absolute', left: '50%', top: '50%', width: 0, height: 0, transform: sidesTransform }}>
                                    <GroundSides
                                        size={gridSize - (rising ? 2 : 0)} side={SCALED_WIDTH / Math.SQRT2} angle={facing} ground={getTileState}
                                        origin={[middle - Math.floor(gridSize / 2) + (rising ? 1 : 0), middle - Math.floor(gridSize / 2) + (rising ? 1 : 0)]}
                                    />
                                </Animated.View>
                                <Animated.View style={{ transform: groundTransform }} pointerEvents="box-none">
                                <MemoIsometricGrid
                                    xp={xp}
                                    gridSize={gridSize}
                                    turn={uprightTransform}
                                    viewAngle={viewAngle}
                                    orderAngle={orderAngle}
                                    arrival={arrival}
                                    getTileState={getTileState}
                                    isDeadTreeRemoved={isDeadTreeRemoved}
                                    getPlantedTree={getPlantedTree}
                                    choppingTrees={choppingTrees}
                                    pendingTransitions={pendingTransitions}
                                    onTilePress={onTilePress}
                                    onDeadTreePress={onDeadTreePress}
                                    onChopBusy={onChopBusy}
                                    onPlantPress={onPlantPress}
                                    onPlantedTreePress={onPlantedTreePress}
                                    onMoveTree={onMoveTree}
                                    editMode={editMode}
                                    selectedTrees={selectedTrees}
                                    onToggleTreeSelection={onToggleTreeSelection}
                                    justPlantedTile={justPlantedTile}
                                    onChoppingComplete={onChoppingComplete}
                                    isZoomedOut={isZoomedOut}
                                    paused={frozen}
                                    dataReady={dataReady}
                                    cull={cull}
                                    onCenterTreeLoaded={handleCenterTreeLoaded}
                                    panRef={panRef}
                                    pinchRef={pinchRef}
                                    twistRef={twistRef}
                                />
                                </Animated.View>
                                {playing && <GardenArrival {...arrivalProps} layer="before" />}
                                </Animated.View>
                                {/* Pollen motes - deliberately NOT gated on `frozen`. They sit
                                    inside the gardenOpacity layer, so freezing already hides
                                    them; unmounting as well tore down and rebuilt every
                                    animation loop on each tab switch, which is what made
                                    returning to the garden feel like it was reloading. At most
                                    MAX_MOTES (12) native-driven views - a rounding error next
                                    to the tile shimmer, which is why that one still unmounts. */}
                                {!isZoomedOut && treePositions.length > 0 && (
                                    <View pointerEvents="none" style={[StyleSheet.absoluteFill, { opacity: turningAt ? 0 : 1 }]}>
                                        <FloatingParticles treePositions={treePositions} />
                                    </View>
                                )}
                                </Animated.View>
                            </Animated.View>
                        </Animated.View>
                    </RotationGestureHandler>
                        </Animated.View>
                    </PinchGestureHandler>
                </Animated.View>
            </PanGestureHandler>
            </GestureDetector>

            {/* ── Foreground ambience - above garden (leaves only; pollen is inside scaleWrapper) ── */}
            {/* Also kept mounted across a freeze (see the pollen note above), but
                these render OUTSIDE the gardenOpacity layer, so they need it bound
                explicitly here - otherwise leaves would drift over the other tabs. */}
            {!isZoomedOut && leafCount > 0 && (
            <Animated.View
                pointerEvents="none"
                style={[StyleSheet.absoluteFill, { zIndex: 199, opacity: gardenOpacity, transform: [{ translateX: shownPanX }, { translateY: shownPanY }, { scale: displayScale }] }]}
            >
                <FallingLeaves count={leafCount} />
            </Animated.View>
            )}
            </View>
        </GestureHandlerRootView>
    );
});

const styles = StyleSheet.create({
    container: {
        flex: 1,
        backgroundColor: 'transparent',
    },
    canvasContainer: {
        flex: 1,
        justifyContent: 'center',
        alignItems: 'center',
    },
    scaleWrapper: {
        justifyContent: 'center',
        alignItems: 'center',
    },
});
