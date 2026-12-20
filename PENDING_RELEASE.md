# Release 1.0.1

**Where it stands (2026-12-20):** finished and checked on this computer. Not yet
built, tested on an iPhone or sent to Apple. It is on the branch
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
- [ ] Close the app fully, turn on Aeroplane Mode, open it. The prayer times match what they were before. Turn it off again.

**Overnight (the most important one)**

- [ ] Leave Isha until after midnight, then log it. It stays ticked, and no streak is lost.
- [ ] Close and reopen before Fajr. Nothing changes and the XP bonus is the same.
- [ ] Open after Fajr. All five are clear for the new day and your streaks are kept.
- [ ] In History, that Isha is under the day before, not the new day.
- [ ] The new day's reminders arrive.

**Period Mode (takes a day)**

- [ ] Settings, About You, Sister, Period Mode, 1 day. No prayer reminders arrive.
- [ ] Do not open the app until it ends. A notice says "Your reminders are back", and the next prayer reminder arrives.
- [ ] Open it. Streaks are unchanged.

## 3. Submit in App Store Connect

- [ ] Open Grow Pray, add a new iOS version, and call it **1.0.1**.
- [ ] Paste What's New, the promotional text and the description from `ASC_PASTE_SHEET.md`.
- [ ] Choose the new build (number 25 or higher; 24 failed and never reached Apple).
- [ ] Age rating, two new questions. Sharing real-world location with other people: **No**. Dating and relationships: **No**.
- [ ] App Privacy: check the answers against the App Privacy part of `ASC_PASTE_SHEET.md`. It is a legal statement, so the account holder confirms it.
- [ ] Optional: add new screenshots showing the new skies.
- [ ] Choose to release it **manually**, so the website can change at the same moment.
- [ ] Submit for review.

## 4. When Apple approves it

- [ ] Release it.
- [ ] Merge this branch into `master` and push. That updates growpray.com, the support page and the privacy policy. They describe Period Mode, so not before. Set the privacy policy's effective date to that day.
- [ ] Posts `p07` and `p14` can go out. They were waiting for Period Mode.

## Decision left open

**A new phone starts with an empty garden.** The app's data is not part of the
iPhone's iCloud backup. It can be, with one setting that needs a new build. The
catch is that prayer history and Period Mode dates would then be in the person's
own iCloud backup, so the support page and privacy policy would have to say so.
Left as it is for now.
