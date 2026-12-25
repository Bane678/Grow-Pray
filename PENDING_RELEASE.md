# Release 1.0.1

**Where it stands (2026-12-25):** build 33 was started this afternoon and goes to TestFlight
by itself when it finishes. It holds everything in build 32 plus the ten new sounds, the
garden's background sound on by default, Hayd Days, easier to read prayer times by day, and
Fajr and Isha worked out from the sun's angle in more countries. Not yet submitted to the App
Store. The app and website files are committed and pushed to GitHub on the branch
`fix/prayer-record-reliability`. The new home page is live on growpray.com; the other website
changes go live with the release.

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

**The new onboarding (first in build 30, 2026-12-22)**

It is part of 1.0.1. Builds 29 and earlier don't have it, and build 29 has a paywall
fault, so never submit that one. New people see it once, so to test it
you need a clean install. **Deleting the app deletes the garden on that phone.** Use a
spare iPhone, or be sure you are happy to lose the garden first.

- [ ] Go from Salaam to the garden. Nothing gets stuck, and the Premium page opens and can be declined.
- [ ] On the planting page, the mound, the seed and then the sapling sit in the middle of the tile, and the gold outline follows its edge.
- [ ] Plant the niyyah by pressing and holding the earth. On another try, use "Or tap here to plant it".
- [ ] After Maghrib, the moon never touches the words or sits behind a box on any step (build 31 or later).
- [ ] Close the app fully half way through and open it. You are back on the same step with your answers kept.
- [ ] Say no to location. You are offered a city search, and the times shown are for that city.
- [ ] Say no to notifications. The next page offers Continue or Open Settings.
- [ ] After onboarding, the prayer you said yes to is ticked and you have one streak freeze.
- [ ] Say "Yes, alhamdulillah" to the first prayer. The page says "Asr, day 1" (or whichever prayer it is) with a 1 beside its icon (build 31 or later).
- [ ] On another try, say "Not yet". Tap through the three dhikr: each one waters the sapling, and Skip works too. The prayer is not ticked afterwards (build 31 or later).
- [ ] "Your garden by..." shows a date 29 days from today, with the whole garden and all three dates on screen without anything cut off (build 31 or later).
- [ ] The Premium page quotes the niyyah you chose, then "Help for the hard days." (build 31 or later).
- [ ] In the garden, your niyyah shows under the greeting as "Day 1 of 30" (build 31 or later).
- [ ] Next day, the hardest prayer you chose sends a second reminder 10 minutes before it ends (Isha: one hour after it begins).
- [ ] On a free garden that is completely green, "Alhamdulillah, you've come so far" shows once, with your own trees and a gold dashed line round the outside (new look build 31 or later). Keep growing with Premium opens the Premium page. Not now goes back to the garden. After that, only the small "More room" button.

**The garden decaying and coming back (build 32 or later)**

- [ ] The first time you open the update, the whole garden is healthy, however long it has been.
- [ ] Go just over a day without marking a prayer. The outer ring of grass is patchy and its trees are decaying. Closing and opening the app does not reset it.
- [ ] Tap a patchy tile. It says "This part has faded. Every prayer brings some back." and does not offer to sell it for coins.
- [ ] Mark a prayer. It comes back a step, and the tree gives a little bounce.
- [ ] After 3 days without a prayer the outer trees are bare and the next ring is decaying. Each prayer undoes one day.
- [ ] Trees stay in the middle of their tile when they change.
- [ ] A day after your last prayer: "Keep your garden green". Two days after: "Your garden is dying. Mark a prayer now to save it."
- [ ] Hayd Days on: nothing decays and neither of those reminders arrives.
- [x] The website and support page wording now matches how decay works (on this branch, live on release day).

**Switching between tabs**

- [ ] Go from the garden to Shop, Challenges, History, Read and Settings, and back to the garden after each. The garden never shows through a page as it opens, and coming back the garden, top bar and prayer bar are all there at once.
- [ ] Close the app fully, open it, and tap a tab straight away, before the pages have been built. It still opens cleanly.
- [ ] Shop: swipe to the Golden Tree and tap Unlock with Premium. The Premium page opens. Close it: you are still in the Shop.
- [ ] Read (on a free account): open the Qur'an and tap a heart. The reader closes, then the Premium page opens over Read.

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
- [ ] Your niyyah is on "Your week". Tap Share my week: it is not in the shared picture, and it comes back afterwards (build 31 or later).
- [ ] After day 30 of your niyyah, the "Thirty days" screen shows once. If you planted yours more than 30 days ago, it shows soon after updating. Renewing it starts again at day 1 (build 31 or later).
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

**Fixed after build 30 (build 31 or later)**

- [ ] Premium page: all of it fits without scrolling, and the trees sit clear of the notch. Check it from Settings.
- [ ] History: pick today's date. It is under the right weekday, and there are seven days on every row.

**The new pages: Challenges, Shop, History and Read (build 31 or later)**

- [ ] Look at all four in the day and again after sunset. Cream pages under the blue sky by day, navy pages under the stars at night, and everything is easy to read in both.
- [ ] Scroll each page to the end. The last card clears the bar of tabs.
- [ ] Shop: swipe the big tree and use the arrows. The name, price and small pictures always match the tree. Tap See it grow.
- [ ] Shop, Power-ups and Coins: the lists open, and the prices look right.
- [ ] Challenges: collect a finished one. The coins go up and it says Collected.
- [ ] History: a day with five prayers is all grass, a day with none is bare earth. Tap a day to see its prayers. Log a prayer and today grows greener.
- [ ] History: days in Hayd Days, and days before you started, are plain with no tile.
- [ ] Read, Qur'an: search for Kahf, open it, change the text size, close it and open it again. It goes back to your place and keeps the size.
- [ ] Read, Hadith and Saved: older bookmarks, hearts, notes and drawings are all still there.
- [ ] Read: count on the tasbih, then switch to My own (Premium) and change the target.

**Overnight (the most important one)**

- [ ] Leave Isha until after midnight, then log it. It stays ticked, and no streak is lost.
- [ ] Close and reopen before Fajr. Nothing changes and the XP bonus is the same.
- [ ] Open after Fajr. All five are clear for the new day and your streaks are kept.
- [ ] In History, that Isha is under the day before, not the new day.
- [ ] The new day's reminders arrive.

**Hayd Days (takes a day)**

- [ ] Settings, I am a, Sister, then Hayd Days, 1 day. No prayer reminders arrive.
- [ ] Do not open the app until it ends. A notice says "Your reminders are back", and the next prayer reminder arrives.
- [ ] Open it. Streaks are unchanged.

**Changed after build 32 (build 33 or later)**

- [ ] Settings, I am a, Sister: the row, the page and its button all say Hayd Days, not Period Mode.
- [ ] By day and by night, "until Asr" under the countdown and all five prayer times are easy to read.
- [ ] Mark a prayer with a 1.25x bonus. The little box says "5 × 1.25", not 1.3.
- [ ] Prayer times in England, Wales and Northern Ireland are the same as before. They are worked out from the sun, so a mosque's own timetable can differ by some minutes.
- [ ] Settings, Location, choose Glasgow: in winter Fajr is about half an hour earlier and Isha about 40 minutes later than in build 32.

### New since build 30: turning the garden, sounds and new art

Turning the garden
- [ ] Put two fingers on the garden and twist, like turning a dial. The ground turns, the trees stay upright, and it feels smooth. Try your biggest, fullest garden.
- [ ] Let go. Nothing jumps or flickers. Let go when it is nearly square and it settles straight.
- [ ] Pinch to zoom without twisting. The garden does not turn.
- [ ] With the garden turned: tap a tile to plant, tap a dead tree, and hold a tree and move it. Each one lands on the tile under your finger.
- [ ] Zoom in close and turn. No ground or trees go missing at the edges.
- [ ] Turning feels quick enough, and a flick carries on a little before it settles.
- [ ] The cut earth round the edge stays joined to the grass all the way round, with no gaps or flicker.
- [ ] Tap right in the corner of a tile. It answers, and so does a dead tree when you tap anywhere on its tile. Nothing can be planted on a dead tree.
- [ ] Each square is easy to pick out, by day, by night and with the garden turned.
- [ ] Every tree stands in the middle of its square: saplings, full grown trees, dead trees, the big tree in the middle, and a tree you have just moved. Check again with the garden turned.
- [ ] Every tree looks planted, with soil and grass at its foot, at every stage: in the garden, the shop, Settings, the Premium page and onboarding.
- [ ] The brown soil, half-green and grass squares, and the cut edge around the garden, look like they belong with the trees, up close and zoomed out.

Sounds
- [ ] Phone on silent: the app makes no sound at all.
- [ ] Phone not on silent: mark a prayer, plant, buy something, claim a challenge. Nothing is too loud or too quiet.
- [ ] Tap the tasbih as fast as you can to 33. Every tap counts and the sound does not glitch.
- [ ] Play a recitation in another app, then open Grow Pray. The recitation keeps playing.
- [ ] The garden's background sound is on by itself, on every page. Listen for a minute by day and by night. There is no gap when it repeats. It stops when you leave the app.
- [ ] Settings, Sound: Garden sounds is the first switch. Turn it off, close the app fully and open it again. It stays off.
- [ ] Reward screens: the sound for the reward is easy to hear over the background.
- [ ] Turn Sound effects off. Everything goes quiet.

New art and screens
- [ ] The loading screen shows one tree on dry land, with no flash or stretching.
- [ ] Look at every tree, the ground, the dead trees and the shop icons, by day and by night.
- [ ] Mark all five prayers. The pops match each prayer lighting up, then the party popper.
- [ ] When the garden gets bigger, blocks of earth heave up round the edge, the garden drops with a thump as the rumble ends, dust and soil fly, and the trees spring up. It keeps time with the sound, runs smoothly, and no other box covers it.
- [ ] The new picture icons along the bottom are easy to read by day and by night.
- [ ] The five new prayer icons (star, sun, sun behind cloud, sunset, moon) are easy to tell apart on the garden, in History, on the five prayers screen and in onboarding.
- [ ] The new brown soil looks right up close, and dead trees are easy to spot on it.

Not in 1.0.1: new trees, including three choices for the Ramadan tree, are finished and waiting in `art/future-trees`. Nothing in this build uses them.

## 3. Submit in App Store Connect

- [ ] Open Grow Pray, add a new iOS version, and call it **1.0.1**.
- [ ] Set the name to **Grow Pray: Salah Tracker** and the subtitle to **Prayer Times & Living Garden** (App Information). Paste What's New, the promotional text and the description from `ASC_PASTE_SHEET.md`.
- [ ] Choose build **33** (or a later one if a fix is needed).
- [ ] Age rating, two new questions. Sharing real-world location with other people: **No**. Dating and relationships: **No**.
- [ ] App Privacy: check the answers against the App Privacy part of `ASC_PASTE_SHEET.md`. It is a legal statement, so the account holder confirms it.
- [ ] Replace the screenshots, which show the old art. They must be made from real iPhone screenshots of build 33. Save them as 1.png (garden by day), 2.png (prayer just marked), 3.png (History), 4.png (a prayer running out), 6.png (Hayd Days), 7.png (Read) and 8.png (garden at night) in `Downloads\Grow Pray Store\iPhone screenshots 1.0.1`, then Claude runs `.impeccable/mocks/app-store/source/real.py`.
- [ ] Choose to release it **manually**, so the website can change at the same moment.
- [ ] Submit for review.

## 4. When Apple approves it

- [ ] Release it.
- [ ] Commit everything, merge this branch into `master` and push. The new painted home page has been live since 2026-12-24, but **without** four things version 1.0 doesn't have: Hayd Days, iPhone backup, the second reminder and "made up" prayers. `index.html` on this branch includes them, so **if Git reports a conflict in `index.html`, keep this branch's version**. Rehearsed on 2026-12-25: that is the only conflict, and the result matches this branch exactly. The merge also updates the support page and the privacy policy. They describe Hayd Days, so not before release. Set the privacy policy's effective date to that day.
- [ ] Open growpray.com on a phone and a computer. Tap Get the app: it opens Grow Pray in the App Store.
- [ ] Posts `p07` and `p14` can go out. They were waiting for Hayd Days.

## iCloud backup

The owner chose on 2026-12-20 to include the app's data in the iPhone's own
backup, so a garden can move to a new phone. It costs nothing and we cannot see
it. The setting is `RCTAsyncStorageExcludeFromBackup: false` in `app.json`. The
website, support page, privacy policy and in-app wording match it.

Apple's App Privacy answers should not need changing for this, because they cover
data we or our partners can access.
