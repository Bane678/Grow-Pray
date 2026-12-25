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

## Version 1.0 — Promotional Text
```
See local prayer times, log your salah and watch a garden grow. No account or ads. Start free on iPhone.
```

## Version 1.0 — Description
```
Grow Pray shows your local prayer times, lets you log each salah, and grows a pixel-art garden as you keep going.

🌿 PRAYER TRACKING
• Log all 5 daily prayers (Fajr, Dhuhr, Asr, Maghrib, Isha)
• Prayer times for where you are, calculated on your iPhone
• Standard or Hanafi Asr
• Reminders when a prayer begins and before its time ends

🌳 GROW YOUR GARDEN
• Start with a 5×5 garden and expand it as you keep praying
• Earn XP and coins for every prayer you log on time
• Plant trees from the Garden Shop
• Watch each tree grow through 4 stages

🔥 STREAKS & CHALLENGES
• A separate streak for each of the 5 prayers
• Daily and weekly challenges that earn coins
• An XP multiplier that builds with each run of complete days
• Coin bonuses at 7, 30 and 100 day streaks
• Streak freezes, used automatically if you miss a prayer
• Hayd Days for sisters: streaks held, reminders paused, garden kept

🧭 WORSHIP TOOLS
• Qibla compass
• The full Qur'an in Arabic and English
• Selected hadith from Imam al-Nawawi's Forty
• Digital tasbih counter for your dhikr
• Duas and adhkar: after salah, morning, evening, before sleep, and travel
• A daily ayah or hadith to reflect on

💎 PREMIUM (OPTIONAL)
• A garden up to 21×21 (free gardens go up to 7×7)
• Golden and Cedar trees
• 3 streak freezes every month
• Prayer insights and trends
• Save verses and add your own notes
• Custom dhikr targets and dhikr streaks
• Two-week free trial on both the monthly and yearly plans

No account. No ads. Your prayer history is stored on your iPhone.
```

## Version 1.0 — Keywords
```
muslim,islam,namaz,fajr,qibla,quran,dhikr,tasbih,dua,adhkar,hadith,reminder,habit,streak
```

## Version 1.0 — Support URL & Marketing URL
| Field | Value |
|---|---|
| Support URL | `https://growpray.com/support.html` |
| Marketing URL (optional) | `https://growpray.com` |

## Version 1.0.1 — What's New in This Version
```
• New: Hayd Days. Sisters can pause for their period. Streaks are held, prayer reminders stop until the days end, and your garden does not fade.
• New: log a prayer you made up later.
• New day and night skies for your garden.
• Four more hadith in the Hadith tab.
• A simpler Settings page.
• Isha logged after midnight now counts for the right day, and your day starts again at Fajr.
• Changing city no longer clears the prayers you have logged.
• Streak freezes now protect your XP bonus too.
• Prayer times are steadier when you are offline.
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
