# Grow Pray content engine

A faceless short-form pipeline: Claude writes a batch of posts, a script renders
them into slideshows and videos from the app's real screenshots, you post them,
and the numbers feed back into the next batch.

```
 write (Claude + skill) → render (script) → you review + post → log numbers → lessons → next batch
```

**Start with [GROWTH-PLAN.md](GROWTH-PLAN.md):** the funnel, the daily loop, what goes viral and the dates to Ramadan.
This file is the how-to for making and posting.

Ideas taken from the reels this was built from (2026-11-30):
- **Faceless carousels and slideshows, posted daily, on a repeatable format**
  (@ryan.bartkiewicz). The app's own garden screenshots are the content.
- **Research → hooks → script → fact-check → render → approve → post →
  analytics → remake winners with new hooks** (@shanepduggan). Same loop here;
  the "fact-check" step is the hard rule that verses and hadith only come from
  the app's verified data files.
- **Teach Claude principles, not a template** (@aiwithremy). That's
  `.claude/skills/growpray-content/SKILL.md`.
- **Post a lot of test reels, keep what works** (@getripping). Instagram's
  Trial Reels do this for free, once the account has 200 followers.

## Files

| path | what |
|---|---|
| `marketing/GROWTH-PLAN.md` | the strategy; wins over every other file |
| `.claude/skills/growpray-daily/SKILL.md` | the daily loop: ask Claude to "run the daily loop" |
| `marketing/engine/` | accounts to watch, hook bank, content map, and `loop.py` (research, next, score) |
| `.claude/skills/growpray-content/SKILL.md` | how Claude writes a batch (principles, formats, rules, facts) |
| `scripts/content_render.py` | batch JSON → PNG slides + MP4 + caption |
| `marketing/batches/*.json` | one file per batch (committed) |
| `marketing/out/` | rendered files (not committed; re-render any time) |
| `marketing/tracker.csv` | every post and its numbers |
| `marketing/learnings.md` | what the numbers taught us |

## One-time setup (you)

1. **Make the accounts.** A TikTok and an Instagram account just for Grow Pray
   (e.g. `@growpray`). Switch Instagram to a Professional account (Creator or
   Business) so you get insights. Put the profile picture as the
   app icon, and in the bio: what it is in one line, plus the link.
2. **Use a link you can measure.** In App Store Connect → Analytics, use the
   campaign link generator (under the sources / campaigns section) to make one
   link per platform (campaign `tiktok`, `instagram`). It
   gives you a URL with `pt=` and `ct=` codes. Put it in each bio (or link to
   growpray.com and add the campaign link there). Then App Analytics shows
   which platform's views actually became downloads.
3. **Warm up each account for 2 to 3 days** before posting: follow and watch
   Muslim reminder, deen and productivity accounts, like and comment like a
   normal user. It tells the algorithm who to show you to.
4. **Set up YouTube Shorts** on a Grow Pray channel too. The same `reel.mp4`
   goes there with no extra work.

## Daily routine (about 20 minutes once a batch is rendered)

1. Ask Claude in this project: *"make the next Grow Pray content batch"*. It
   reads the tracker and lessons, writes `marketing/batches/<date>.json`, renders
   it and shows you the contact sheet. Ask for changes in plain words.
2. Post **2 to 3 a day** to start (morning, after Asr, after Isha in your
   audience's time zone). Go up to 5 once you have formats that work. Volume
   wins on these platforms, but only once the format's right.
   - **TikTok:** upload the `story_NN.png` files as a **photo post**
     (slideshow). Pick a sound in TikTok. Paste `caption.txt`.
   - **Instagram:** upload `feed_NN.png` as a **carousel**, and also post
     `reel.mp4` as a Reel. Once you have 200 followers, post new
     formats as a **Trial Reel**: it's shown to non-followers first, and you
     can share it to your followers later if it does well.
   - **YouTube Shorts:** upload `reel.mp4`.
   - Schedule ahead if you like: Meta Business Suite (Instagram, free) and
     TikTok Studio on desktop both schedule posts natively.
   - **Sound:** every reel comes with sound design baked in: a soft thump
     on the hook, whooshes on cuts, light taps as words land, a wind bed, the
     app's own coin and growing sounds, all normalised to the loudness the platforms play at.
     None of it is music, so there's nothing to license and nothing for
     people who avoid music to object to. You can also add a platform sound
     on top (a Qur'an recitation or voice-only nasheed from the app's library at
     low volume works well with this audience); log what you used.
   - **One file, every platform:** `reel.mp4` is 1080×1920 with text kept out
     of each app's button and caption areas, so the same file works on TikTok,
     Reels, Shorts and Facebook Reels.
3. Mark each one `posted` in `tracker.csv` with the date and platform.
4. **Reply to every comment** for the first hour. Comments are the strongest
   signal on both platforms, and replying with a video reply is free content.

## Every 3 days: the learning loop

1. For each post at least 3 days old, copy its numbers into `tracker.csv`:
   views, likes, comments, shares, saves, follows, profile visits.
2. Ask Claude: *"update the learnings from the tracker and make the next
   batch"*. It finds the outliers, writes the lessons to `learnings.md` and
   plans the next batch around them: about half are winners remade with three
   new hooks, half are new experiments.
3. Every week, check App Store Connect → Analytics for downloads by campaign,
   so you know which platform actually brings installs, not just views.

What "working" looks like: a format that beats your account's median views 3×
or more, twice. Make lots of those. Views without follows or profile visits
mean the hook works but the post doesn't sell; fix the end, not the start.

## Rendering by hand

```powershell
python scripts/content_render.py marketing/batches/2026-12-01.json
```

Options: `--only p01,p03` renders some posts, `--no-video` skips the MP4s (much
faster when tweaking text). Output: `marketing/out/<batch>/<post>/`, plus
`marketing/out/<batch>/contact.jpg` with every slide of the batch.

Needs Python with Pillow, ffmpeg on PATH (both already on this machine), and
`node_modules` installed (the fonts come from `@expo-google-fonts`).

## Voiceover

Slides with a `say` line are voiced by ElevenLabs, using the same locked voice
as GrowPray-Studio (Liam, `eleven_v4`). The settings live in
`E:\Coding\GrowPray-Studio\pipeline\config.json` and the key in that folder's
`.env`, so changing the voice there changes it everywhere. Nothing to set up
on this side.

- Plan: ElevenLabs Starter, about 30,000 characters a month. A short reel
  uses 150 to 250; a voiced Studio video about 700.
- Every line is cached in `marketing/cache/eleven/`, so re-rendering the same
  reel is free. Only new or reworded lines use characters.
- Each render prints what it used and how much is left this month.
- `--no-voice` renders without the voice and uses nothing, for drafts.

## Later: automating the posting

Do this only once you have formats that reliably work. Automating bad posts
just makes more bad posts.
- **Composio** (from the @adotleee reel) or **Meta's Graph API** can let
  Claude publish to Instagram from here. Needs a Facebook app tied to the
  Instagram Professional account.
- **TikTok's Content Posting API** needs its own app review before it can post
  publicly; until it's approved, posts can only go up as private.
- Analytics can be pulled the same way, so the 3-day loop runs by itself.
