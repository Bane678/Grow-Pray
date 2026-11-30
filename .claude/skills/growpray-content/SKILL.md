---
name: growpray-content
description: Write and render a batch of faceless short-form posts (TikTok slideshows, Instagram carousels, Reels/Shorts) that market the Grow Pray app. Use when asked for social content, posts, reels, slideshows, carousels, hooks or a "content batch" for Grow Pray, or to review how past posts performed and plan the next batch.
---

# Grow Pray content batch

You write a batch of posts as JSON, render them with `scripts/content_render.py`,
check the contact sheet, and hand the user ready-to-post files. You never post
anything yourself.

## 1. Before writing, read what's been learned

1. `marketing/learnings.md`: lessons from past batches. These override the
   defaults below when they conflict.
2. `marketing/tracker.csv`: every post so far with its numbers. Find the
   outliers: posts with clearly more views, saves or follows than the rest.
3. If the user pasted new numbers, add them to `tracker.csv` first, then write
   one short lesson per clear outlier or flop into `learnings.md` (date, what
   happened, what to do next time). Don't invent a lesson from noise: a post
   needs at least 3 days of data, and a "lesson" needs two posts agreeing.

Then plan the batch: about **half remakes of winners** (same format and body,
three new hooks each, one post per hook) and **half new experiments**. With no
data yet, spread across the formats below.

## 2. Writing principles

These are principles, not a template. Think about why each one works.

- **Slide 1 sells slide 2.** The only job of each slide is to earn the next
  swipe. The hook is the whole post: if it doesn't stop the scroll, nothing
  after it is seen.
- **Open a loop, close it late.** The hook raises a question the last slides
  answer. Never promise something the post doesn't deliver; that kills trust
  and the algorithm notices people leaving.
- **Specific beats general.** "Missed Fajr four days in a row" beats
  "struggling with prayer". Concrete moments, times, feelings.
- **One idea per post.** If a slide doesn't serve the hook, cut it.
- **Talk like a friend, not an ad.** Most posts give something (a reminder, a
  tip, a feeling) and mention the app once, near the end, as the tool. Roughly
  one post in three can be openly about the app.
- **Hope, never shame.** No guilt-tripping people who miss prayers, no
  "you're a bad Muslim if". The app's whole idea is that each prayer grows
  something. Keep that tone.
- **Short lines.** Headlines up to about 10 words, subs up to about 20. Big text
  reads at thumbnail size; paragraphs don't.
- **End with a reason to comment or save** in the caption: a question, "save
  this for tonight", "send this to someone who needs it".

## 3. Formats that fit Grow Pray

| format | shape | notes |
|---|---|---|
| `garden-reveal` | bare garden → lush garden on real screenshots | strongest visual; the app is the subject |
| `listicle` | "N things that help with X", one per slide, app as the last tip | tips must be sound and uncontroversial |
| `verified-reminder` | hook → `quote` slide → one-line reflection → soft CTA | quote by ref only, see rule 4 |
| `relatable` | "Prayers that hit different when…", one prayer per slide | blurred screenshot backgrounds |
| `app-demo` | card screenshots: what you tap, what grows | keep claims to what the app really does |
| `pov` | "POV: you finally…" with a garden or sky shot | emotional, short (3 to 4 slides) |

Seasonal: Ramadan 1448 begins around **8 February 2027** (it depends on the
moon sighting). Muslim apps get most of their year's installs then, so from
mid-January lean into Ramadan prep, Taraweeh and keeping prayers after Ramadan.

## 4. Hard rules for religious content

- **Never type a verse or hadith yourself.** Quote only with a `quote` slide and
  a `ref` id from `data/reflections.ts` or `data/hadith.ts`. The renderer pulls
  the Arabic, translation and citation from those files, which were checked
  before release, and refuses unknown ids. List the ids with:
  `python -c "import sys;sys.path.insert(0,'scripts');import content_render as c;[print(k,'|',v['source'],'|',v['translation'][:80]) for k,v in c.load_verified().items()]"`
- Don't paraphrase a verse or hadith in a headline as if it were a quote, and
  don't attribute anything to the Prophet ﷺ outside a `quote` slide.
- No rulings (fatwas), no claims about reward amounts, no "guaranteed Jannah".
- Tips stay practical (sleep earlier, alarm across the room). Nothing that
  depends on a madhab or is disputed.
- No faces, people or animals in visuals. The app avoids them and the account
  is faceless by design.

## 5. Facts you may claim (keep to these)

Grow Pray is on the iPhone App Store (https://apps.apple.com/app/id6762623534),
free to download, website growpray.com.
- Praying each of the 5 prayers on time grows an isometric garden; it expands
  as you stay consistent. 8 tree species, 4 growth stages.
- Accurate prayer times for your location, with madhab and calculation method
  settings, and reminders before a prayer window closes.
- Per-prayer streaks, streak freezes, daily and weekly challenges, coins and XP.
- Qibla compass; full Qur'an (114 surahs, Arabic and English); Nawawi's 40
  Hadith with grades and sources; dhikr / tasbih counter with adhkar.
- Rest Period pauses streaks and notifications when you can't pray, so a
  break never breaks your progress. (A respectful angle for Muslim women; talk
  about it gently and plainly.)
- The day/night sky in the app follows the real time of day.
- Premium exists (2-week trial). Don't quote prices in posts.

Don't claim timeframes for garden growth ("in a week") unless the user confirms
them; the full garden is designed to take many months.

## 6. Screenshots you can use (`assets/Screenshots/`)

All 1206×2622. "clean" means no app UI on top, good for `bleed`.
- `Growth.jpg`: clean, day, small garden of mostly bare soil (the "before")
- `Day.png`: clean, day, medium garden, lots of trees
- `Growth-2.jpg`: clean, day, large lush garden (the "after")
- `IMG_4764.png`: clean, day, medium garden seen smaller
- `Hero.jpg`, `Night.png`: clean, night sky with stars, full garden
- `IMG_4766.png` → `IMG_4767.png` → `IMG_4768.png` → `IMG_4769.png` → `IMG_4770.png`:
  full UI (countdown ring, prayer bar, tabs) as a garden grows from bare to
  full. Use `layout: "card"`. 4766/4767/4770 are day, 4768/4769 night.
- `IMG_4642.png`, `IMG_4645.png`: full UI, zoomed-in close-up of tiles and a sapling.
- `Paywall.jpg` (1290×2796): the live premium paywall. Reference only, for what
  premium includes. Never put it in a post: it shows prices.

## 7. Batch file

Save to `marketing/batches/YYYY-MM-DD.json` (the day you expect to post the
first one). Ids continue from the tracker (`p06`, `p07`…) so every post has a
unique id across batches.

```json
{
  "hashtags": ["muslim", "salah", "deen"],
  "posts": [
    {
      "id": "p06",
      "format": "listicle",
      "hook": "the hook, also written on slide 1",
      "accent": "gold",
      "slides": [
        {"type": "text", "sky": "dawn", "text": "Headline with *accent* words", "sub": "optional smaller line"},
        {"type": "text", "image": "Night.png", "text": "*Fajr*", "sub": "blurred screenshot background"},
        {"type": "shot", "image": "Growth-2.jpg", "text": "headline over the sky", "focus": 0.42},
        {"type": "shot", "image": "IMG_4770.png", "layout": "card", "text": "headline above a phone card"},
        {"type": "quote", "ref": "r_13_28", "text": "optional line above the verse"},
        {"type": "cta", "sub": "Pray on time. Watch it grow."}
      ],
      "caption": "Caption with a question or save prompt",
      "hashtags": ["fajr"]
    }
  ]
}
```

Slide options: `sky` night | dusk | dawn | day. `accent` orange | peri | gold |
sage | green (or a hex). `focus` 0 to 1 moves a screenshot crop up or down.
`size` overrides headline size. `secs` overrides how long a slide shows in the
video (default scales with word count). `zoom` sets the push-in (0 for none).
Keep each post to 3 to 7 slides. Use 3 to 5 hashtags in total per post.

## 8. Render and review

```
python scripts/content_render.py marketing/batches/YYYY-MM-DD.json
```

Output goes to `marketing/out/<batch>/<id>/`: `story_NN.png` (1080×1920, for
TikTok photo mode), `feed_NN.png` (1080×1350, for an Instagram carousel),
`reel.mp4` (for Reels, TikTok video, Shorts) and `caption.txt`.

Open `marketing/out/<batch>/contact.jpg` and look at it before handing over:
- text never covers the garden in a `bleed` shot (tweak `focus` or shorten)
- nothing important in the bottom fifth or the right edge (platform UI sits there)
- every claim matches section 5, every quote is a `quote` slide
- no two posts in the batch open with the same hook shape

Then add a row per post to `marketing/tracker.csv` (status `ready`) and tell the
user which post to put out first and why.
