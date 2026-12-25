---
name: growpray-content
description: Write and render a batch of faceless short-form posts (TikTok slideshows, Instagram carousels, Reels/Shorts) that market the Grow Pray app. Use when asked for social content, posts, reels, slideshows, carousels, hooks or a "content batch" for Grow Pray, or to review how past posts performed and plan the next batch.
---

# Grow Pray content batch

You write a batch of posts as JSON, render them with `scripts/content_render.py`,
check the contact sheet, and hand the user ready-to-post files. You never post
anything yourself.

**`marketing/GROWTH-PLAN.md` comes first.** It holds the audience, the funnel, the weekly mix and what we know about
viral hooks and editing. Where it and this file disagree, it wins. For one video a day, use the `growpray-daily` skill;
this file covers slideshows, carousels and screenshot reels.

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

- **The hook is about the viewer, never the garden.** A stranger scrolling
  past has no stake in our garden and won't care how it grows. The first
  second has to be about *them*: their prayer life, a struggle they recognise,
  a question they can't help answering. The garden only comes in as a mirror
  of them ("which one is yours?") or as the answer to their problem. Test every
  hook with: "would someone who has never heard of Grow Pray stop for this?"
- **Strongest hook shapes** (use these, in roughly this order):
  1. *Mirror / which one are you*: the viewer rates themselves against
     options ("If your salah grew a garden, which one is yours?" with three
     numbered gardens). Instant investment, and it makes people comment.
  2. *Call-out*: name a situation they're in ("If you keep sleeping through
     Fajr, watch this").
  3. *Relatable POV*: a moment they've lived ("POV: you said you'd pray all
     five this week. Again.").
  4. *Stakes*: a verified quote that makes prayer feel weighty, then hope.
  Weak hooks to avoid: anything that starts with the app, the garden, or
  "I found an app that…".
- **Frame one must already be striking.** The first frame shows the visual
  (gardens, a full night garden), not an empty sky waiting for text. Text
  pops in over it within half a second.
- **Slide 1 sells slide 2.** The only job of each slide is to earn the next
  swipe or the next second. If the hook doesn't stop the scroll, nothing after
  it is seen.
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
  something. Keep that tone. (Sermon videos are the exception, by the owner's choice:
  `marketing/engine/SERMONS.md`.)
- **Short lines.** Headlines up to about 10 words, subs up to about 10. Big text
  reads at thumbnail size; paragraphs don't, and long subs make a reel drag.
- **Reels are fast; carousels can breathe.** A reel aims for 10 to 18 seconds,
  a new beat every 1.5 to 3 seconds, and something visual changing on every
  beat. A text-heavy listicle works better as a carousel (people swipe at
  their own pace) than as a reel; if its reel would run past ~20 seconds, set
  `"video": false` on the post and post it as a carousel/photo post only.
- **Sound is part of the edit.** The renderer adds sound design automatically
  (a soft thump on the hook, whooshes on cuts, a light tap per word, a wind bed,
  normalised to platform loudness). Add `"riser": true, "impact": true` on the payoff
  slide, `step_sfx: "coin"` on growth sequences, `sfx: "bloom"` on the end card.
  Nothing may sound like an instrument (`art/pack/SOUND-RULES.md`). No music, ever: it's never baked in, and the playbook covers what to add
  on the platform.
- **Make the ending loop or ask.** End on a question the comments answer
  ("comment 1, 2 or 3") or on a frame that flows back into the first one, so
  people watch twice.
- **End with a reason to comment or save** in the caption: a question, "save
  this for tonight", "send this to someone who needs it".

- **Never use #salah.** On TikTok it is Mo Salah football. Use #islam, #muslimtiktok, #dhikr, #fajr.
- Proven viral formats in our niche, with numbers: `marketing/viral_ads/README.md`.

## 3. Formats that fit Grow Pray

| format | shape | notes |
|---|---|---|
| `which-one-are-you` | `compare` hook (3 numbered gardens with prayer-habit labels) → growth `sequence` → payoff → "comment 1, 2 or 3" | the reference reel, `marketing/batches/example.json`; vary the labels and the question |
| `garden-reveal` | call-out or POV hook → bare garden → lush garden on real screenshots | never open on the garden itself |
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
- No full-faced people or animals in visuals. A hand, a thumb or first person is fine if no other living creature appears (owner, 24 Dec 2026). The app avoids them and the account
  is faceless by design.

## 5. Facts you may claim (keep to these)

Grow Pray is on the iPhone App Store (https://apps.apple.com/app/id6762623534),
free to download, website growpray.com.
- Praying each of the 5 prayers on time grows an isometric garden; it expands
  as you stay consistent. 8 tree species, 4 growth stages.
- Accurate prayer times for your location, with a Standard or Hanafi
  Asr setting (the calculation method is chosen automatically), and reminders before a prayer window closes.
- Per-prayer streaks, streak freezes, daily and weekly challenges, coins and XP.
- Qibla compass; full Qur'an (114 surahs, Arabic and English); a selection
  from Nawawi's Forty Hadith with grades and sources; dhikr / tasbih counter with adhkar.
- Hayd Days, for sisters during their period: streaks are held, prayer
  reminders stop and the garden does not fade. She chooses 1 to 60 days and can
  end it early. It is NOT for travel or illness. Talk about it gently and
  plainly, as "the days you're not praying", never "a week off prayer". Only
  post about it once the build with Hayd Days is live on the App Store.
- A prayer whose time has passed can be logged as "made up" the same day. It
  earns a little XP and does not keep the streak. (Same build as Hayd Days.)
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
  "hashtags": ["muslim", "islam", "deen"],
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

A `sequence` slide puts several screenshots behind one headline, and the video
steps through them. It's the best way to show the garden growing:

```json
{"type": "sequence", "layout": "card", "step": 0.8, "step_sfx": "coin",
 "images": ["IMG_4766.png", "IMG_4767.png", "IMG_4768.png", "IMG_4769.png", "IMG_4770.png"],
 "text": "Every prayer brings it *back to life*"}
```

Slide options: `sky` night | dusk | dawn | day. `accent` orange | peri | gold |
sage | green (or a hex). `focus` 0 to 1 moves a screenshot crop up or down
(the status bar is always cropped off full-screen shots). `size` overrides
headline size. `secs` overrides how long a slide shows in the video (default
scales with word count). `zoom` sets the push-in (0 for none). `sfx` plays a
sound when the slide's text appears, `step_sfx` on each step of a `sequence`:
`coin`, `bloom`, `grow`, `ground`, `bead` or `chop`, all from the app itself. Use
sound sparingly: a coin on growth steps and `bloom` on the end card is plenty.
Keep each post to 3 to 7 slides. Use 3 to 5 hashtags in total per post.

A `compare` slide stacks numbered gardens under a headline, the "which one is
yours?" hook. The gardens are on screen from frame one; the headline, numbers
and labels pop in over them. Keep labels to a short prayer habit, never an
insult ("Praying when I remember", not "Lazy"):

```json
{"type": "compare", "secs": 3.4, "text": "If your salah grew a garden, *which one is yours?*",
 "items": [{"image": "Growth.jpg", "label": "Praying when I remember", "focus": 0.52},
           {"image": "Day.png", "label": "Most prayers, most days", "focus": 0.5, "accent": "gold"},
           {"image": "Growth-2.jpg", "label": "All five, on time", "focus": 0.53, "accent": "green"}]}
```

**Voiceover (ElevenLabs).** Give a slide a `say` line and the reel speaks it,
with the on-screen words popping in as they're said. The voice is the same
locked ElevenLabs voice as GrowPray-Studio (settings in its
`pipeline/config.json`, key in its `.env`), on the owner's Starter plan
(about 30,000 characters a month; a short reel uses 150 to 250).
- Write `say` as speech: numbers as words ("comment one, two, or three"), no
  `*` marks, about 2.5 words per second of slide, close to the on-screen text.
- When a prayer name stands alone, add "prayer" ("your Asr prayer", "the Fajr
  prayer") so the voice never blurs it into an English word.
- Never voice a verse or hadith: the `quote` slide shows the verified text,
  and the voice around it stays a plain-English lead-in or reflection.
- Lines are cached in `marketing/cache/eleven/`, so re-renders are free. Use
  `--no-voice` for drafts while you're still changing the wording.
- Each run prints the characters used and what's left this month. Don't
  spend beyond the plan, or buy anything, without the owner's go-ahead.

Video-only options: `reveal` words (default) | lines (default for quotes) |
none. `punch` sets the zoom-in at each cut (default 0.05). `pops: false` mutes
the per-word pops on a slide. `"video": false` on a post skips its reel.

`marketing/batches/example.json` is the reference reel (about 11 seconds):
mirror hook over three gardens → "this is how a 1 becomes a 3" growth sequence
with coins → riser and hit into the full night garden → end card asking
for a comment. Copy its shape when in doubt.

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
