import React, { useCallback, useRef, useState } from 'react';
import {
  Image, Modal, Pressable, ScrollView, StyleSheet, Text, TouchableOpacity, View, useWindowDimensions,
  type NativeScrollEvent, type NativeSyntheticEvent,
  type ImageSourcePropType,
} from 'react-native';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import { playSound } from '../lib/sounds';
import { BOOST_CATALOG, BoostDefinition, ActiveBoost } from '../hooks/useBoosts';
import { FONTS } from '../theme/typography';
import {
  Card, CardHeading, Coin, GoldButton, PageTitle, Segments, TreeOnTile, themed, treeOnTileHeight, PAGE_END, usePalette,
  type IconName,
} from './pages/kit';

const SINGLE_FREEZE_ICON = require('../assets/Garden Assets/Icons/Streak_Freeze.png');
const ICON_HANDFUL = require('../assets/Garden Assets/Icons/Icon_Handful.png');
const ICON_POUCH = require('../assets/Garden Assets/Icons/Icon_Pouch.png');
const ICON_CHEST = require('../assets/Garden Assets/Icons/Icon_Chest.png');
const ICON_TREASURY = require('../assets/Garden Assets/Icons/Icon_Treasury.png');

// ─── Tree catalog ──────────────────────────────────────────────────────────────

export interface TreeCatalogItem {
  id: string;
  name: string;
  price: number;
  rarity: 'common' | 'rare' | 'premium';
  tint: string;       // tintColor applied to the base tree sprites (ignored when sprites provided)
  description: string;
  premiumOnly?: boolean;
  /** If set, uses dedicated per-stage sprites instead of tinting the base sprites */
  sprites?: {
    sapling?: string;
    growing?: string;
    grown?: string;
    flourishing?: string;
  };
  /** Per-stage final render scale overrides (replaces the default stage scale × 0.9) */
  scaleOverrides?: {
    sapling?: number;
    growing?: number;
    grown?: number;
    flourishing?: number;
  };
}

export const TREE_CATALOG: TreeCatalogItem[] = [
  {
    id: 'Basic',
    name: 'Basic Tree',
    price: 0,
    rarity: 'common',
    tint: '',  // no tint - default green
    description: 'A simple tree. Free with every garden!',
  },
  {
    id: 'Palm',
    name: 'Palm Tree',
    price: 50,
    rarity: 'common',
    tint: '#7ecf6f',
    description: 'A lush tropical palm that sways in the breeze.',
    sprites: {
      sapling:     'palmSapling',
      growing:     'palmGrowing',
      grown:       'palmGrown',
      flourishing: 'palmFlourishing',
    },
    scaleOverrides: {
      sapling:     0.100,
      growing:     0.100,
      grown:       0.117,
      flourishing: 0.132,
    },
  },
  {
    id: 'Oak',
    name: 'Oak Tree',
    price: 50,
    rarity: 'common',
    tint: '#8B7355',
    description: 'A sturdy, resilient oak. Symbol of strength.',
    sprites: {
      sapling:     'oakSapling',
      growing:     'oakGrowing',
      grown:       'oakGrown',
      flourishing: 'oakFlourishing',
    },
    scaleOverrides: {
      sapling:     0.090,
      growing:     0.108,
      grown:       0.106,
      flourishing: 0.137,
    },
  },
  {
    id: 'Willow',
    name: 'Willow Tree',
    price: 75,
    rarity: 'common',
    tint: '#5cad6b',
    description: 'Graceful branches cascade like flowing water.',
    sprites: {
      sapling:     'willowSapling',
      growing:     'willowGrowing',
      grown:       'willowGrown',
      flourishing: 'willowFlourishing',
    },
    scaleOverrides: {
      sapling:     0.090,
      growing:     0.082,
      grown:       0.085,
      flourishing: 0.108,
    },
  },
  {
    id: 'CherryBlossom',
    name: 'Cherry Blossom',
    price: 200,
    rarity: 'rare',
    tint: '#FFB7C5',
    description: 'Delicate pink petals signifying renewal and hope.',
    sprites: {
      sapling:     'cherryBlossomSapling',
      growing:     'cherryBlossomGrowing',
      grown:       'cherryBlossomGrown',
      flourishing: 'cherryBlossomFlourishing',
    },
    scaleOverrides: {
      sapling:     0.090,
      growing:     0.108,
      grown:       0.133,
      flourishing: 0.154,
    },
  },
  {
    id: 'Maple',
    name: 'Maple Tree',
    price: 200,
    rarity: 'rare',
    tint: '#D2691E',
    description: 'Fiery autumn leaves that warm the garden.',
    sprites: {
      sapling:     'mapleSapling',
      growing:     'mapleGrowing',
      grown:       'mapleGrown',
      flourishing: 'mapleFlourishing',
    },
    scaleOverrides: {
      sapling:     0.090,
      growing:     0.113,
      grown:       0.149,
      flourishing: 0.153,
    },
  },
  {
    id: 'Golden',
    name: 'Golden Tree',
    price: 500,
    rarity: 'premium',
    tint: '#FFD700',
    description: 'A radiant tree that glows with divine light.',
    premiumOnly: true,
    sprites: {
      sapling:     'goldenTreeSapling',
      growing:     'goldenTreeGrowing',
      grown:       'goldenTreeGrown',
      flourishing: 'goldenTreeFlourishing',
    },
    scaleOverrides: {
      sapling:     0.090,
      growing:     0.118,
      grown:       0.142,
      flourishing: 0.170,
    },
  },
  {
    id: 'Cedar',
    name: 'Ancient Cedar',
    price: 500,
    rarity: 'premium',
    tint: '#1B4332',
    description: 'An ancient, towering cedar from the gardens of paradise.',
    premiumOnly: true,
    sprites: {
      sapling:     'cedarSapling',
      growing:     'cedarGrowing',
      grown:       'cedarGrown',
      flourishing: 'cedarFlourishing',
    },
    scaleOverrides: {
      sapling:     0.090,
      growing:     0.108,
      grown:       0.126,
      flourishing: 0.144,
    },
  },
];

// ─── Coin packages ──────────────────────────────────────────────────────────────

export interface CoinPackage {
  id: string;
  name: string;
  coins: number;
  price: string;      // Display price
  productId: string;  // App Store / Google Play product ID
  icon: ReturnType<typeof require>;
  bestValue?: boolean;
  bonusPercent?: number;
}

export const COIN_PACKAGES: CoinPackage[] = [
  {
    id: 'handful',
    name: 'Handful',
    coins: 500,
    price: '$0.99',
    productId: 'growpray_coins_500',
    icon: ICON_HANDFUL,
  },
  {
    id: 'pouch',
    name: 'Pouch',
    coins: 1500,
    price: '$2.99',
    productId: 'growpray_coins_1500',
    icon: ICON_POUCH,
  },
  {
    id: 'chest',
    name: 'Chest',
    coins: 5000,
    price: '$7.99',
    productId: 'growpray_coins_5000',
    icon: ICON_CHEST,
    bonusPercent: 26,
  },
  {
    id: 'treasury',
    name: 'Treasury',
    coins: 12000,
    price: '$14.99',
    productId: 'growpray_coins_12000',
    icon: ICON_TREASURY,
    bestValue: true,
    bonusPercent: 61,
  },
];

// Full per-stage assets, keyed by the sprite names used in TreeCatalogItem.sprites,
// plus the Basic tree's base sprites. Used by the tree-detail growth preview.
const SHOP_STAGE_ASSETS: Record<string, ReturnType<typeof require>> = {
  // Basic (tinted base sprites)
  basicSapling:     require('../assets/Garden Assets/Tree Types/Basic Trees/Sapling_converted.png'),
  basicGrowing:     require('../assets/Garden Assets/Tree Types/Basic Trees/Growing_Tree_converted.png'),
  basicGrown:       require('../assets/Garden Assets/Tree Types/Basic Trees/Grown_Tree_converted.png'),
  basicFlourishing: require('../assets/Garden Assets/Tree Types/Basic Trees/Flourishing_Tree_converted.png'),
  // Palm
  palmSapling:     require('../assets/Garden Assets/Tree Types/Palm Trees/Palm_Sapling.png'),
  palmGrowing:     require('../assets/Garden Assets/Tree Types/Palm Trees/Palm_Growing.png'),
  palmGrown:       require('../assets/Garden Assets/Tree Types/Palm Trees/Palm_Grown.png'),
  palmFlourishing: require('../assets/Garden Assets/Tree Types/Palm Trees/Palm_Flourishing.png'),
  // Willow
  willowSapling:     require('../assets/Garden Assets/Tree Types/Willow Trees/Willow_Sapling.png'),
  willowGrowing:     require('../assets/Garden Assets/Tree Types/Willow Trees/Willow_Growing.png'),
  willowGrown:       require('../assets/Garden Assets/Tree Types/Willow Trees/Willow_Grown.png'),
  willowFlourishing: require('../assets/Garden Assets/Tree Types/Willow Trees/Willow_Flourishing.png'),
  // Oak
  oakSapling:     require('../assets/Garden Assets/Tree Types/Oak Trees/Oak_Sapling.png'),
  oakGrowing:     require('../assets/Garden Assets/Tree Types/Oak Trees/Oak_Growing.png'),
  oakGrown:       require('../assets/Garden Assets/Tree Types/Oak Trees/Oak_Grown.png'),
  oakFlourishing: require('../assets/Garden Assets/Tree Types/Oak Trees/Oak_Flourishing.png'),
  // Cherry Blossom
  cherryBlossomSapling:     require('../assets/Garden Assets/Tree Types/Cherry Blossom Trees/Cherry_Blossom_Sapling.png'),
  cherryBlossomGrowing:     require('../assets/Garden Assets/Tree Types/Cherry Blossom Trees/Cherry_Blossom_Growing.png'),
  cherryBlossomGrown:       require('../assets/Garden Assets/Tree Types/Cherry Blossom Trees/Cherry_Blossom_Grown.png'),
  cherryBlossomFlourishing: require('../assets/Garden Assets/Tree Types/Cherry Blossom Trees/Cherry_Blossom_Flourishing.png'),
  // Maple
  mapleSapling:     require('../assets/Garden Assets/Tree Types/Maple Trees/Maple_Sapling.png'),
  mapleGrowing:     require('../assets/Garden Assets/Tree Types/Maple Trees/Maple_Growing.png'),
  mapleGrown:       require('../assets/Garden Assets/Tree Types/Maple Trees/Maple_Grown.png'),
  mapleFlourishing: require('../assets/Garden Assets/Tree Types/Maple Trees/Maple_Flourishing.png'),
  // Golden
  goldenTreeSapling:     require('../assets/Garden Assets/Tree Types/Golden Trees/Golden_Tree_Sapling.png'),
  goldenTreeGrowing:     require('../assets/Garden Assets/Tree Types/Golden Trees/Golden_Tree_Growing.png'),
  goldenTreeGrown:       require('../assets/Garden Assets/Tree Types/Golden Trees/Golden_Tree_Grown.png'),
  goldenTreeFlourishing: require('../assets/Garden Assets/Tree Types/Golden Trees/Golden_Tree_Flourishing.png'),
  // Cedar
  cedarSapling:     require('../assets/Garden Assets/Tree Types/Cedar Trees/Cedar_Sapling.png'),
  cedarGrowing:     require('../assets/Garden Assets/Tree Types/Cedar Trees/Cedar_Growing.png'),
  cedarGrown:       require('../assets/Garden Assets/Tree Types/Cedar Trees/Cedar_Grown.png'),
  cedarFlourishing: require('../assets/Garden Assets/Tree Types/Cedar Trees/Cedar_Flourished.png'),
};

type StageKey = 'sapling' | 'growing' | 'grown' | 'flourishing';

const STAGE_META: { key: StageKey; label: string }[] = [
  { key: 'sapling',     label: 'Sapling' },
  { key: 'growing',     label: 'Growing' },
  { key: 'grown',       label: 'Grown' },
  { key: 'flourishing', label: 'Flourishing' },
];

interface ResolvedStage {
  key: StageKey;
  label: string;
  source: ReturnType<typeof require>;
  tint?: string;
}

// Resolve the four growth-stage images (+ any tint) for a catalog tree.
function getTreeStageAssets(item: TreeCatalogItem): ResolvedStage[] {
  if (item.sprites) {
    return STAGE_META.map((s) => {
      const spriteName = item.sprites?.[s.key];
      const source = spriteName && SHOP_STAGE_ASSETS[spriteName] ? SHOP_STAGE_ASSETS[spriteName] : SHOP_STAGE_ASSETS.basicSapling;
      return { key: s.key, label: s.label, source, tint: undefined };
    });
  }
  // Basic / tint-only trees use the base sprites, tinted.
  const baseKeys: Record<StageKey, string> = {
    sapling:     'basicSapling',
    growing:     'basicGrowing',
    grown:       'basicGrown',
    flourishing: 'basicFlourishing',
  };
  return STAGE_META.map((s) => ({
    key: s.key,
    label: s.label,
    source: SHOP_STAGE_ASSETS[baseKeys[s.key]],
    tint: item.tint || undefined,
  }));
}

// ─── How a tree grows ─────────────────────────────────────────────────────────

function GrowthSheet({ item, onClose }: { item: TreeCatalogItem; onClose: () => void }) {
  const s = useStyles();
  const p = usePalette();
  return (
    <Modal visible transparent animationType="fade" onRequestClose={onClose}>
      <View style={s.overlay}>
        <Pressable style={StyleSheet.absoluteFill} onPress={onClose} accessibilityLabel="Close" />
        <View style={s.sheet}>
          <View style={s.sheetTop}>
            <Text style={s.sheetTitle} accessibilityRole="header">{item.name}</Text>
            <TouchableOpacity onPress={onClose} style={s.close} accessibilityRole="button" accessibilityLabel="Close">
              <MaterialCommunityIcons name="close" size={24} color={p.dim} />
            </TouchableOpacity>
          </View>
          <View style={s.stages}>
            {getTreeStageAssets(item).map((stage) => (
              <View key={stage.key} style={s.stage}>
                <Image source={stage.source} style={[s.stagePicture, !!stage.tint && { tintColor: stage.tint }]} resizeMode="contain" />
                <Text style={s.stageName} numberOfLines={1} adjustsFontSizeToFit>{stage.label}</Text>
              </View>
            ))}
          </View>
          <Text style={s.sheetText}>{item.description}</Text>
        </View>
      </View>
    </Modal>
  );
}

// ─── The page ─────────────────────────────────────────────────────────────────

type ShopTab = 'trees' | 'perks' | 'coins';
const TABS = [
  { key: 'trees', label: 'Trees' },
  { key: 'perks', label: 'Power-ups' },
  { key: 'coins', label: 'Coins' },
] as const;

/** The free tree last: the page opens on one worth choosing. */
const TREES = [...TREE_CATALOG].sort((a, b) => Number(a.price === 0) - Number(b.price === 0));

const RARITY = { common: 'Common', rare: 'Rare', premium: 'Premium' };
/** What fits under a small picture of the tree. */
const SHORT: Record<string, string> = { CherryBlossom: 'Cherry', Cedar: 'Cedar' };
const shortName = (t: TreeCatalogItem) => SHORT[t.id] ?? t.name.replace(' Tree', '');

const BOOST_ICONS: Record<string, ImageSourcePropType> = {
  focus: require('../assets/Garden Assets/Icons/Boost_Focus.png'),
  bloom: require('../assets/Garden Assets/Icons/Boost_Bloom.png'),
  radiance: require('../assets/Garden Assets/Icons/Boost_Radiance.png'),
  noor: require('../assets/Garden Assets/Icons/Boost_Noor.png'),
};
const FREEZE_PRICE = 100;

interface ShopPageProps {
  coins: number;
  inventory: Record<string, number>; // treeId → count owned
  onPurchaseTree: (treeId: string) => Promise<boolean>;
  isPremium?: boolean;
  onPremiumTap?: () => void;
  // Streak freezes
  freezeCount: number;
  onPurchaseFreeze: (cost: number) => Promise<boolean>;
  // Coin purchases (IAP)
  onPurchaseCoins?: (packageId: string, coins: number) => Promise<boolean>;
  // Boosts
  boostInventory?: Record<string, number>;
  activeBoost?: ActiveBoost | null;
  boostTimeRemainingMs?: number;
  onPurchaseBoost?: (boostId: string) => Promise<boolean>;
  onActivateBoost?: (boostId: string) => Promise<boolean>;
}

export function ShopModal({
  coins,
  inventory,
  onPurchaseTree,
  isPremium = false,
  onPremiumTap,
  freezeCount,
  onPurchaseFreeze,
  onPurchaseCoins,
  boostInventory = {},
  activeBoost = null,
  boostTimeRemainingMs = 0,
  onPurchaseBoost,
  onActivateBoost,
}: ShopPageProps) {
  const s = useStyles();
  const p = usePalette();
  const { width, height } = useWindowDimensions();
  const [activeTab, setActiveTab] = useState<ShopTab>('trees');
  const [shown, setShown] = useState(0);
  const [growth, setGrowth] = useState<TreeCatalogItem | null>(null);
  const [purchasing, setPurchasing] = useState<string | null>(null);
  const [purchasingFreeze, setPurchasingFreeze] = useState(false);
  const [purchasingCoinPkg, setPurchasingCoinPkg] = useState<string | null>(null);
  const [coinPurchaseSuccess, setCoinPurchaseSuccess] = useState<string | null>(null);
  const [coinPurchaseError, setCoinPurchaseError] = useState<string | null>(null);

  const page = useRef<ScrollView>(null);
  const big = useRef<ScrollView>(null);
  const small = useRef<ScrollView>(null);
  /** The tree a tap is on its way to, so the ones it passes are not picked out. */
  const heading = useRef<number | null>(null);

  const handlePurchase = useCallback(async (item: TreeCatalogItem) => {
    if (purchasing) return;
    if (item.premiumOnly && !isPremium) return;
    if (coins < item.price) return;

    setPurchasing(item.id);
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);

    const success = await onPurchaseTree(item.id);
    if (success) {
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      playSound('spend');
    }
    setPurchasing(null);
  }, [purchasing, coins, isPremium, onPurchaseTree]);

  const handlePurchaseCoinPackage = useCallback(async (pkg: CoinPackage) => {
    if (purchasingCoinPkg || !onPurchaseCoins) return;

    setPurchasingCoinPkg(pkg.id);
    setCoinPurchaseError(null);
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);

    // Pass the App Store product identifier so the IAP layer can resolve the product.
    const success = await onPurchaseCoins(pkg.productId, pkg.coins);
    if (success) {
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      playSound('coins');
      setCoinPurchaseSuccess(pkg.id);
      setTimeout(() => setCoinPurchaseSuccess(null), 2000);
    } else {
      // Covers a cancelled purchase, the App Store being unreachable, or the
      // product not yet available (e.g. before the Paid Apps Agreement is active).
      setCoinPurchaseError("Purchase couldn't be completed. Please try again later.");
      setTimeout(() => setCoinPurchaseError(null), 4000);
    }
    setPurchasingCoinPkg(null);
  }, [purchasingCoinPkg, onPurchaseCoins]);

  const handlePurchaseFreeze = useCallback(async (cost: number) => {
    if (purchasingFreeze) return;
    if (coins < cost) return;

    setPurchasingFreeze(true);
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);

    const success = await onPurchaseFreeze(cost);
    if (success) {
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      playSound('spend');
    }
    setPurchasingFreeze(false);
  }, [purchasingFreeze, coins, onPurchaseFreeze]);

  const [purchasingBoost, setPurchasingBoost] = useState<string | null>(null);
  const [activatingBoost, setActivatingBoost] = useState<string | null>(null);

  const handlePurchaseBoost = useCallback(async (boost: BoostDefinition) => {
    if (purchasingBoost || !onPurchaseBoost) return;
    if (coins < boost.price) return;

    setPurchasingBoost(boost.id);
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);

    const success = await onPurchaseBoost(boost.id);
    if (success) {
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      playSound('spend');
    }
    setPurchasingBoost(null);
  }, [purchasingBoost, coins, onPurchaseBoost]);

  const handleActivateBoost = useCallback(async (boostId: string) => {
    if (activatingBoost || !onActivateBoost) return;

    setActivatingBoost(boostId);
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);

    const success = await onActivateBoost(boostId);
    if (success) {
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    }
    setActivatingBoost(null);
  }, [activatingBoost, onActivateBoost]);

  const formatBoostTime = (ms: number): string => {
    const totalSec = Math.floor(ms / 1000);
    const h = Math.floor(totalSec / 3600);
    const m = Math.floor((totalSec % 3600) / 60);
    if (h > 0) return `${h}h ${m}m`;
    return `${m}m`;
  };

  // ── Choosing a tree ──
  const paper = width - 32;
  // Smaller on a short phone, so the button to buy it is on the screen too.
  const tile = Math.min(208, paper * 0.58, height * 0.22);

  const pick = (i: number) => {
    setShown(i);
    small.current?.scrollTo({ x: Math.max(0, i * THUMB - (paper - THUMB) / 2), animated: true });
  };
  const goTo = (i: number) => {
    if (i < 0 || i >= TREES.length || i === shown) return;
    Haptics.selectionAsync();
    heading.current = i;
    big.current?.scrollTo({ x: i * paper, animated: Math.abs(i - shown) === 1 });
    pick(i);
  };
  const onSwipe = (e: NativeSyntheticEvent<NativeScrollEvent>) => {
    const at = e.nativeEvent.contentOffset.x / paper;
    if (heading.current !== null) {
      if (Math.abs(at - heading.current) < 0.05) heading.current = null;
      return;
    }
    const i = Math.max(0, Math.min(TREES.length - 1, Math.round(at)));
    if (i !== shown) pick(i);
  };

  const tree = TREES[shown];
  const owned = inventory[tree.id] || 0;
  const locked = !!tree.premiumOnly && !isPremium;
  const short = tree.price - coins;

  const segments = <Segments items={TABS} value={activeTab} onChange={(t) => { setActiveTab(t); page.current?.scrollTo({ y: 0, animated: false }); }} />;
  // Hidden rather than taken away, so its pictures are ready when it comes back.
  const on = (t: ShopTab) => (activeTab === t ? undefined : ({ display: 'none' } as const));

  const boostRunning = activeBoost !== null && boostTimeRemainingMs > 0;

  return (
    <View style={{ flex: 1 }}>
      <PageTitle coins={coins}>Shop</PageTitle>
      <ScrollView ref={page} showsVerticalScrollIndicator={false} contentContainerStyle={{ paddingBottom: PAGE_END }}>
        <Card>
          {segments}

          {/* ── Trees ── */}
          <View style={on('trees')}>
            <View style={{ marginHorizontal: -16, marginTop: 8 }}>
              <ScrollView
                ref={big}
                horizontal
                pagingEnabled
                showsHorizontalScrollIndicator={false}
                scrollEventThrottle={16}
                onScroll={onSwipe}
                onScrollBeginDrag={() => { heading.current = null; }}
              >
                {TREES.map((t) => (
                  <Pressable
                    key={t.id}
                    onPress={() => setGrowth(t)}
                    style={{ width: paper, alignItems: 'center' }}
                    accessibilityRole="button"
                    accessibilityLabel={`${t.name}. See how it grows`}
                  >
                    <TreeOnTile tree={t.id} width={tile} />
                  </Pressable>
                ))}
              </ScrollView>
              {([[-1, 'chevron-left', 'Previous tree'], [1, 'chevron-right', 'Next tree']] as const).map(([step, icon, label]) => {
                const last = !TREES[shown + step];
                return (
                  <TouchableOpacity
                    key={step}
                    onPress={() => goTo(shown + step)}
                    disabled={last}
                    style={[s.arrow, step < 0 ? { left: 4 } : { right: 4 }, { height: treeOnTileHeight(tile) }]}
                    accessibilityRole="button"
                    accessibilityLabel={label}
                    accessibilityState={{ disabled: last }}
                  >
                    <MaterialCommunityIcons name={icon} size={30} color={last ? p.track : p.dim} />
                  </TouchableOpacity>
                );
              })}
            </View>

            <Text style={s.treeName} accessibilityRole="header">{tree.name}</Text>
            <TouchableOpacity onPress={() => setGrowth(tree)} hitSlop={10} activeOpacity={0.6} accessibilityRole="button">
              <Text style={s.treeNote}>
                {owned > 0 ? `You have ${owned}` : RARITY[tree.rarity]}
                {'  ·  '}
                <Text style={s.link}>See it grow</Text>
              </Text>
            </TouchableOpacity>

            {tree.price === 0 ? (
              <GoldButton disabled>Free with every garden</GoldButton>
            ) : locked ? (
              <GoldButton onPress={onPremiumTap}>
                <MaterialCommunityIcons name="lock-open-variant-outline" size={18} color="#14182a" />Unlock with Premium
              </GoldButton>
            ) : short > 0 ? (
              <GoldButton disabled label={`${tree.name} costs ${tree.price} coins. You need ${short} more`}>
                {`${short} more for this`}<Coin />{String(tree.price)}
              </GoldButton>
            ) : (
              <GoldButton onPress={() => handlePurchase(tree)} disabled={purchasing !== null} label={`Buy ${tree.name} for ${tree.price} coins`}>
                {purchasing === tree.id ? 'Buying' : 'Buy for'}<Coin />{String(tree.price)}
              </GoldButton>
            )}
          </View>

          {/* ── Power-ups ── */}
          <View style={on('perks')}>
            {boostRunning && (() => {
              const boost = BOOST_CATALOG.find(b => b.id === activeBoost!.boostId);
              return boost ? (
                <View style={s.running}>
                  <Image source={BOOST_ICONS[boost.id] ?? BOOST_ICONS.bloom} style={{ width: 28, height: 28 }} resizeMode="contain" />
                  <Text style={s.runningText}>
                    <Text style={{ fontWeight: '700' }}>{boost.name}</Text> is on, {formatBoostTime(boostTimeRemainingMs)} left
                  </Text>
                </View>
              ) : null;
            })()}
            <View style={s.row}>
              <View style={s.rowIcon}><Image source={SINGLE_FREEZE_ICON} style={{ width: 34, height: 34 }} resizeMode="contain" /></View>
              <View style={s.rowWords}>
                <Text style={s.rowName}>Streak Freeze</Text>
                <Text style={s.rowText}>If you miss prayers, one freeze is used by itself and protects all your streaks for that day.</Text>
                {freezeCount > 0 && <Text style={s.have}>You have {freezeCount}</Text>}
              </View>
              <GoldButton
                small
                onPress={() => handlePurchaseFreeze(FREEZE_PRICE)}
                disabled={coins < FREEZE_PRICE || purchasingFreeze}
                label={`Buy a Streak Freeze for ${FREEZE_PRICE} coins`}
              >
                <Coin />{String(FREEZE_PRICE)}
              </GoldButton>
            </View>
            {BOOST_CATALOG.map((boost) => {
              const have = boostInventory[boost.id] || 0;
              const running = boostRunning && activeBoost!.boostId === boost.id;
              return (
                <View key={boost.id} style={[s.row, s.line]}>
                  <View style={s.rowIcon}><Image source={BOOST_ICONS[boost.id] ?? BOOST_ICONS.bloom} style={{ width: 38, height: 38 }} resizeMode="contain" /></View>
                  <View style={s.rowWords}>
                    <Text style={s.rowName}>{boost.name}</Text>
                    <Text style={s.rowText}>{boost.description}</Text>
                    {have > 0 && <Text style={s.have}>You have {have}</Text>}
                  </View>
                  <View style={{ gap: 8, alignItems: 'stretch' }}>
                    <GoldButton
                      small
                      onPress={() => handlePurchaseBoost(boost)}
                      disabled={coins < boost.price || purchasingBoost === boost.id}
                      label={`Buy ${boost.name} for ${boost.price} coins`}
                    >
                      <Coin />{String(boost.price)}
                    </GoldButton>
                    {running ? (
                      <Text style={s.on}>On now</Text>
                    ) : have > 0 && (
                      <TouchableOpacity
                        onPress={() => handleActivateBoost(boost.id)}
                        disabled={boostRunning || activatingBoost === boost.id}
                        style={[s.use, boostRunning && { opacity: 0.45 }]}
                        accessibilityRole="button"
                        accessibilityLabel={`Use ${boost.name}`}
                        accessibilityState={{ disabled: boostRunning }}
                      >
                        <Text style={s.useText}>Use</Text>
                      </TouchableOpacity>
                    )}
                  </View>
                </View>
              );
            })}
          </View>

          {/* ── Coins ── */}
          <View style={on('coins')}>
            {!!coinPurchaseError && (
              <View style={s.running} accessibilityLiveRegion="polite">
                <MaterialCommunityIcons name="alert-circle-outline" size={20} color={p.error} />
                <Text style={[s.runningText, { color: p.error }]}>{coinPurchaseError}</Text>
              </View>
            )}
            {COIN_PACKAGES.map((pkg, i) => {
              const extra = pkg.bonusPercent ? `${pkg.bonusPercent}% extra` : '';
              const note = [pkg.bestValue && 'Best value', extra].filter(Boolean).join(', ');
              return (
                <View key={pkg.id} style={[s.row, i > 0 && s.line]}>
                  <View style={s.rowIcon}><Image source={pkg.icon} style={{ width: 34, height: 34 }} resizeMode="contain" /></View>
                  <View style={s.rowWords}>
                    <Text style={s.rowName}>{pkg.coins.toLocaleString()} coins</Text>
                    <Text style={s.rowText}>{pkg.name}</Text>
                    {!!note && <Text style={s.have}>{note}</Text>}
                  </View>
                  <GoldButton
                    small
                    onPress={() => handlePurchaseCoinPackage(pkg)}
                    disabled={purchasingCoinPkg !== null}
                    label={`Buy ${pkg.coins} coins for ${pkg.price}`}
                  >
                    {purchasingCoinPkg === pkg.id ? 'Buying' : coinPurchaseSuccess === pkg.id ? 'Added' : pkg.price}
                  </GoldButton>
                </View>
              );
            })}
          </View>
        </Card>

        <Card style={[{ paddingHorizontal: 0, paddingVertical: 12 }, on('trees')]}>
          <ScrollView ref={small} horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ paddingHorizontal: 10 }}>
            {TREES.map((t, i) => (
              <TouchableOpacity
                key={t.id}
                onPress={() => goTo(i)}
                activeOpacity={0.7}
                style={[s.thumb, i === shown && { borderColor: p.gold }]}
                accessibilityRole="button"
                accessibilityLabel={t.name}
                accessibilityState={{ selected: i === shown }}
              >
                <TreeOnTile tree={t.id} width={50} />
                <Text style={s.thumbName} numberOfLines={1} maxFontSizeMultiplier={1.15}>{shortName(t)}</Text>
              </TouchableOpacity>
            ))}
          </ScrollView>
        </Card>

        <Card style={on('coins')}>
          <CardHeading>Good to know</CardHeading>
          <Text style={s.about}>
            Coins buy trees, streak freezes and boosts. They arrive straight away and never expire. Each pack is a one-time
            purchase, not a subscription.
          </Text>
        </Card>
      </ScrollView>
      {growth && <GrowthSheet item={growth} onClose={() => setGrowth(null)} />}
    </View>
  );
}

/** A small tree and the gap after it. */
const THUMB = 68;

const useStyles = themed((p) => StyleSheet.create({
  arrow: { position: 'absolute', top: 0, width: 48, alignItems: 'center', justifyContent: 'center' },
  treeName: { fontFamily: FONTS.display, fontSize: 25, lineHeight: 33, color: p.ink, textAlign: 'center', marginTop: 10 },
  treeNote: { fontSize: 15, lineHeight: 21, color: p.dim, textAlign: 'center', marginTop: 1, marginBottom: 14 },
  link: { color: p.accent, fontWeight: '600' },

  thumb: { width: THUMB, borderRadius: 14, borderWidth: 2, borderColor: 'transparent', alignItems: 'center', paddingTop: 7, paddingBottom: 7 },
  thumbName: { fontSize: 13, fontWeight: '600', color: p.ink, marginTop: 6 },

  row: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 14, paddingHorizontal: 2 },
  line: { borderTopWidth: 1, borderTopColor: p.line },
  rowIcon: { width: 44, height: 44, borderRadius: 14, backgroundColor: p.well, alignItems: 'center', justifyContent: 'center' },
  rowWords: { flex: 1, minWidth: 0 },
  rowName: { fontSize: 16.5, fontWeight: '600', color: p.ink },
  rowText: { fontSize: 14, lineHeight: 19, color: p.dim, marginTop: 2 },
  have: { fontSize: 14, fontWeight: '600', color: p.accent, marginTop: 3 },
  use: { minHeight: 38, borderRadius: 19, borderWidth: 1.5, borderColor: p.gold, alignItems: 'center', justifyContent: 'center' },
  useText: { fontSize: 15, fontWeight: '700', color: p.ink },
  on: { fontSize: 14, fontWeight: '700', color: p.good, textAlign: 'center' },
  running: { flexDirection: 'row', alignItems: 'center', gap: 10, marginTop: 14, padding: 12, borderRadius: 14, backgroundColor: p.well },
  runningText: { flex: 1, fontSize: 15, lineHeight: 20, color: p.ink },
  about: { fontSize: 15, lineHeight: 22, color: p.dim, paddingHorizontal: 4 },

  overlay: { flex: 1, justifyContent: 'center', padding: 20, backgroundColor: 'rgba(8,12,26,0.72)' },
  sheet: { width: '100%', maxWidth: 420, alignSelf: 'center', borderRadius: 24, padding: 18, backgroundColor: p.card },
  sheetTop: { flexDirection: 'row', alignItems: 'center', marginBottom: 10 },
  sheetTitle: { flex: 1, fontFamily: FONTS.display, fontSize: 23, lineHeight: 31, color: p.ink },
  close: { width: 44, height: 44, marginRight: -8, alignItems: 'center', justifyContent: 'center' },
  stages: { flexDirection: 'row', gap: 6 },
  stage: { flex: 1, alignItems: 'center' },
  stagePicture: { width: '100%', height: 108 },
  stageName: { fontSize: 13, fontWeight: '600', color: p.dim, marginTop: 4 },
  sheetText: { fontSize: 15.5, lineHeight: 22, color: p.dim, marginTop: 16, marginBottom: 4 },
}));
