import { Platform } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';

// ─── Anonymous funnel analytics (PostHog EU Cloud) ────────────────────────────
//
// Strictly anonymous product-interaction events ONLY (onboarding step views,
// permission outcomes, paywall views, and purchase outcomes).
//
// HARD PRIVACY RULES:
// - Uses a random per-install ID stored locally; never linked to identity.
// - NEVER pass user names, locations, prayer logs, or quiz answers here.
// - Silent no-op when no project key is set or in __DEV__ builds.
// - Fire-and-forget: network failures are swallowed so analytics can never
//   slow down or crash the app.

const ANON_ID_KEY = '@GrowPray:anonAnalyticsId';

// PostHog EU Cloud public write-only project token (safe for client apps).
// Override with EXPO_PUBLIC_POSTHOG_KEY in EAS / local builds if needed.
const POSTHOG_PROJECT_API_KEY = 'phc_s2TJouHKUh4FNuLVA9gq3E7jawVB9DKEaZnrxBCuxnze';
const POSTHOG_HOST = 'https://eu.i.posthog.com';

export type AnalyticsProps = Record<string, string | number | boolean | null>;

let cachedDistinctId: string | null = null;
let loadingIdPromise: Promise<string> | null = null;

function generateAnonId(): string {
  const seg = () => Math.floor((1 + Math.random()) * 0x10000).toString(16).slice(1);
  return `${seg()}${seg()}-${seg()}-4${seg().slice(1)}-${seg()}-${seg()}${seg()}${seg()}`;
}

async function getDistinctId(): Promise<string> {
  if (cachedDistinctId) return cachedDistinctId;
  if (!loadingIdPromise) {
    loadingIdPromise = (async () => {
      try {
        const existing = await AsyncStorage.getItem(ANON_ID_KEY);
        if (existing) {
          cachedDistinctId = existing;
          return existing;
        }
        const created = generateAnonId();
        cachedDistinctId = created;
        await AsyncStorage.setItem(ANON_ID_KEY, created).catch(() => {});
        return created;
      } catch {
        const fallback = generateAnonId();
        cachedDistinctId = fallback;
        return fallback;
      }
    })();
  }
  return loadingIdPromise;
}

function getApiKey(): string {
  return (process.env.EXPO_PUBLIC_POSTHOG_KEY || POSTHOG_PROJECT_API_KEY).trim();
}

export function track(event: string, properties: AnalyticsProps = {}): void {
  if (typeof __DEV__ !== 'undefined' && __DEV__) return;
  const apiKey = getApiKey();
  if (!apiKey) return;

  void (async () => {
    try {
      const distinctId = await getDistinctId();
      await fetch(`${POSTHOG_HOST}/capture/`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          api_key: apiKey,
          event,
          distinct_id: distinctId,
          properties: {
            ...properties,
            $os: Platform.OS,
            $os_version: String(Platform.Version),
            $lib: 'growpray-fetch',
            // PostHog otherwise looks up a city/country from the request's IP.
            // The privacy policy promises no location, so switch that off.
            $geoip_disable: true,
          },
          timestamp: new Date().toISOString(),
        }),
      });
    } catch {
      // Offline or transient failure - ignore silently.
    }
  })();
}
