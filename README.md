# Dux Bowling — website

Next.js 16 (App Router) + TypeScript. No CSS framework: the design system in
`app/globals.css` is lifted straight from the pitch deck, using the same two
Dux Stripe fonts and the same navy / cream / orange palette.

## Pages

| Route      | What it is |
|------------|------------|
| `/`        | Minimal homepage: hero, the market gap in three numbers, what we're building, interactive timeline, founding-partner CTA. |
| `/learn`   | Depth, tabbed for **Alleys / Bowlers / Investors**. Gameplay GIFs, and the two interactive positioning exhibits. |
| `/alleys`  | The operator questionnaire. Emails Andrew and stores to Supabase. |
| `/bowlers` | Bowler interest signup plus the public board of who has signed up. |
| `/build`   | The bowler creator, full screen. Build first; the account comes when they press Save. `?edit=<id>` opens a saved bowler. |
| `/play`    | Dux Lanes, the bowling game: seven forms, eight mini games, twelve lanes, friends by link. `?lane=<code>` joins a lane, `?game=duckpin.notap.8` opens with a game picked. |
| `/play/score/<code>` | A score somebody shared: the number, the score sheet and a button to beat it. The code is the whole score; nothing is looked up. |
| `/tv`      | The same alley for a big screen. Shows a code; phones that scan it become the balls. |
| `/advertise` | What a sponsor gets, and an email button. Spots open in 2027. |
| `/account` | My bowler: the bowler live on the lane, every bowler on the account, board switch, home alley, sign out, delete account. Signed out, it is the sign-in page. |

## Theming

Light is the default; the site switches to dark automatically when the visitor's
operating system asks for it (`prefers-color-scheme`). Both palettes live as CSS
variables at the top of `app/globals.css` — change them in one place.

Three faces, each with one job:

- `Dux Stripe` (outline) — only the neon BOWLING wordmark on the homepage.
- `Dux Stripe Solid` — headings, eyebrows, buttons, nav, stats. All caps by design.
- `Nunito` (SIL OFL, self-hosted in `public/fonts`, licence alongside) — all reading
  copy: paragraphs, tiles, form labels, inputs, legal pages. Proper case with real
  lowercase, so body text never reads as shouting.

The two Dux fonts had their `4` and `A` counters repaired on 2026-09-08.

## Environment variables

Set these in **Vercel → Settings → Environment Variables** (and in `.env.local`
for local dev). Copy `.env.example` as your starting point.

| Variable | Required | Notes |
|---|---|---|
| `SUPABASE_URL` | yes | `https://qqsilzezvuxsdtzaxbzn.supabase.co` |
| `SUPABASE_SERVICE_ROLE_KEY` | yes | Supabase → Project Settings → API → **service_role**. Server-only; it is never sent to the browser. |
| `RESEND_API_KEY` | recommended | Free account at resend.com. Without it, submissions still save to Supabase but no email is sent. |
| `NOTIFY_EMAIL` | no | Defaults to `andrew@duxbowling.com`. |
| `MAIL_FROM` | no | Use `onboarding@resend.dev` until duxbowling.com is verified in Resend. |
| `PLAY_LIVE` | no | Set to `off` to switch off playing across devices. |
| `SUPABASE_PUBLISHABLE_KEY` | no | The browser-safe key phones use to find each other. Defaults to the project's current one. Set this if you ever rotate it. |
| `CODE_EMAILS_PER_DAY` | no | Most sign-in codes to email in a day. Defaults to 70, which leaves room for alley and investor messages inside Resend's free 100 a day. Raise it when the Resend plan grows. |

The site degrades gracefully: with no Supabase key the bowler board renders
empty rather than erroring, and the alley form only fails if *both* Supabase
and email are unconfigured (it tells the visitor to email directly).

## How a submission travels

1. Visitor submits a form. The row is written to Supabase with `status = 'pending'`
   and a random `confirm_token`.
2. **They** get an email containing every answer they gave, plus a confirm button
   pointing at `/confirm?k=<kind>&t=<token>`.
3. They tap it. The row flips to `confirmed`, and only then does
   `andrew@duxbowling.com` get the submission -- with `reply_to` set to the
   submitter, so replying goes straight back to them.
4. The public bowler board only ever renders `status = 'confirmed'` rows.

Nothing reaches Andrew until the address has proven it belongs to a real person,
so nobody can put words in someone else's mouth. Replaying a confirm link is a
no-op because the update is scoped to `status = 'pending'`.

Supabase stores the data, the pending/confirmed state and the token, but it is not
a general email service -- its built-in mail only covers its own auth flows. The
sending runs through Resend from the Next.js API routes, which is why
`RESEND_API_KEY` is required for the flow to work end to end.

## Bowler accounts

Accounts are ordinary Supabase Auth users, but the browser never talks to Supabase. It talks to
`app/api/account/*`, and those routes use the service-role key. There is nothing to set up in the
Supabase dashboard: no email templates, no redirect addresses, no extra keys.

1. Someone builds a bowler on `/build` and presses Save. The creator hands the page a *recipe*, about 2 KB of
   JSON listing their choices. No pictures are uploaded; pages draw bowlers from the recipe.
2. `JoinForm` asks for birth month and year first. Under 13, it stops there and nothing is sent: a parent or
   guardian can carry on with their own details. The rule is in `app/lib/age.ts` and runs again on the server.
   Only the age group is stored.
3. Name and email, then `POST /api/account/code` emails six digits. `POST /api/account/verify` checks them, makes
   the account if it is new, and sets an http-only session cookie. Signing in later is the same two calls.
4. `POST /api/account/bowlers` saves the recipe. The server rebuilds it from the options that exist
   (`cleanRecipe` in `app/lib/avatar.ts`), so nothing else can be stored or shown.

Good to know:

- Codes, session tokens and network addresses are stored only as keyed hashes. A code lasts 10 minutes, works once,
  and dies after five wrong tries. All limits live in the database (`dux_rate_ok`), so they hold across servers.
- The page never says whether an address has an account. The inbox gets told instead.
- An account holds up to six bowlers. One is the main one: it is on the board and in the menu.
- The board (`dux_board`) shows confirmed names from the form plus adults who switched it on. Shirt names and
  numbers are removed first. Accounts under 18 never appear.
- To take someone off the board, set `show_on_board` to `false` on their row in `dux_bowler_profiles` (accounts) or
  `bowler_signups` (the form). To delete someone, delete their user under Authentication in Supabase; the rest follows.
- We keep an age group, not a birthday, so nobody turns 18 by themselves. If a teen asks, set `age_group` to `adult` on
  their row in `dux_bowler_profiles`.
- `NOTIFY_EMAIL` hears about each new account, up to 20 a day.

### The creator

`public/avatar/` is a copy of the Dux avatar kit: plain JavaScript modules, no build step, nothing loaded from other
sites. **Don't edit it by hand.** Change the kit, then run its `scripts/build_site.py` with this folder as the target.
The one file that belongs to this site is `public/avatar/dux-site.css`, which gives the creator this site's fonts,
colors and dark mode.

`registry.js` in there is the single list of every option. The creator, the server and the board all read it.

### Starting from a picture

The creator asks for a picture first. Anyone who says no thanks, turns the camera down or has a browser that can't do it
gets the starter bowlers. Everything about the picture happens in the browser: `camera.js` runs a face reader (MediaPipe,
in `public/avatar/vendor/face`, about 6 MB, fetched only after the person agrees), `read-face.js` turns proportions into
slider values, and the picture is dropped. No route on this site accepts one, and `next.config.js` stops the creator from
contacting any other site.

- To switch it off, set `PICTURE_FIRST` to `false` in `app/build/Builder.tsx`.
- The privacy policy describes exactly what it does. If you change one, change the other.
- `build_site.py` needs `--photo` to include it.

## Dux Lanes, the game

Everything is plain JavaScript in `public/play/`: no build step, nothing loaded from other sites. `main.js` starts with a map of
the files. The avatars come from the avatar kit in `public/avatar/`.

- **Rules** are in `rules.js`, tested by `node scripts/play/rules.test.mjs`. A game is its settings plus a list of balls, and
  replaying the list always gives the same score. That is how phones, TVs and the server agree.
- **No tap** is in `rules.js` too. Knock down at least 7, 8 or 9 (your pick) with the first ball and it counts as all ten, a strike; get
  there by the second and it's a spare. Only real strikes go on your record. It needs ten pins, so five-pin, nine-pin and Texas
  nine-pin don't have it.
- **Board games.** In Road Trip (`trip.js`) and Duxville (`ville.js`) you bowl instead of rolling dice: six pins, picked at random, are
  set, and you move or make goods by how many fall. Duxville takes two balls, each at six new pins. If nothing falls, you bowl again at
  the same pins or take a random number from 1 to 6. Five-pin hasn't got six pins, so it sits these two out. The two rule files know nothing about screens: they take a move or a count and
  say what happened. `tabletop.js` runs the board on screen, `road.js` and `town.js` are the two games' boards, buttons and trades,
  `boardart.js` draws every tile and token, and `luck.js` is the shuffling, which comes out the same on every device.
  `node scripts/play/boards.test.mjs` plays hundreds of whole games with bowlers of all kinds, legal moves and silly ones. Names,
  maps, places, prices and art are all our own. Please keep it that way.
- **Sharing.** `share.js` draws a picture of a score on the player's own device and hands it to the phone's share menu, or opens a plain
  link to Facebook, X or Threads. No scripts from any of them. `scorecode.js` packs the game and the pins into a short link with no
  names in it, and `app/play/score` plays them back through the rules, so the page always adds up. The picture that shows up when a
  link is posted is drawn by `opengraph-image.tsx` from the files in `assets/score` and `public/play/art/score-*.png`.
  `node scripts/play/score.test.mjs` sends thousands of games through a link and back.
- **Names.** The game sits on the site's own pages, so a class name that `globals.css` styles by itself reaches into the game, and an event
  in a board game's rules is acted out by the method with the same name. `node scripts/play/names.test.mjs` catches a clash in either.
- **Physics** (`sim.js`) runs real pin shapes and weights through Rapier. The same throw gives the same result on every device, so
  only the throw is sent, never the picture. Pins stay asleep until something touches them, a pin that rocks can only rock less, and
  a roll isn't over until every pin is standing straight or down flat. `node scripts/play/pins.test.mjs` checks all of that in every
  form of bowling, so run it after touching anything in there.
- **After each ball** the camera cuts to the screen over the lane and the cartoon on it fills the picture, while the machine clears the
  deck underneath. `show.js` picks the cartoon and does the cutting, `scenes.js` has the cartoons, and `toons.js` is the drawing kit:
  letters, pins with faces, balls, ducks. Everything is drawn in code, so there are no videos to download and every form of bowling
  gets its own pins. A cartoon is a function of time and what happened, so it can be skipped or shown as one still for people who asked
  for less motion. To add one: write it in `scenes.js`, list it in `SCENES`, and give it a turn in `cue()` in `show.js`.
  `node scripts/play/show.test.mjs` plays thousands of balls and makes sure every one has words, a cartoon and sounds that exist.
  Whoever opened the lane can turn it down in the menu: every ball, big moments, or off.
  The bowler always appears as their whole avatar, on their own two feet. Please keep it that way: no photos, and no faces put onto the
  pins, ducks or other characters.
- **Controls** are in `controls.js`, with the math in `throws.js` (`node scripts/play/throws.test.mjs`). Swinging uses the phone's rotation
  sensor and the moment the thumb lifts. Please keep it that way: don't read the acceleration sensors, and don't make the on-screen
  bowler copy the phone's movement.
- **Other devices** meet on Supabase Realtime channels: `dux-lane-<code>` for one lane and `dux-house-<n>` for a room of twelve.
  A phone or TV that reloads, sleeps or loses its connection comes back to its lane by itself and asks what it missed (`table.js`).
  Supabase's own list of who is connected runs two or three seconds behind its messages, so devices also introduce themselves. Test
  anything you change there with that delay in mind.
  Nothing sent there is stored. Strangers only ever get a nickname from the list in `house.js`. While a game is on, names stay in
  bowling order; they are only ranked at the end.
- **Awards, balls and levels** are in `rewards.js` (`node scripts/play/rewards.test.mjs`). The browser and the server run the same file. The server
  replays each finished game before it counts toward an account.
- Without `supabase-play.sql` the game still works; scores just stay on each device.

### Putting up a sponsor's sign

No paid signs before January 1, 2027. Move the Vercel project to a plan that allows commercial use before the first one goes up.

1. Add their logo to `public/ads/` (PNG, SVG or JPG, up to about 200 KB). Skip this for a plain text sign.
2. In Supabase, open the `dux_play_ads` table and insert a row: `id` (short, like `acme`), `name`, `line`, `url`, `image` (like
   `/ads/acme.png`), `spots`, and `starts_on` / `ends_on`. Set `active` to true when it should go up.
3. It shows within a minute or two. `dux_play_ad_days` has views and taps for each day.

### Giving someone a digital item

Insert a row in `dux_play_items` with their `user_id`, the `item` id from `rewards.js` and a `source` of `merch` or `gift`.

## Database

Both tables already exist in the `duxbowling` Supabase project. `supabase-migration.sql`
is kept for reference. `supabase-accounts.sql` adds accounts and saved bowlers, and `supabase-play.sql` adds the game's
scores and sponsors. Both are safe to run again.

- `alley_interest` — one row per questionnaire submission.
- `bowler_signups` — one row per bowler; `email` is unique so a double submit is a no-op.
- `dux_bowler_profiles`, `profiles` — one row each per account: name, home alley, age group, board choice.
- `dux_avatars` — saved bowlers, as recipes.
- `dux_play_stats`, `dux_play_games`, `dux_play_items` — each bowler's record, finished games, and items given by name.
- `dux_play_ads`, `dux_play_ad_days` — sponsor signs, and their daily totals.
- `dux_email_codes`, `dux_sessions`, `dux_rate_hits` — sign-in codes, sessions and limits. Server only.

RLS is on with **no anon policies at all**, so the tables are unreadable from the
browser. Only the server routes touch them, using the service-role key. The public
board shows first name + last initial only, and only for bowlers who ticked the box.

## Running it

```bash
npm install
npm run dev        # http://localhost:3000
npm run build      # production build
npm run typecheck  # tsc --noEmit
npm test           # the game: rules, throws, awards, board games, score links, cartoons and pins
```

## Deploying

This is a standalone project. Two sane options:

1. **New Vercel project** (recommended): push this to its own repo, import to
   Vercel, add the env vars, then move the `duxbowling.com` domain over. The
   existing app keeps running untouched until you flip the domain.
2. **Replace the current repo's front end**: note the existing repo has a
   `middleware.ts` that puts HTTP Basic auth in front of everything — a public
   marketing site needs that removed or scoped. The existing repo also has its
   own `/alleys` and `/bowlers` routes that would collide with these.

## Editing content

Nearly all copy lives in plain arrays and JSX:

- Timeline stages → `app/components/Timeline.tsx`
- Positioning exhibits (points, coordinates, blurbs) → `app/components/Positioning.tsx`
- Alley questions → `app/alleys/AlleyForm.tsx` (`TEXT_QUESTIONS`) and the API's
  `LABELS` array in `app/api/alley-interest/route.ts`, which controls the email layout
- Gameplay GIFs → `GAMES` in `app/learn/LearnTabs.tsx`, files in `public/gifs/`
- YouTube videos (ids, titles, chapter times, which video covers each game) → `app/lib/videos.ts`;
  posters in `public/video/posters/` as `<key>-640.webp` and `<key>-1280.webp`. The promo plays on the
  homepage, the five game explainers on `/games`, and Dux Games on `/learn`. Players are created only when
  a visitor presses play, and the posters come from this site, so nothing loads from YouTube before then.
