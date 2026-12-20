// Asks for an App Store rating right after a moment the user celebrated.
// The rules for *when* live in lib/reviewPrompt.ts (unit tested); this hook only
// loads/saves that state and makes the native call.

import { useCallback, useEffect, useRef } from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';
import {
  parseReviewState,
  recordAsk,
  shouldAskForReview,
  type ReviewMoment,
  type ReviewPromptState,
} from '../lib/reviewPrompt';
import { track } from './analytics';

type StoreReviewModule = {
  isAvailableAsync: () => Promise<boolean>;
  hasAction: () => Promise<boolean>;
  requestReview: () => Promise<void>;
};

// Lazy-load expo-store-review inside try/catch so an OTA update delivered to an
// older 1.0.0 binary (built before expo-store-review was added) never throws
// requireNativeModule('ExpoStoreReview') at launch.
function getStoreReview(): StoreReviewModule | null {
  try {
    return require('expo-store-review') as StoreReviewModule;
  } catch {
    return null;
  }
}

// Not part of "Reset progress": it isn't progress, and clearing it would only
// let us re-ask someone who has already been asked.
const REVIEW_PROMPT_KEY = '@GrowPray:reviewPrompt';

// Let the celebration finish before the system sheet slides up over it.
const ASK_DELAY_MS = 900;

export function useReviewPrompt() {
  const state = useRef<ReviewPromptState | null>(null);
  const pending = useRef(false);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const loaded = parseReviewState(await AsyncStorage.getItem(REVIEW_PROMPT_KEY));
        if (loaded.firstSeenAt === null) {
          loaded.firstSeenAt = Date.now();
          await AsyncStorage.setItem(REVIEW_PROMPT_KEY, JSON.stringify(loaded));
        }
        if (!cancelled) state.current = loaded;
      } catch {
        // Storage trouble just means we don't ask this session.
      }
    })();
    return () => { cancelled = true; };
  }, []);

  const onHappyMoment = useCallback((moment: ReviewMoment) => {
    const current = state.current;
    if (!current || pending.current) return;
    const now = Date.now();
    if (!shouldAskForReview(current, moment, now)) return;
    pending.current = true;
    setTimeout(async () => {
      try {
        const StoreReview = getStoreReview();
        if (!StoreReview) return;
        if (!(await StoreReview.isAvailableAsync()) || !(await StoreReview.hasAction())) return;
        const next = recordAsk(current, now);
        state.current = next;
        await AsyncStorage.setItem(REVIEW_PROMPT_KEY, JSON.stringify(next));
        // Not which moment: one of them is only reached by answering "I prayed".
        track('review_prompt_requested');
        await StoreReview.requestReview();
      } catch {
        // Never let a rating prompt break the app.
      } finally {
        pending.current = false;
      }
    }, ASK_DELAY_MS);
  }, []);

  return { onHappyMoment };
}
