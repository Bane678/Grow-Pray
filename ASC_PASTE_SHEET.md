# 🍎 App Store Connect — Paste-Ready Sheet

> **🟢 The app is live** (https://apps.apple.com/app/id6762623534) since 2026-11-23.
> Everything below has been entered and approved. What App Store Connect actually
> holds wins over this sheet.
> Keep this sheet only as a reference for future listing edits.

Everything you type into App Store Connect, ready to copy. Work top to bottom.
URLs are the live growpray.com ones (already verified loading over HTTPS).

> ⚠️ This sheet duplicates the listing copy held in `APP_STORE_METADATA.md`.
> The two drifted once already: this one went on advertising a Ramadan Mode
> that does not exist, a configurable grace period that was never built, an
> 11×11 garden cap, and a 7-day trial, months after those were corrected in the
> other file. **Change both, or change neither.** Every claim here should be
> checkable against the code before it goes to Apple.

Sign in: https://appstoreconnect.apple.com → **Apps** → **Grow Pray**.

---

# PART 1 — In-App Purchases (Monetization tab)

Go to **Monetization**. Goal: all 6 products show **"Ready to Submit"**. A product reaches
that state once it has a **price** + a saved **English (U.S.) localization** (display name +
description). The **Product IDs must match EXACTLY** — the app looks for these literal
strings, so a typo means purchases silently fail.

> First check if any already exist. Only create the ones that are missing.

## Subscriptions → group **"Grow Pray Premium"**
If the group doesn't exist: **Subscriptions → Create** → Group name `Grow Pray Premium`.

### Monthly
| Field | Value |
|---|---|
| Reference Name | `Grow Pray Premium Monthly` |
| Product ID | `growpray_premium_monthly` |
| Duration | 1 Month |
| Price | **$6.99** |
| Free Trial | 14 Days (Introductory Offer → Free → 2 weeks) |
| Display Name (en-US) | `Premium Monthly` |
| Description (en-US) | `Garden up to 21×21, premium trees, prayer insights` |

### Yearly
| Field | Value |
|---|---|
| Reference Name | `Grow Pray Premium Yearly` |
| Product ID | `growpray_premium_yearly` |
| Duration | 1 Year |
| Price | **$44.99** |
| Free Trial | 14 Days (Introductory Offer → Free → 2 weeks) |
| Display Name (en-US) | `Premium Yearly` |
| Description (en-US) | `All premium features — 46% savings vs monthly. Best value!` |

## In-App Purchases → all **Consumable**
**In-App Purchases → +** for each:

| Reference Name | Product ID | Type | Price | Display Name (en-US) | Description (en-US) |
|---|---|---|---|---|---|
| Handful of Coins | `growpray_coins_500` | Consumable | $0.99 | `500 Coins` | `500 coins for your garden` |
| Pouch of Coins | `growpray_coins_1500` | Consumable | $2.99 | `1,500 Coins` | `1,500 coins for your garden` |
| Chest of Coins | `growpray_coins_5000` | Consumable | $7.99 | `5,000 Coins` | `5,000 coins for your garden` |
| Treasury | `growpray_coins_12000` | Consumable | $14.99 | `12,000 Coins` | `12,000 coins for your garden` |

> Each consumable also needs a **review screenshot** before it can be submitted with the
> app. You can use the Shop screenshot for all four. (App Store Connect requires one image
> per IAP in the "Review Information" area.)

**→ After this, tell me which products (if any) are stuck in "Missing Metadata" and why.**

---

# PART 2 — App Store listing (App Store tab → 1.0 Prepare for Submission)

## App Information
| Field | Value |
|---|---|
| Name | `Grow Pray: Salah Tracker` |
| Subtitle | `Prayer Times & Living Garden` |
| Primary Category | Lifestyle |
| Privacy Policy URL | `https://growpray.com/privacy-policy.html` |

## Pricing & Availability
- Price: **Free** (the app is free; revenue is via IAP/subscription).

## Version 1.0.1 — Promotional Text
```
Mark each salah and watch your garden grow. Now with a new look, new sounds, and more accurate Fajr and Isha times in many countries. No ads. No account.
```

## Version 1.0.1 — Description
```
Grow a garden through prayer.

Mark each salah and your garden grows with you. Miss a few days and it starts to decay, until your prayers bring it back.

PRAYER TIMES AND REMINDERS
• Fajr, Dhuhr, Asr, Maghrib and Isha for where you are
• Worked out from the sun's position, using the calculation method for your country
• Standard or Hanafi Asr
• A reminder when each prayer begins, and another before its time ends

YOUR GARDEN
• Start with one sapling and bare earth
• Earn XP and coins for every prayer you mark on time
• Choose trees and watch each one grow through 4 stages
• A sky that follows your day, from sunrise to a night full of stars

STREAKS
• A separate streak for each of the five prayers
• A calendar that turns greener with every prayer
• Streak freezes for the days you slip
• Daily and weekly challenges
• Hayd Days for sisters on their period: streaks held, reminders paused, garden safe

QUR'AN, DUAS AND DHIKR
• The full Qur'an in Arabic and English
• Selected hadith from Imam al-Nawawi's Forty
• Duas and adhkar for morning, evening, after salah, before sleep and travel
• A tasbih counter and a Qibla compass

PRIVATE BY DESIGN
• No ads and no account
• Your prayer history stays on your iPhone and in your own iPhone backup

PREMIUM (OPTIONAL)
• A garden up to 21×21 (free gardens go up to 7×7)
• Golden and Cedar trees
• 3 streak freezes every month
• Prayer insights and trends
• Saved verses with your own notes
• Custom dhikr targets and dhikr streaks
• Two-week free trial on the monthly and yearly plans
```

## Version 1.0.1 — Keywords
```
muslim,islam,namaz,fajr,qibla,quran,dhikr,tasbih,dua,adhkar,hadith,reminder,habit,streak,hayd
```

## Version 1.0.1 — Support URL & Marketing URL
| Field | Value |
|---|---|
| Support URL | `https://growpray.com/support.html` |
| Marketing URL (optional) | `https://growpray.com` |

## Version 1.0.1 — What's New in This Version
```
Our biggest update yet.

YOUR GARDEN
• New art for every tree, the ground and the sky, by day and by night.
• Your garden now needs you. Go more than a day without marking a prayer and it starts to decay from the outside in. Every prayer brings some of it back.
• Turn your garden with two fingers.
• New sounds, which you can switch off in Settings.

PRAYER TIMES
• More accurate Fajr and Isha in many places, including Scotland, Ireland, northern Europe, western Canada, Kazakhstan and Indonesia. Your times may change.
• Isha marked after midnight now counts for the right day.
• Times stay steady when you are offline.

ALSO NEW
• Hayd Days, for sisters on their period. Streaks are held, prayer reminders stop and the garden does not decay.
• Log a prayer you made up later.
• New Challenges, Shop, History, Read and Settings pages.
• A look back at your week, and new screens for streaks and perfect days.
• Four more hadith.
• Your garden is now part of your iPhone backup, so it can move to a new iPhone with you.

JazakAllahu khairan for using Grow Pray. If something is not right, write to support@growpray.com.
```

## App Review Information → Notes
```
This app helps Muslims track their 5 daily prayers by growing a virtual pixel-art garden.
Trees grow when prayers are completed on time.

To test the app:
1. Allow location access — used only to calculate prayer times on-device
2. Tap any prayer button to mark it complete and watch the tree grow
3. Visit the Shop (bag icon) to see purchasable trees and items

Subscription: $6.99/month or $44.99/year with a 14-day free trial.
Premium unlocks a garden up to 21×21, 2× base coins per prayer, and exclusive trees.

No login required. Prayer data is stored on the device and in the user's own iPhone backup. We never receive it. No ads.
```
- **Sign-in required?** → **No** (leave the demo account username/password blank).
- **Contact info:** first/last name + phone + email (use `support@growpray.com`).

## Age Rating
- Complete the questionnaire choosing "None" for all content types → results in **4+**.

## App Privacy (the "Data Collection" section)
- Do **not** answer "Data Not Collected". Prayer history and the garden are on the phone and in
  the person's own iPhone backup, where we cannot read them, so they are not data we collect. But
  the app sends anonymous usage events to PostHog (`hooks/analytics.ts`) and purchase data to
  RevenueCat (`hooks/usePremium.ts`).
- Check that the live answers cover at least **Product Interaction** and **Purchase History**,
  plus the random install identifier each service uses. None of it is used for tracking, and none
  of it is linked to a name or account.
- With automatic location, coordinates go to Apple's geocoder to find the country. They are not
  sent to us or to PostHog.
- This is a legal declaration, so the account holder should confirm each answer against
  `privacy-policy.html` before saving.

## Build
- Under **Build**, click **+** and attach **Build #10** (once it's finished processing in
  TestFlight). If it's not there yet, wait for processing.

---

# PART 3 — Final submit
When IAPs are "Ready to Submit", all listing fields are filled, both screenshot sets are
uploaded, age rating is 4+, and Build #10 is attached:
- Click **Add for Review / Submit for Review** (top right).
- The 6 IAPs can be submitted **with** this app version — make sure they're selected/attached
  to the version so they review together (first-time IAPs must ship with a build).

Apple typically reviews in 1–3 days.
