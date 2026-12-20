import React, { useEffect, useState } from 'react';
import { View, Text, Image, Modal } from 'react-native';
import * as Haptics from 'expo-haptics';
import { PREMIUM_PLANS, type LocalizedPrices, type TrialEligibility } from '../hooks/usePremium';
import { track } from '../hooks/analytics';
import { FONTS } from '../theme/typography';
import { PremiumOffer } from './PremiumOffer';

const ICON_SPARKLE = require('../assets/Garden Assets/Icons/Icon_Sparkle.png');

interface PaywallModalProps {
  visible: boolean;
  onClose: () => void;
  onPurchaseMonthly: () => Promise<boolean>;
  onPurchaseYearly: () => Promise<boolean>;
  onRestore: () => Promise<boolean>;
  triggerReason?: 'garden_limit' | 'premium_tree' | 'settings' | 'insights' | 'dhikr_library' | 'reflection_archive' | 'general';
  /** Store prices in the user's own currency; falls back to the USD constants. */
  prices?: LocalizedPrices;
  /** Whether the store offers this person a free trial on each plan. */
  trialEligible?: TrialEligibility;
}

const TRIGGER_MESSAGES: Record<string, { title: string; subtitle: string }> = {
  garden_limit: {
    title: 'Garden Full!',
    subtitle: 'Your garden is full. Premium lets it keep growing.',
  },
  premium_tree: {
    title: 'Premium Tree',
    subtitle: 'This is one of the Premium trees.',
  },
  settings: {
    title: 'Go Premium',
    subtitle: 'Unlock the full Grow Pray experience',
  },
  insights: {
    title: 'Unlock Insights',
    subtitle: 'See your prayer patterns and how they change over time.',
  },
  // These two used to promise things that are actually free (the whole adhkar
  // library, and reading/browsing reflections). Only the counting and saving
  // features are gated - see COMPARISON_ROWS above.
  dhikr_library: {
    title: 'Custom Dhikr',
    subtitle: 'Set your own dhikr targets and build a dhikr streak.',
  },
  reflection_archive: {
    title: 'Save & Annotate',
    subtitle: 'Keep the verses that move you, with your own notes.',
  },
  general: {
    title: 'Upgrade to Premium',
    subtitle: 'Unlock the full Grow Pray experience',
  },
};

export function PaywallModal({
  visible,
  onClose,
  onPurchaseMonthly,
  onPurchaseYearly,
  onRestore,
  triggerReason = 'general',
  prices: pricesProp,
  trialEligible,
}: PaywallModalProps) {
  const prices: LocalizedPrices = pricesProp ?? {
    monthly: PREMIUM_PLANS.monthly.price,
    yearly: PREMIUM_PLANS.yearly.price,
    yearlyPerMonth: PREMIUM_PLANS.yearly.monthlyEquivalent,
    yearlyOriginal: PREMIUM_PLANS.yearly.originalPrice,
    savings: PREMIUM_PLANS.yearly.savings,
    loaded: false,
  };
  const [selectedPlan, setSelectedPlan] = useState<'monthly' | 'yearly'>('yearly');
  const [purchasing, setPurchasing] = useState(false);
  const [restoring, setRestoring] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState(false);

  useEffect(() => {
    if (visible) {
      track('paywall_viewed', { source: triggerReason });
    }
  }, [visible, triggerReason]);

  const message = TRIGGER_MESSAGES[triggerReason] || TRIGGER_MESSAGES.general;

  const handlePurchase = async () => {
    if (purchasing) return;
    setPurchasing(true);
    setError(null);
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);

    try {
      const result = selectedPlan === 'yearly'
        ? await onPurchaseYearly()
        : await onPurchaseMonthly();

      if (result) {
        setSuccess(true);
        Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
        // Auto-close after celebration
        setTimeout(() => {
          onClose();
          // Reset success state after modal is hidden to avoid ghost modal
          setTimeout(() => setSuccess(false), 300);
        }, 2000);
      } else {
        setError('Purchase could not be completed. Please try again.');
      }
    } catch (e) {
      setError('Something went wrong. Please try again.');
    } finally {
      setPurchasing(false);
    }
  };

  const handleRestore = async () => {
    if (restoring) return;
    setRestoring(true);
    setError(null);

    try {
      const result = await onRestore();
      if (result) {
        setSuccess(true);
        Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
        setTimeout(() => {
          onClose();
          setTimeout(() => setSuccess(false), 300);
        }, 2000);
      } else {
        setError('No active subscription found.');
      }
    } catch (e) {
      setError('Could not restore purchases. Please try again.');
    } finally {
      setRestoring(false);
    }
  };

  // Single Modal to avoid React Native ghost modal bug:
  // Using one Modal and switching content inside prevents the native modal layer
  // from getting stuck when swapping between two different Modal components.
  return (
    <Modal
      visible={visible}
      transparent
      animationType={success ? 'fade' : 'slide'}
      onRequestClose={success ? undefined : onClose}
    >
      {success ? (
        <View style={{
          flex: 1,
          backgroundColor: 'rgba(0, 0, 0, 0.8)',
          justifyContent: 'center',
          alignItems: 'center',
          padding: 32,
        }}>
          <View style={{
            backgroundColor: '#0f1526',
            borderRadius: 28,
            padding: 40,
            alignItems: 'center',
            width: '100%',
            maxWidth: 340,
          }}>
            <Image source={ICON_SPARKLE} style={{ width: 60, height: 60, marginBottom: 16 }} resizeMode="contain" />
            <Text style={{ fontSize: 24, fontWeight: '800', color: '#e8a87c', marginBottom: 8, textAlign: 'center', width: '100%', fontFamily: FONTS.display }}>
              Welcome to Premium!
            </Text>
            <Text style={{ fontSize: 15, color: '#e8e0d6', textAlign: 'center', lineHeight: 22 }}>
              All premium features are now unlocked.
            </Text>
          </View>
        </View>
      ) : (
        <PremiumOffer
          variant="screen"
          source={triggerReason}
          prices={prices}
          trialEligible={trialEligible}
          plan={selectedPlan}
          onPlan={setSelectedPlan}
          onStart={handlePurchase}
          purchasing={purchasing}
          onRestore={handleRestore}
          restoring={restoring}
          error={error}
          // Opened by something the user tried: say what, in one line. From
          // Settings or anywhere general, the title says enough on its own.
          context={triggerReason === 'general' || triggerReason === 'settings' ? undefined : message.subtitle}
          onClose={onClose}
        />
      )}
    </Modal>
  );
}
