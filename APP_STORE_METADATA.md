# Grow Pray — App Store Metadata

## App Store Connect Info

### App Name
**Grow Pray: Salah Tracker**

### Subtitle (30 chars max)
**Prayer Times & Living Garden**

### Keywords (100 chars max, comma-separated)
```
muslim,islam,namaz,fajr,qibla,quran,dhikr,tasbih,dua,adhkar,hadith,reminder,habit,streak,hayd
```

### Category
Primary: **Lifestyle**

### Age Rating
**4+** (no objectionable content)

---

## Description

**Short (Promotional Text - 170 chars):**
```
Mark each salah and watch your garden grow. Now with a new look, new sounds, and more accurate Fajr and Isha times in many countries. No ads. No account.
```

**Full Description:**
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
