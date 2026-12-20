import { useState, useEffect, useCallback } from 'react';
import { Platform } from 'react-native';
import Purchases, { INTRO_ELIGIBILITY_STATUS } from 'react-native-purchases';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { track } from './analytics';
import { syncTrialReminder } from './trialReminder';

// ─── Constants ─────────────────────────────────────────────────────────────────

// Dev-only: persisted "grant premium" override so it survives dev-server reloads.
// Never read/written in production builds (guarded by __DEV__).
const DEBUG_PREMIUM_KEY = '@GrowPray:debugPremium';

// ↓↓ PASTE YOUR REVENUECAT PUBLIC SDK KEY HERE - iOS key starts with "appl_"
const REVENUECAT_API_KEY_IOS = 'appl_VaGTERmLPtteHHWvmcvjUpXEfqo';
// Leave Android blank unless you ship on Android
const REVENUECAT_API_KEY_ANDROID = '';

// The entitlement identifier you created in RevenueCat dashboard (must be "premium")
const ENTITLEMENT_ID = 'premium';

// Premium plan IDs (must match App Store Connect / Google Play Console)
//
// ⚠️ trialDays is DISPLAY COPY ONLY - the real trial length is the introductory
// offer configured on each subscription in App Store Connect. These must match
// or the paywall lies to the user. Currently 14 days on both plans; if you
// change it here, change the ASC intro offer too (and vice versa).
export const PREMIUM_PLANS = {
  monthly: {
    id: 'growpray_premium_monthly',
    price: '$6.99',
    period: 'month',
    trialDays: 14,
  },
  yearly: {
    id: 'growpray_premium_yearly',
    price: '$44.99',
    originalPrice: '$83.88',
    monthlyEquivalent: '$3.75',
    period: 'year',
    trialDays: 14,
    savings: '46%',
  },
} as const;

// Premium feature limits vs free
export const FREE_LIMITS = {
  maxGridSize: 7,          // 7×7 garden max (one expansion from 5×5 start)
  coinMultiplier: 1,       // 1× coins
  monthlyFreeFreezes: 0,   // No free freezes
  premiumTrees: false,     // Can't buy premium trees
} as const;

export const PREMIUM_LIMITS = {
  maxGridSize: 21,         // Unlimited garden (up to 21×21)
  coinMultiplier: 2,       // 2× coins
  monthlyFreeFreezes: 3,   // 3 free freezes on 1st of month
  premiumTrees: true,      // Can buy premium trees
} as const;

// ─── Localized pricing ─────────────────────────────────────────────────────────
//
// The strings in PREMIUM_PLANS above are USD fallbacks only. The App Store
// charges in the user's own storefront currency, so a UK user shown "$6.99" is
// being quoted a price they will never actually be charged. RevenueCat returns
// each product's `priceString` already formatted for the user's locale and
// currency, so it is always preferred and the constants are used only until the
// fetch lands (or if it fails offline).

export interface TrialEligibility { monthly: boolean; yearly: boolean }

export interface LocalizedPrices {
  monthly: string;
  yearly: string;
  /** Yearly price divided by 12, formatted in the same currency. */
  yearlyPerMonth: string;
  /** 12x the monthly price - the "before" figure in the savings comparison. */
  yearlyOriginal: string;
  /** Whole-percent saving of yearly vs 12x monthly, e.g. "46%". */
  savings: string | null;
  /** False while still showing USD fallbacks. */
  loaded: boolean;
}

const FALLBACK_PRICES: LocalizedPrices = {
  monthly: PREMIUM_PLANS.monthly.price,
  yearly: PREMIUM_PLANS.yearly.price,
  yearlyPerMonth: PREMIUM_PLANS.yearly.monthlyEquivalent,
  yearlyOriginal: PREMIUM_PLANS.yearly.originalPrice,
  savings: PREMIUM_PLANS.yearly.savings,
  loaded: false,
};

function formatCurrency(amount: number, currencyCode: string, fallback: string): string {
  try {
    return new Intl.NumberFormat(undefined, {
      style: 'currency',
      currency: currencyCode,
    }).format(amount);
  } catch {
    return fallback;
  }
}

// ─── Types ─────────────────────────────────────────────────────────────────────

export interface PremiumState {
  isPremium: boolean;
  loading: boolean;
  // Subscription info
  expirationDate: string | null;
  planId: string | null;
  // Feature access helpers
  limits: typeof FREE_LIMITS | typeof PREMIUM_LIMITS;
  /** Prices in the user's own App Store currency. Falls back to USD until loaded. */
  prices: LocalizedPrices;
  trialEligible: TrialEligibility;
  // Actions
  purchaseMonthly: () => Promise<boolean>;
  purchaseYearly: () => Promise<boolean>;
  purchaseCoins: (productId: string) => Promise<boolean>;
  restorePurchases: () => Promise<boolean>;
  // For development/testing
  togglePremiumDebug: () => Promise<void>;
}

// ─── Hook ──────────────────────────────────────────────────────────────────────

export function usePremium(): PremiumState {
  const [isPremium, setIsPremium] = useState(false);
  const [loading, setLoading] = useState(true);
  const [expirationDate, setExpirationDate] = useState<string | null>(null);
  const [planId, setPlanId] = useState<string | null>(null);
  const [prices, setPrices] = useState<LocalizedPrices>(FALLBACK_PRICES);
  // Whether the store will actually give this person a free trial on each plan.
  // Someone who has had one before is not offered another, and the paywall must
  // not promise "nothing to pay today" to them. Unknown counts as eligible.
  const [trialEligible, setTrialEligible] = useState<TrialEligibility>({ monthly: true, yearly: true });

  // Configure RevenueCat SDK and check existing entitlement on mount
  useEffect(() => {
    track('app_opened');
    try {
      Purchases.configure({ apiKey: REVENUECAT_API_KEY_IOS });
      if (Platform.OS === 'ios') {
        Purchases.enableAdServicesAttributionTokenCollection().catch(() => {});
      }
      Purchases.getCustomerInfo().then((info) => {
        const active = info.entitlements.active[ENTITLEMENT_ID];
        syncTrialReminder(active);
        if (active) {
          setIsPremium(true);
          setExpirationDate(active.expirationDate ?? null);
          setPlanId(active.productIdentifier);
        }
      }).catch(() => {}).finally(() => setLoading(false));
    } catch {
      setLoading(false);
    }
  }, []);

  // Pull real, locale-formatted prices from the store. Best-effort: any failure
  // (offline, sandbox, products not yet approved) simply leaves the USD
  // fallbacks in place rather than blocking the paywall from rendering.
  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const offerings = await Purchases.getOfferings();
        const pkgs = offerings.current?.availablePackages ?? [];
        const monthlyProduct = pkgs.find(p => p.product.identifier === PREMIUM_PLANS.monthly.id)?.product;
        const yearlyProduct = pkgs.find(p => p.product.identifier === PREMIUM_PLANS.yearly.id)?.product;
        if (cancelled || (!monthlyProduct && !yearlyProduct)) return;

        // Currency comes from whichever product we got; both are billed in the
        // same storefront currency so either is valid.
        const currency = yearlyProduct?.currencyCode ?? monthlyProduct?.currencyCode ?? 'USD';

        const next: LocalizedPrices = { ...FALLBACK_PRICES, loaded: true };

        if (monthlyProduct) next.monthly = monthlyProduct.priceString;

        if (yearlyProduct) {
          next.yearly = yearlyProduct.priceString;
          next.yearlyPerMonth = formatCurrency(
            yearlyProduct.price / 12, currency, FALLBACK_PRICES.yearlyPerMonth,
          );
          if (monthlyProduct) {
            const twelveMonths = monthlyProduct.price * 12;
            next.yearlyOriginal = formatCurrency(
              twelveMonths, currency, FALLBACK_PRICES.yearlyOriginal,
            );
            // Only claim a saving when there genuinely is one.
            next.savings = twelveMonths > yearlyProduct.price
              ? `${Math.round((1 - yearlyProduct.price / twelveMonths) * 100)}%`
              : null;
          }
        }

        setPrices(next);
      } catch {
        // Keep the fallbacks.
      }
    })();
    return () => { cancelled = true; };
  }, []);

  useEffect(() => {
    let cancelled = false;
    const ids = [PREMIUM_PLANS.monthly.id, PREMIUM_PLANS.yearly.id];
    Purchases.checkTrialOrIntroductoryPriceEligibility(ids).then((map) => {
      if (cancelled) return;
      const offered = (id: string) => {
        const st = map[id]?.status;
        return st !== INTRO_ELIGIBILITY_STATUS.INTRO_ELIGIBILITY_STATUS_INELIGIBLE
          && st !== INTRO_ELIGIBILITY_STATUS.INTRO_ELIGIBILITY_STATUS_NO_INTRO_OFFER_EXISTS;
      };
      setTrialEligible({ monthly: offered(PREMIUM_PLANS.monthly.id), yearly: offered(PREMIUM_PLANS.yearly.id) });
    }).catch(() => {});
    return () => { cancelled = true; };
  }, []);

  // Dev-only: restore a persisted debug-premium grant so it survives reloads.
  // Applied on top of the RevenueCat check (only ever turns premium ON).
  useEffect(() => {
    if (!__DEV__) return;
    AsyncStorage.getItem(DEBUG_PREMIUM_KEY)
      .then((v) => { if (v === '1') setIsPremium(true); })
      .catch(() => {});
  }, []);

  // Purchase a specific package by identifier
  const purchasePackage = useCallback(async (productId: string): Promise<boolean> => {
    track('purchase_started', { product_id: productId });
    try {
      const offerings = await Purchases.getOfferings();
      const current = offerings.current;
      if (!current) {
        track('purchase_failed', { product_id: productId, reason: 'no_offering' });
        return false;
      }

      const pkg = current.availablePackages.find(
        p => p.product.identifier === productId
      );
      if (!pkg) {
        track('purchase_failed', { product_id: productId, reason: 'no_package' });
        return false;
      }

      const { customerInfo } = await Purchases.purchasePackage(pkg);
      const active = customerInfo.entitlements.active[ENTITLEMENT_ID];
      syncTrialReminder(active);
      if (active) {
        setIsPremium(true);
        setExpirationDate(active.expirationDate ?? null);
        setPlanId(active.productIdentifier);
        track('purchase_succeeded', { product_id: active.productIdentifier });
        return true;
      }
      track('purchase_failed', { product_id: productId, reason: 'no_entitlement' });
      return false;
    } catch (e: any) {
      // User cancelled - not a real error
      if (e?.userCancelled || e?.code === '1') {
        track('purchase_cancelled', { product_id: productId });
      } else {
        track('purchase_failed', { product_id: productId, code: String(e?.code ?? 'unknown') });
        console.error('Purchase failed:', e);
      }
      return false;
    }
  }, []);

  const purchaseMonthly = useCallback(() =>
    purchasePackage(PREMIUM_PLANS.monthly.id), [purchasePackage]);

  const purchaseYearly = useCallback(() =>
    purchasePackage(PREMIUM_PLANS.yearly.id), [purchasePackage]);

  // Purchase a consumable coin pack by its App Store product ID.
  // Consumables don't grant an entitlement - we resolve `true` on a completed
  // (non-cancelled) transaction and the caller credits the coins.
  const purchaseCoins = useCallback(async (productId: string): Promise<boolean> => {
    try {
      // Prefer the product attached to the current offering (already fetched &
      // cached by RevenueCat); fall back to a direct product lookup.
      let storeProduct: any = null;
      try {
        const offerings = await Purchases.getOfferings();
        const pkgs = offerings.current?.availablePackages ?? [];
        const match = pkgs.find(p => p.product.identifier === productId);
        if (match) storeProduct = match.product;
      } catch { /* fall through to direct lookup */ }

      if (!storeProduct) {
        // Coin packs are consumables - must request the NON_SUBSCRIPTION category,
        // otherwise getProducts (which defaults to SUBSCRIPTION) returns nothing.
        const products = await Purchases.getProducts(
          [productId],
          Purchases.PRODUCT_CATEGORY.NON_SUBSCRIPTION,
        );
        if (!products || products.length === 0) return false;
        storeProduct = products[0];
      }

      await Purchases.purchaseStoreProduct(storeProduct);
      return true;
    } catch (e: any) {
      // User cancelled is not a real error
      if (!e?.userCancelled) console.error('Coin purchase failed:', e);
      return false;
    }
  }, []);

  // Restore purchases (required by Apple guidelines)
  const restorePurchases = useCallback(async (): Promise<boolean> => {
    try {
      const info = await Purchases.restorePurchases();
      const active = info.entitlements.active[ENTITLEMENT_ID];
      syncTrialReminder(active);
      if (active) {
        setIsPremium(true);
        setExpirationDate(active.expirationDate ?? null);
        setPlanId(active.productIdentifier);
        return true;
      }
      return false;
    } catch (e) {
      console.error('Restore failed:', e);
      return false;
    }
  }, []);

  // Debug toggle - only use in dev, never call from production UI.
  // Persists the choice so it survives dev-server reloads.
  const togglePremiumDebug = useCallback(async () => {
    setIsPremium(prev => {
      const next = !prev;
      if (__DEV__) AsyncStorage.setItem(DEBUG_PREMIUM_KEY, next ? '1' : '0').catch(() => {});
      return next;
    });
  }, []);

  const limits = isPremium ? PREMIUM_LIMITS : FREE_LIMITS;

  return {
    isPremium,
    loading,
    expirationDate,
    planId,
    limits,
    prices,
    trialEligible,
    purchaseMonthly,
    purchaseYearly,
    purchaseCoins,
    restorePurchases,
    togglePremiumDebug,
  };
}
