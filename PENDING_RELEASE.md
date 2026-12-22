# Release 1.0.1

**Where it stands (2026-12-20):** finished and checked on this computer. Being
tested through TestFlight. Not yet submitted to the App Store. It is on the branch
`fix/prayer-record-reliability`, which also holds the matching website pages.

It must be a new build, not an over-the-air update, because the rating prompt
needs a new native module.

**Deadline:** the two age rating questions must be answered by **15 January 2027**.
Apple only lets you answer them while a new version is open, so this one is the chance.

## 1. Build and send to TestFlight

```powershell
npx eas-cli@latest build --platform ios --profile production --auto-submit
```

This does not put anything on the App Store. It only puts it in TestFlight.

## 2. Test on the iPhone

Install it from the TestFlight app over the top of the normal app. Do not delete
the old app first, or the garden goes with it.

**Straight away**

- [ ] Open it. Your garden, coins, streaks and today's ticked prayers are all still there.
- [ ] Settings, at the bottom: the version says **1.0.1**.
- [ ] Look at the sky in the day and after Maghrib. Both should look sharp.
- [ ] Log a prayer. Then in Settings change to a nearby city. The prayer is still ticked. Change it back.
- [ ] iPhone Settings, your name, iCloud, iCloud Backup. Back up now, then check Grow Pray is in the list of apps.
- [ ] Close the app fully, turn on Aeroplane Mode, open it. The prayer times match what they were before. Turn it off again.

**Switching between tabs**

- [ ] Go from the garden to Shop, Challenges, History, Dhikr and Settings, and back to the garden after each. The garden never shows through a page as it opens, and coming back the garden, top bar and prayer bar are all there at once.
- [ ] Close the app fully, open it, and tap a tab straight away, before the pages have been built. It still opens cleanly.
- [ ] Shop: open a Premium tree with View growth and tap Unlock with Premium. The tree card closes, then the Premium page opens. Close it: you are still in the Shop.
- [ ] Dhikr: open Qur'an & Hadith and tap a locked heart. The reader closes, then the Premium page opens over Dhikr.

**The new Settings page**

- [ ] Close the app fully and open it. Wait a few seconds, then tap the Settings cog. The page goes straight to navy and its contents fade in, with no flash of the garden. Go back and open it a few more times: the same each time.
- [ ] Grow Pray Premium is a solid card with the trees standing on it, and the back arrow sits in a circle. Tap the card: the Premium page opens.
- [ ] The three trees sway and each drops its own leaves. The page is the same solid navy by day and by night.
- [ ] Tap Asr time. A small dark menu opens. Choose Hanafi, check the Asr time moves later, then change it back.
- [ ] Tap Location. A sheet slides up. Search for a city, choose it, and the row shows its name. Swipe the sheet down to close it.
- [ ] In the Location sheet, search for Cairo and choose it. It is refused, with a message that its clock is 2 hours ahead of your phone's. Then choose a city in the UK: it works.
- [ ] Swipe in from the left edge to go back to the garden. The back button does the same.
- [ ] iPhone Settings, Accessibility, Motion, Reduce Motion on. The trees stand still and no leaves fall. Turn it off again.

**Celebration screens (these come with real use, over days)**

- [ ] Log your fifth prayer of the day. After the coins appear, "A perfect day" fills the screen: the five prayers light up one by one and the perfect-days bar moves on. Tap Alhamdulillah.
- [ ] On the 7th perfect day in a row, "Your bonus went up" floods the screen gold instead, showing 1.25x.
- [ ] When any prayer reaches a 7 day streak, the fire screen shows the count rolling to 7 and +50 coins.
- [ ] When a tree finishes growing (about a week after planting), "Your oak has flourished" (or whichever tree) shows it growing on a tile.
- [ ] Miss a prayer while you have a streak freeze. Next morning, "Your streaks are safe" shows instead of the old small banner.
- [ ] On Saturday or later, the first time you open the app, "Your week" shows last Saturday to Friday. Share my week opens the share sheet with a picture of it.
- [ ] After a whole day without opening the app, "Welcome back" greets you with your next prayer.
- [ ] Each screen's button only works once it has appeared, and only one screen shows at a time.
- [ ] With Reduce Motion on, the screens open already finished, with nothing moving.
- [ ] In the daytime the screens show the blue sky behind them; after sunset, the starry sky.

**The new paywall**

- [ ] Settings, Grow Pray Premium. The paywall shows the three trees on the hill with fireflies twinkling, then the three things you get, then Today, Day 12 and Day 14.
- [ ] Day 14 says "Cancel any time before" a date 14 days from today.
- [ ] Tap Monthly: the line under the button changes to the monthly price. Tap Yearly again.
- [ ] The cross at the top right closes it. Restore purchases, Terms and Privacy all work.
- [ ] Try to plant a Premium tree: the paywall opens with one line saying why.
- [ ] (Only if you start a trial on a test account) Two days before it ends, a reminder notification arrives.

**Overnight (the most important one)**

- [ ] Leave Isha until after midnight, then log it. It stays ticked, and no streak is lost.
- [ ] Close and reopen before Fajr. Nothing changes and the XP bonus is the same.
- [ ] Open after Fajr. All five are clear for the new day and your streaks are kept.
- [ ] In History, that Isha is under the day before, not the new day.
- [ ] The new day's reminders arrive.

**Period Mode (takes a day)**

- [ ] Settings, I am a, Sister, then Period Mode, 1 day. No prayer reminders arrive.
- [ ] Do not open the app until it ends. A notice says "Your reminders are back", and the next prayer reminder arrives.
- [ ] Open it. Streaks are unchanged.

## 3. Submit in App Store Connect

- [ ] Open Grow Pray, add a new iOS version, and call it **1.0.1**.
- [ ] Paste What's New, the promotional text and the description from `ASC_PASTE_SHEET.md`.
- [ ] Choose the new build (number 28 or higher; in 27 the Settings page lost its Premium card).
- [ ] Age rating, two new questions. Sharing real-world location with other people: **No**. Dating and relationships: **No**.
- [ ] App Privacy: check the answers against the App Privacy part of `ASC_PASTE_SHEET.md`. It is a legal statement, so the account holder confirms it.
- [ ] Optional: add new screenshots showing the new skies.
- [ ] Choose to release it **manually**, so the website can change at the same moment.
- [ ] Submit for review.

## 4. When Apple approves it

- [ ] Release it.
- [ ] Merge this branch into `master` and push. That updates growpray.com, the support page and the privacy policy. They describe Period Mode, so not before. Set the privacy policy's effective date to that day.
- [ ] Posts `p07` and `p14` can go out. They were waiting for Period Mode.

## iCloud backup

The owner chose on 2026-12-20 to include the app's data in the iPhone's own
backup, so a garden can move to a new phone. It costs nothing and we cannot see
it. The setting is `RCTAsyncStorageExcludeFromBackup: false` in `app.json`. The
website, support page, privacy policy and in-app wording match it.

Apple's App Privacy answers should not need changing for this, because they cover
data we or our partners can access.
