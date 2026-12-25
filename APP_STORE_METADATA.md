# Grow Pray — App Store Metadata

## App Store Connect Info

### App Name
**Grow Pray: Salah Tracker**

### Subtitle (30 chars max)
**Prayer Times & Living Garden**

### Keywords (100 chars max, comma-separated)
```
muslim,islam,namaz,fajr,qibla,quran,dhikr,tasbih,dua,adhkar,hadith,reminder,habit,streak
```

### Category
Primary: **Lifestyle**

### Age Rating
**4+** (no objectionable content)

---

## Description

**Short (Promotional Text - 170 chars):**
```
See local prayer times, log your salah and watch a garden grow. No account or ads. Start free on iPhone.
```

**Full Description:**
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

---

## Version Info

**Version:** 1.0.0
**Build:** set by EAS (autoIncrement) - do not hand-edit

**What's New (Release Notes):**
```
• New: Hayd Days. Sisters can pause for their period. Streaks are held, prayer reminders stop until the days end, and your garden does not fade.
• New: log a prayer you made up later.
• New day and night skies for your garden.
• Four more hadith in the Hadith tab.
• Isha logged after midnight now counts for the right day, and your day starts again at Fajr.
• Changing city no longer clears the prayers you have logged.
• Streak freezes now protect your XP bonus too.
• Prayer times are steadier when you are offline.
• Your garden is now part of your iPhone backup, so it can move to a new iPhone with you.

JazakAllahu khairan for using Grow Pray. If something is not right, write to support@growpray.com.
```

---

## Screenshots

Each image is a short caption above a REAL, unedited screenshot in a phone
frame, built by `scripts/store_marketing_screenshots.py` (captions live in that
file). Build 23 was rejected because the old images were redrawn mockups with
no real app screens (2.3.3) and used the word "free" (2.3.7). Captions are fine;
the real UI must be the main element. Never use "free", "trial", "discount" or
a price in a caption, and never capture the paywall or the coin shop.

Capture on the phone (side + volume up), name them 01..08 in this order, then (output goes to Upload-6.9in, -6.5in, -6.3in and -6.1in):
`python scripts/store_marketing_screenshots.py <folder> <out folder>`

1. Garden, daytime, with the prayer bar visible
2. Garden at night
3. Logging a prayer (prayer bar mid-day, one or two prayers ticked)
4. Challenges tab
5. Qur'an reader with a surah open
6. Hadith reader with a hadith open
7. Qibla compass
8. Dhikr counter

---

## App Store Connect — Subscription Configuration

### Monthly Plan
- **Reference Name:** Grow Pray Premium Monthly
- **Product ID:** `growpray_premium_monthly`
- **Price:** $6.99/month
- **Free Trial:** 14 days
- **Description:** Garden up to 21×21, premium trees, prayer insights

### Yearly Plan
- **Reference Name:** Grow Pray Premium Yearly
- **Product ID:** `growpray_premium_yearly`
- **Price:** $44.99/year ($3.75/month — 46% savings)
- **Free Trial:** 14 days
- **Description:** All premium features at 46% savings. Best value!

### Subscription Group
- **Name:** Grow Pray Premium
- **Localization:** English (US)

---

## IAP Coin Packages

| Reference Name | Product ID | Price | Coins |
|---|---|---|---|
| Handful of Coins | `growpray_coins_500` | $0.99 | 500 |
| Pouch of Coins | `growpray_coins_1500` | $2.99 | 1,500 |
| Chest of Coins | `growpray_coins_5000` | $7.99 | 5,000 |
| Treasury | `growpray_coins_12000` | $14.99 | 12,000 |

---

## Review Notes (for Apple reviewer)

```
This app helps Muslims track their 5 daily prayers by gamifying the experience
with a virtual garden. Trees grow when prayers are completed on time.

To test:
1. Allow location access (needed for prayer time calculation)
2. Tap any prayer button to mark it complete
3. Observe trees growing in the garden
4. Visit the Shop to see purchasable items

Subscription: The app offers a premium subscription ($6.99/month or $44.99/year)
with a 14-day free trial. Premium unlocks a garden up to 21×21, 2× base coins per prayer,
and exclusive tree varieties (Golden Tree and Ancient Cedar).

No login required. Prayer data is stored on the device and in the user's own iPhone backup. We never receive it.
```

---

## Privacy Policy URL
`https://growpray.com/privacy-policy.html`

## Support URL
`https://growpray.com/support.html`

## Marketing URL (optional)
`https://growpray.com`
