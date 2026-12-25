# troonooz

**Can you trust it?** troonooz uses Claude to review screenshots of social media posts and content captured from your browser for three things:

| Review | What it looks at |
|---|---|
| **News legitimacy** | Pulls out the verifiable claims, searches for independent corroboration, and flags recycled stories, impersonated or satirical sources, misattributed quotes, and manipulation tactics. |
| **Vendor trustworthiness** | Identifies the seller, store, or advertiser; looks up reviews, complaints, regulator warnings, and domain age; spots scam patterns like fake discounts, countdown urgency, and payment methods with no buyer protection. |
| **Image & video authenticity** | Zooms into fine detail for signs of AI generation or editing, spots fabricated post and article screenshots, reads embedded provenance metadata (C2PA, IPTC AI labels, generator settings), samples frames from video, and searches for the original context. |

troonooz also remembers what it has learned. If you review content you already reviewed, you get the earlier result instantly at no cost. Findings about claims, sellers, accounts, and images also carry over to new reviews (see [Shared knowledge](#shared-knowledge)).

Every report opens with a short briefing that fits on one phone screen, under a single trust score: the verdict's headline, a brief synopsis, the **key issues** (each with the site that backs it), **reviews** (what customers say, or for posts and stories what fact-checkers and others say), and the **bottom line**; for a product, store or ad, a link to the product page (or the store's website) follows, with a warning when the score is below 86. The briefing ends with up to three links: **Top Sources** on a post review (the sources that give the best account of the story) or **Top Alternatives** on a product review (vendors with a long, trustworthy history). Under it, **Sources** folds out the sources it used (in light blue: tap one to open it). In the iPhone app, two more screens open from it: **Ask AI**, a chat where you ask troonooz about the review (with three suggested questions to tap) and, for posts and products, **Correct the focus of this review**, which reviews it again about something else you choose or write, and **Similar Products** (for something sold or promoted: the product on its maker's own site, then similar products from other brands, in a table of each one's picture, brand and kind of product, price, and **AI Value**, troonooz's 1–10 score for what you get for the price, with **Show More** for five more) or **Trending Posts** (for articles, posts, and claims: 3–5 pages and social posts people are sharing, each about a different but similar story, at most two from any one source, with **Show More** for five more). On the website, **Full Review** folds out everything else. The full report includes a plain-language **What's going on** with **Explain more** for deeper background (who's involved, how we got here, why it's circulating, what's disputed).

Every report has one overall trust score (0–100), a verdict and confidence level, red and green flags, per-section findings, recommendations, cited sources, and stated limitations. Each cited source is checked against the URLs the research actually returned, and any source that wasn't among them is flagged.

**How the trust score works.** Claude gives one overall judgment on a 0–100 scale using the rubric in `src/analysis/prompts.ts`:
- **85–100:** corroborated by independent reputable sources, or an established reputable seller
- **70–84:** mostly reliable
- **50–69:** mixed
- **30–49:** questionable
- **0–29:** false, fabricated, or a likely scam

The trust score is the only score a report shows: a horizontal bar on the website, and a number next to the review's title in the app (no circle around it), with the verdict in a few words under the title ("True story • wrong date"). The number shown is weighted upward so a middling 50 reads as 75: below 50 it's half again (30 shows as 45), above 50 it's halfway to 100 (70 shows as 85), and 0 and 100 stay put; the colors don't change. A true story shared with the wrong date (an old story passed off as new) scores at least 50, shown as 75: its facts hold up, only the timing is wrong. The website's Full Review sections (the claims, the seller, the product, which is judged separately from the seller, the images, and the websites) say what they found in words, such as "Likely scam", "Poor", or "Manipulated", with no scores of their own. Every report says **why** it got its score and **what would raise it** (under What's going on). Content with nothing to verify (an ordinary chat, a settings screen, a personal photo with no claim) is rated **Nothing to verify** and shows no number. A score of 100 needs strong independent confirmation, so everyday content that only "looks fine" lands lower by design.

There are several ways to submit content:

- **Web app**: drop, paste (<kbd>Ctrl</kbd>/<kbd>⌘</kbd>+<kbd>V</kbd>), or browse for screenshots, photos, and videos, and add text or links.
- **Chrome extension**: select a post or area on any page, review the whole visible page, capture frames from a playing video, or right-click an image, link, or selected text.
- **iPhone**: double-tap the back of the phone to review whatever is on screen, and read the result in the browser or in the **troonooz iPhone app**, which shows each review as a 3D evidence tree.

## Quick start

Requires Node.js 22.13+ (it uses Node's built-in SQLite). `ffmpeg` is optional; it enables server-side frame extraction for raw video uploads.

```bash
npm install
export ANTHROPIC_API_KEY=sk-ant-...      # or put it in .env (see .env.example), or use `ant auth login`
npm run dev                              # http://localhost:8787
```

To try the interface without an API key, run `npm run demo`. Every review then returns one of two fixed sample reports, and they are clearly labeled as demo data.

For production, run `npm run build && npm start`.

### Scan your iPhone screen

troonooz can review whatever is on your iPhone's screen (social media apps, Safari, messages, anything). Double-tap the back of the phone and a Shortcut screenshots the current app, sends it to troonooz, and opens the result: the verdict and its one-screen briefing (synopsis, key issues, reviews, bottom line), with Ask AI and Similar Products or Trending Posts a tap away. iOS doesn't let apps read other apps' screens, so a screenshot is how this works.

1. **Connect the phone to troonooz with [Tailscale](https://tailscale.com)** (free for personal use). Install it on the PC running troonooz and on the iPhone, and sign in to the same account on both. Then run this once on the PC:
   ```
   tailscale serve --bg 8787
   ```
   This shares troonooz over HTTPS with your own Tailscale devices only (not the public internet), keeps sharing in the background, and resumes after a reboot. Serve needs MagicDNS and HTTPS certificates, which are on by default for new tailnets. To stop sharing, run the command `tailscale serve` prints when it starts (for example `tailscale serve --https=443 off`); `tailscale serve status` shows the address. Open the `https://….ts.net` address it shows in Safari on the iPhone.
2. **Open the Phone page** (`#/phone`) on the iPhone. It shows the exact Shortcut settings for your address, with copy buttons. The Shortcut has four actions:
   1. Take Screenshot
   2. Get Contents of URL: `https://<your-pc>.<tailnet>.ts.net/api/scan?mode=quick`, Method POST, Request Body File (the screenshot)
   3. Get Dictionary Value `open_url`
   4. Open URLs
3. **Make it one tap:** Settings → Accessibility → Touch → Back Tap → Double Tap → the Shortcut. On iPhone 15 Pro and later you can use the Action Button instead.
4. Optionally, add troonooz to the Home Screen from Safari (Share → Add to Home Screen).

If the Shortcut opens the wrong address, the Phone page says so and gives the line to add to `.env` (`TROONOOZ_PUBLIC_URL=https://…ts.net`).

### The troonooz iPhone app

Instead of opening results in Safari, the Shortcut can open them in the troonooz app (in `mobile/`). The app opens straight into a **3D evidence tree** of the review running now, or of the most recent review, and whenever a new review starts (from Back Tap, the Share sheet, or the computer) it goes straight to that review's screen. On its own the tree doesn't spin; it sways very slowly, a few degrees side to side and up and down (never more than 5°). **Drag it sideways** to turn it (never more than 28° each way) and up or down to tip it a little: the subject's screen at the top stays put in the middle while the tree moves under it, and a moment after you let go the tree turns back to face you. A drag that starts at either side edge of a review's page moves the view through the sky to HQ instead, following your finger (screens never slide over one another). The tree floats in a starry sky, and every block of text on it sits on a see-through **glass screen** with a visible thickness that turns in 3D with the tree:

- **The review's screen**, at the top of the tree: at the top, its picture, its title (a short name for what it's about, like a newspaper headline: "Dallas Airport iPad Theft", "90%-Off Designer Handbags"; never the kind of thing or the site it was on) and, under the title, the verdict in a few words ("True story • wrong date"; older reviews show their verdict, such as "Untrustworthy"), with its trust score beside them, the only score it shows, with no circle around it, and under the verdict how sure troonooz is and when the review ran ("High confidence · Dec 5, 9:35 PM"). **Tap its picture** to see the original screenshot full size (pinch to zoom). Under the title, on that same screen, a briefing made to fit on one screen:
  - the verdict's headline in bold, and a brief synopsis of what this is and the overall picture;
  - **Key issues**: the findings that matter most (at most three), each a bold label and what was found, with the site that backs it as a small light-blue link (tap it to open the page);
  - **Reviews**: what customers say (where from, the rating, how many), or, for posts and stories, **What others say** (fact-checkers, news outlets, other people);
  - **Bottom line**: what it means for you and what to do.

  The synopsis always shows in full; the other parts show a few lines ending in a light-blue "…": tap one to read all of it. Under the briefing is how the review was done ("Quick review · took 20s") and **Sources**, which folds out the sources it used, in light blue: tap one to open it.
- **Under the review's screen**, two smaller glass screens hang on 3D pipes laid out like a family tree (straight down, then straight across, then straight down to each screen): **Ask AI** and **Similar Products** (for products, stores, and ads: trustworthy places to buy it or better products) or **Trending Posts** (for articles, posts, and claims: a short feed of pages and social posts people are sharing about different but similar stories). Tap one and it lights up, its pipe turns violet to blue, the other fades, the briefing folds away (leaving the title), and that screen's own glass screen grows out of it across the phone. Tap its ✕ or the review's own screen to close it and go back up to the review; tapping the open one again just presses it in and leaves its screen open. **Ask AI** is a chat about the review: tap one of three suggested questions or type your own, and troonooz answers in a few sentences from everything the review found (searching the web when it needs to), with the pages it used in light blue; the conversation is kept for each review, and **Start over** clears it. Under the chat, on post and product reviews, **Correct the focus of this review** offers 1–3 other things the review could have been about and a box to write your own; **Refocus the review** reviews it again about that, as a new review (the old one stays on HQ). **Similar Products** opens straight to a table: the reviewed product on its maker's own website first, then five similar products from other brands, each with its picture (from its own page), its brand and what kind of product it is ("Patagonia: winter jacket"), its price, and its **AI Value** (1–10: quality and star ratings count 60%, the price against the others 40%); tap a row to open its page. The **Show More** button under it adds five more. **Trending Posts** lists what people are sharing about different but similar stories: each page or post as its headline and who posted it, in two lines at most ("Shark photo is from 2011 — AP News"), then when it was posted, what it adds, and how widely it's shared, with a **Show More** button under them too. troonooz looks these up after the review (a few web searches, a few cents) and keeps them with the review: the first five similar products as soon as the review is done, five more as soon as you open it, and five more after each Show More, so the next five are always ready before you tap; the first Trending Posts as soon as the review is done too, and five more as soon as you open Trending Posts and after each Show More. The app loads them in the background when you open the review, so they show as soon as you tap. **Feedback / Input** is at the bottom.
- **While a review runs**, it's the same glass screen, growing as the report is written: "Getting the review…", then the title, verdict, and score as soon as they're written, and under them the headline, synopsis, key issues, reviews, and bottom line as Claude writes them, with its latest steps (searches, pages read, writing the report) underneath. When it's done, the finished briefing takes their place and Ask AI and the similar products or posts appear under it.

There is no title bar: the top of every page is a strip of the same starry sky, with the three section spheres floating in it (they take you to **HQ**) and, at the top right, the **menu button**, three thick gray bars that open Settings (in Settings, a yellow back arrow closes it). **HQ** (called Home until December 2026) lists every review in compact rows, product reviews in light purple and post reviews in light blue, each on one line, when it ran first ("12/09 5:34pm"), then its title, like the review's own ("Shark on Flooded I-95", never the verdict's words), and its score colored by how high it is (0–50 red, 51–70 orange, 71–85 yellow, 86–100 green, shaded within each). HQ floats in the same starry sky as the reviews, each row a glass slab, with the stars drifting behind the list as it scrolls, and a review pops out of its row: tap a row and its glass screen, the color of its row, grows out of the row to the top of the page while the list behind pulls back and dims, as a story on HQ's feed does, and there it unfolds into its briefing; going back to HQ (a sphere at the top, or a swipe across the review), the review folds up into its headline, which sinks back into its row. Reviews start from a double-tap or the Share sheet. Reviews in progress have no screen of their own: they show in a block five lines tall at the top of the list, with each one's title once troonooz has named it ("Review in progress: Shark on Flooded I-95"), the newest one's key findings as they're written, newest first, and how long it has run and what it's doing, and an orange ✕ that cancels it (it asks "Cancel Review?"; the block then says "Cancelled review" until you tap its ✕ again). Three spheres in that block stand for HQ's three sections, lined up side by side: blue on the left for **Posts**, green in the middle for **HQ** (every review), and purple on the right for **Products**; the one for the section you're on is enlarged, with its name above it in futuristic lettering, and you change section by tapping a sphere or swiping left or right across them. With no review in progress they float in the middle of the block (tap the enlarged one and they jostle); while one is in progress they sit at the right of the words, growing and shrinking one after another; a review that finishes while you're on HQ moves down from that line into the top of the list as its row fades in, and a new review's row glows brighter, with a sparkle, until you open it; scrolling to the bottom of the list loads 20 more ("More loading..."); and the **search box** under the block finds reviews by any words in their title, headline, site or date ("shark", "12/09"), searching every review on your troonooz server (only posts or products when you're on one of those sections). The app has six quiet sounds: a low sci-fi hum in the background, a soft pulse while a review is in progress, a boop when it's done, a soft zap when you tap a screen, a futuristic zap when you go to a new screen, and a whoosh when a screen expands or minimizes; they follow your iPhone's silent switch and volume buttons, play alongside your music, stop when troonooz leaves the screen, and **Settings → Sound** (the first card, on to begin with) turns them off. The app respects Reduce Motion (the tree stays still unless you drag it) and Dark Mode.

While a review runs, HQ's top line shows it, and in Settings a status bar at the top shows its progress ("Getting the review · 0:45 · Reading the material"), then the verdict as soon as Claude has written it ("Likely scam store · 18" over the headline, while the rest is finished), and then the finished verdict, unless you watched it finish; tap it to open the review (or HQ, while it runs). Review screens and HQ have no status bar. With notifications on, you don't need the app open at all: double-tap, keep scrolling, and a notification says "Tap for troonooz review" the moment the screenshot starts uploading (tap it to see the review in progress on HQ), then "Analyzing…" once it's in, with "troonooz is evaluating your screenshot. Tap to get the full review" under it, then pops up again as the review reaches each stage ("Analyzing · 24s", "Searched: …"), then turns into the verdict as soon as Claude has written it, while the rest of the report is still being written (the finished review replaces it quietly, with a sound only if the verdict changed). It's one notification that keeps being replaced; to keep it on screen until you swipe it away, set iPhone **Settings → Notifications → troonooz → Banner Style** to **Persistent**.

With the app installed, Back Tap gets simpler: the app asks for notifications the first time it opens, reminds you with a checklist each time it opens while a step still needs doing, and its Settings (the menu button) has a **Double-tap review** card that shows which of its four steps are done. **Every step that isn't done has its own link**, on the card and on the reminder: one tap asks for notifications, opens troonooz's notification settings (for Persistent banners), or adds the shortcut; for Back Tap, which iOS gives no link to, it opens the iPhone's Settings and says where to tap. The **Double-tap review** page explains each step. The shortcut comes with troonooz, so there's nothing to make by hand: it takes a screenshot and opens troonooz, which sends it to your server (Take Screenshot → Copy to Clipboard → Open `troonooz://scan`; it has no server address in it, so the one shortcut works on every iPhone). The page also has the steps for making that shortcut yourself, and for the one that sends the screenshot straight to your server, so troonooz doesn't open. To have the link add a shortcut of your own on every iPhone connected to your server, copy its iCloud link in Shortcuts (Share → Copy iCloud Link) and tap **Save the copied link** on that page (only the owner sees it): your server keeps it (`data/setup.json`). And **Share → Audit with troonooz** works from any app's Share button for screenshots, photos, links, and text (app version 1.1 and earlier call it Check with troonooz).

**Troolies** is a game at the bottom of the app's Settings, about the true stories behind things people share that are misunderstood or untrue. You fly through the app's own starry sky: flick a claim into the LIE or TROO portal, pop the lie among three statements, spin to the year something really happened, guess how many KitKats got stolen, pick which of two things came first, and crack one big myth a day. Every day of the week has its own planet and its own twist, and for company there are three more, on one phone: Lie to the Table, for two to eight people, and Pass the Lie and Face-Off, for two. It comes with 460 stories, works offline, and your server adds a few from the week's news while you play, and the real photo from each story's own page. How it plays, where everything is, and how to add stories: [docs/troolies.md](docs/troolies.md).

To use it with the Shortcut from the Phone page (above), change step 3 (Get Dictionary Value) from `open_url` to `app_url`. The first link the app opens tells it your server's address, so there's nothing to type. Building it and installing it through TestFlight is covered in [mobile/README.md](mobile/README.md); it needs an Apple Developer account, but no Mac.

### Start troonooz automatically on Windows

To use troonooz from your phone while you're away, the PC must be on, awake, online, and running troonooz. To have troonooz start by itself whenever you sign in to Windows, run this once from the troonooz folder in PowerShell:

```
.\scripts\windows\install-autostart.cmd
```

This adds a shortcut to your Startup folder (no administrator rights needed). After that, troonooz opens in a minimized **troonooz** window each time you sign in. Open the window to see what it's doing, or close it to stop troonooz. To turn auto-start off again, run `.\scripts\windows\uninstall-autostart.cmd`.

Two Windows settings help keep troonooz reachable:
- **Settings → System → Power → Screen and sleep:** set sleep "when plugged in" to **Never** (the screen may still turn off).
- **Settings → Accounts → Sign-in options:** turn on **"Use my sign-in info to automatically finish setting up after an update"**, if your PC offers it. Windows then signs you back in after update restarts, so troonooz and Tailscale start again.

If troonooz is already running and you start a second copy, the second copy says so and exits.

### Run troonooz in the cloud instead

To have troonooz work while the PC is off, run it on a small cloud server (a DigitalOcean Droplet,
about $15 a month). It stays private behind Tailscale, so the iPhone app, Back Tap, notifications
and sharing work the same, and it updates and backs itself up each night. The steps, including
moving your reviews over and switching back, are in [deploy/README.md](deploy/README.md).

### Keep troonooz up to date automatically

A troonooz folder downloaded as a zip has to be downloaded again for every change. Turn it into a Git copy once and it updates itself from GitHub each time it starts:

1. Install Git (once), in PowerShell:
   ```
   winget install --id Git.Git -e --source winget
   ```
   Then close PowerShell and open it again.
2. Close the troonooz window if it's open. Then, from the troonooz folder:
   ```
   .\scripts\windows\switch-to-git.cmd
   ```
   If a window asks you to sign in to GitHub, do so (it's remembered). Your `.env`, your `data` folder (reports and the knowledge base), and installed packages are kept; only troonooz's own files are replaced with the latest version.

From then on, every time troonooz starts (at sign-in, with auto-start), it first downloads any changes, installs new packages if needed, and then starts. If the PC is offline or GitHub needs you to sign in again, it starts the version you have and says so in its window.

To update right away, run `.\scripts\windows\update.cmd`. troonooz runs in a mode that reloads itself when its files change, so most updates apply immediately; if an update adds packages, it tells you to close the troonooz window and start it again.

### Share troonooz with someone

troonooz keeps each person's reviews apart by itself. Share your computer with someone in Tailscale, and when they use troonooz (the iPhone app, Back Tap, the Share sheet, or the website), they get their own Home list of reviews, their own notifications, and their own running reviews: they don't see yours, and you don't see theirs. There's nothing to type: `tailscale serve` tells troonooz which Tailscale account each request comes from (and removes any such claim a phone tries to make itself), and troonooz reads your own account from Tailscale on your computer (`tailscale status`). Everyone in your own Tailscale network counts as you; everyone you share the computer with is someone else.

1. In the Tailscale admin console (login.tailscale.com → **Machines**), open your computer's **…** menu → **Share…**, and send them the invite link. They create a free Tailscale account, install Tailscale on their iPhone, and accept it. They reach only that computer.
2. They install the troonooz app (in App Store Connect, add them to an **External Testing** group in TestFlight).
3. They connect the app to your troonooz: send them the **connect link** (`troonooz://connect?server=…`), and one tap on it in a message opens the app, names your server, and connects when they tap **Connect**. On a fresh install they first open troonooz, wait about 10 seconds, swipe it closed and open it again, so it has updated itself (the invite says so): the first time it opens, a new install shows the last build's screens, which may not have the connect screen yet. Or they enter your troonooz address (`tailscale serve status` on your computer shows it) under Settings in the app.

All of this can be done from your iPhone, in the app's **Settings → People → Invite someone**. Once: turn on your External Testing group's **Public Link** in App Store Connect (troonooz → TestFlight → the group → Public Link → Enable), copy it, and tap **Paste the TestFlight link**; after that you never add anyone's email to TestFlight. Then, for each person: **Make their Tailscale invite** (the Machines page; copy the link), **Paste the Tailscale invite**, and **Send the invite**, which opens the Share sheet with one message in which each of their steps is a link to tap, ending with the connect link.

**Without Tailscale.** Once troonooz has a public address ([deploy/README.md](deploy/README.md#take-troonooz-off-the-vpn-a-public-address)), nobody you invite needs Tailscale: **Invite someone** asks for their name and sends one message with two links, one that installs troonooz and one that connects it. The connect link carries a one-time invite (`troonooz://connect?server=…&invite=…`) that their app trades for its own key, kept in the iPhone's Keychain. An app that already reaches troonooz through Tailscale gets its key by itself and then works with Tailscale off. People you invited can start up to `TROONOOZ_DAILY_REVIEWS` reviews in 24 hours (default 40).

Their reviews are paid from your Claude account. **Settings → People** in the app on your iPhone lists everyone who has used your troonooz, with how many quick and thorough reviews each made in the last 30 days, and **Turn off access** stops someone (their reviews stay saved on your computer). To stop sharing altogether, remove the share in Tailscale.

What stays shared: what troonooz has learned (claims, sellers, accounts, stories) still helps everyone's reviews, but an instant match only reuses your own earlier reviews, so a friend's review of something you reviewed runs fresh. The Back Tap shortcut works for everyone (Tailscale says whose review it sent): the one that comes with the app, or, if you saved a link to your own, that one, which only you can change.

If troonooz can't read Tailscale on your computer, it can't tell people apart, and everyone shares one list of reviews (HQ in the app), as before; its startup line says which. Setting `TROONOOZ_OWNER_LOGIN` to your Tailscale account (the email you sign in with) fixes that. `TROONOOZ_PEOPLE=off` turns keeping people apart off.

### Install the browser extension

1. Open `chrome://extensions` and turn on **Developer mode**.
2. Click **Load unpacked** and choose the `extension/` folder.
3. The extension talks to `http://localhost:8787` by default. To use a different server, open the extension's **Settings**. Settings is also where you enter an API token and allow fetching full-resolution originals for right-click image checks.

Ways to use it:

- **Toolbar popup** (<kbd>Alt</kbd>+<kbd>Shift</kbd>+<kbd>T</kbd>) offers *Select a post or area*, *Review this page*, and *Capture a playing video* (5 frames over about 5 seconds).
- **Right-click menu** offers *review this image*, *review this video*, *review "selected text"*, *review this link*, *review this page*, and *select an area*.

Each review opens its live report in a new tab of the web app.

## How it works

```
 screenshots / photos / video / page capture / text / links
        │
        ▼
 Evidence prep (server, no AI)
   • EXIF-orient, fit images to Claude's 2576px / 3.75MP vision limit,
     tile long scrolling screenshots instead of shrinking them
   • sample video frames (browser-side, or ffmpeg on the server)
   • provenance scan: C2PA manifests, IPTC "trainedAlgorithmicMedia",
     generator settings in PNG text chunks, editing software
   • domain registration age via RDAP
        │
        ▼
 Claude (claude-opus-5-5, adaptive thinking, streaming), agentic loop
   • web_search / web_fetch (server tools) to verify claims and vendors
   • inspect_region (our tool) to zoom into the full-resolution original
   • submit_report (JSON schema; validated, with errors sent back for a retry) to finish
        │
        ▼
 Grounding: cited URLs are checked against what the research actually returned
        │
        ▼
 Report saved to data/reports/<id>.json, streamed live to the UI over SSE
```

Key files:

| Path | Purpose |
|---|---|
| `src/analysis/prompts.ts` | System prompt: investigation method, calibration rules, scoring rubric |
| `src/analysis/schema.ts` | Report schema (Zod; converted to the `submit_report` tool schema and used to validate it) |
| `src/analysis/wording.ts` | Keeps "iPhone screenshot" (or any device or screenshot wording) out of report titles and descriptions (the app's `mobile/src/lib/title.ts` also keeps the site out of titles) |
| `src/analysis/analyzer.ts` | The Claude loop: tools, `pause_turn`, refusal/`max_tokens` handling, retries, zoom tool |
| `src/analysis/evidence.ts` | Turns uploads into labeled image blocks and fenced untrusted text |
| `src/analysis/images.ts` | Resizing, tiling, zoom crops (sharp) |
| `src/analysis/metadata.ts` | Provenance and EXIF signals |
| `src/analysis/grounding.ts` | Source-URL ledger and grounding check |
| `src/knowledge/fingerprint.ts` | Image/video/link/text fingerprints and the two-stage image comparison |
| `src/knowledge/base.ts` | SQLite knowledge base: instant matches, entity findings, the claim database, full-text search, RDAP cache |
| `src/knowledge/claims.ts` | The claim database's rules: which claims are the same, and when one is confirmed |
| `src/analysis/alerts.ts` | What a review in progress already knows that changes everything (false claims, untrustworthy sellers) |
| `src/knowledge/findings.ts` | Extracting entities from reports and formatting them for Claude |
| `src/knowledge/triage.ts` | Story triage: the short story check, run alongside each review, that recognizes a story already reviewed |
| `src/server/app.ts` | HTTP API, job runner, SSE |
| `public/` | Web app (vanilla JS, no build step) |
| `extension/` | Chrome MV3 extension |

## Shared knowledge

Every finished report feeds a SQLite database at `data/knowledge.sqlite`. This database is an index built from the JSON reports: delete it, or upgrade to a version with a new database layout, and it is rebuilt from them at the next start. It has three layers.

**1. Instant matches.** Before calling Claude, troonooz fingerprints each item in the submission and looks for an earlier report that covered the same content:

| Item | Fingerprint | Survives | Doesn't survive |
|---|---|---|---|
| Image | 256-bit difference hash to shortlist candidates, then a 320px grayscale thumbnail comparison to confirm | Resizing, recompression, format changes, brightness shifts | Cropping; any changed word, number, or price |
| Video | Hashes of the sampled frames (at least 75% must match) | Re-encoding | Different clips or capture timing |
| Link | Canonical URL (no tracking parameters, `www.`, or fragment) | Tracking codes, http vs https | Different articles |
| Text | SHA-256 of the normalized text (40+ characters; shorter notes are ignored) | Case, punctuation, whitespace | Any wording change |

An earlier report is reused only when **every** fingerprinted item matches and all of the following hold:
- It is the same person's (people you share troonooz with each have their own reviews; see [Share troonooz with someone](#share-troonooz-with-someone)).
- It is recent enough: 24 hours for news, 14 days for sellers, 30 days for media-only reviews.
- Nobody has flagged it as wrong.
- It used web research if the new request does.
- It covered the requested focus.

If an item can't be fingerprinted (for example a blank image), no reuse happens. The user sees an **Already reviewed** card with the earlier result and an **Review again anyway** button, which runs a fresh review without re-uploading. Screenshots of the same post taken on two different phones won't match, because each crops differently; the second layer handles that case.

Why two stages for images: a perceptual hash alone can't tell apart two posts in the same app layout. The text is a sliver of the image and the rest is identical white space, so in testing two different posts were 4 bits apart out of 256. The thumbnail check catches a single changed word or price.

**2. Entity findings.** Each report's conclusions are stored as entities:
- **claims:** verdict, explanation, sources
- **sellers:** keyed by domain
- **accounts and outlets**
- **media:** keyed by fingerprint

Only conclusions are stored, never screenshots or who submitted them, and senders of private messages are not stored as accounts.

New reviews use these findings in two ways:
- **Automatically:** findings tied to the same content or seller domain are added to Claude's evidence as dated "Prior troonooz findings".
- **On demand:** Claude gets a `lookup_prior_findings` tool (full-text search) and is told to use it before web searching for the main claims, sellers, and accounts.

Findings are presented as dated leads with agreement counts (for example "seen in 3 checks: contradicted ×3"). Claude is told to re-verify anything stale, thin, disputed, or about a developing story.

**3. Stories.** A story groups every review of the same claim, event, piece of media, or offer. Screenshots of one widely shared post taken on different phones, or a hoax photo reused with a new caption, end up as one story. Each report shows its story's other reviews under **Related reviews**.

Stories need reading, not just fingerprints. So when the database holds at least one story, a short **triage** call to Claude (`TROONOOZ_TRIAGE_MODEL`, Claude Haiku 5.5 by default, low effort, images at most 1568px) runs alongside the full review, so it adds no wait:
1. Claude describes the material (summary, claims, named entities, search terms) and calls `find_stories`, which searches the story database. If nothing is similar, triage ends after this one call.
2. If there are candidates, Claude sees each one's summary, verdict, and thumbnail, and calls `report_story_match` with a confidence. The submitted images are read from the prompt cache on this turn.
3. With a **high**-confidence match to a story that is fresh, undisputed, used web research if the new request does, and covered the requested focus, the fresh review stops and the user sees **Already reviewed: same story** with the latest result and an **Review this one anyway** button. If the fresh review is already writing its report by then, it finishes instead and joins the story.
4. Otherwise, a **high** or **medium** match is passed to the full review as context (from the start if triage has answered by then, else at the review's next turn, if it takes one), and with high confidence the new report joins that story.

Reports also join a story automatically when they share a link, text, image, seller website, or identical claim with one of its reports. Triage is only an optimization: if it fails, the full review runs as usual.

Each triage call has a cost (small on Haiku), and when it finds a match during a fresh review, the part of that review already done is paid for too. Watch the `triage:` lines in the server log (candidates, verdict, seconds, tokens). Turn it off with `TROONOOZ_STORY_TRIAGE=off`; the deterministic story grouping keeps working without it.

**4. The claim database.** Every factual claim a review rates is kept in the database with its rating, what the evidence showed, and the pages that settled it (`src/knowledge/claims.ts`). A claim counts as **confirmed** (true or false) when every review that rated it settled it the same way, at least one of them had web research, a source its research really surfaced, and wasn't low-confidence, none was flagged as possibly wrong, and the newest is at most 90 days old (180 when two or more reviews agree). The same claim in other words still matches, but the test is strict on purpose: the same numbers ("5 dead" is not "50 dead") and the same way round ("is real" is not "is not real").

When a new review's material makes a confirmed claim, two things happen:
- **The reader is told at once.** HQ's in-progress block in the app shows it over the key findings ("⚠ False claim: Shark swam on I-95 · known since Dec 9"), along with anything else already known that changes everything: a seller earlier reviews found untrustworthy, a store website registered in the last 60 days, and, as the report is written, each claim it finds false, a likely-scam or high-risk seller, a poor product, and a manipulated, fabricated, or out-of-context picture (`src/analysis/alerts.ts`; `alerts` in `GET /api/jobs`).
- **Claude is told, so it doesn't research it again.** The confirmed claims go into the evidence as a "Claim database" block with their sources: from the start when they're known by then (pasted text, a page, a link), or at the review's next turn when the story check recognized them from a screenshot (the story check's description of the material is what's looked up). A quick review of a screenshot usually takes a single turn, so there the gain is the alert within seconds, not a shorter review.

The same alerts ride on the iPhone's notification (first line before the verdict, under the verdict's headline after it; two at most), and the finished review keeps them (`alerts` on its record) and lists them right under its headline: what its report found, and what was known beforehand only where the report bears it out (`finalAlerts`).

`GET /api/claims` lists the database (newest first; `?q=` searches it), and `GET /api/health` counts it (`knowledge.claims`, `knowledge.settled_claims`). The server log notes each hit (`claim database: 1 confirmed claim(s) … known from the story check, 3.2s in`). It is built from the stored reports, so reviews made before it are in it too.

**Feedback / Input** (in the app; **Report a problem** on the website). The button on each report asks what looks wrong and marks the report as disputed. A disputed report is never reused for an instant match, and its findings carry a warning when they come up in later reviews.

The database also caches domain-registration (RDAP) lookups for 7 days. Turn the whole feature off with `TROONOOZ_KNOWLEDGE=off`.

## Speed

Every report records where its time went: preparing evidence, looking for earlier reviews, researching, writing the report, the story check that ran alongside, and each model turn. The breakdown appears under **How this review was done** and in the server log, for example:

```
done in 34.2s (quick: prepare 1.1s, earlier reviews 0.0s, research 24.5s, writing 6.6s; 2 turns, 1 searches; story check 3.9s alongside)
turns: 1: 14.8s (sent 412 KB, API answers 0.7s, reply begins 0.9s, first block 6.4s, reads 21480, writes 2210 tokens, web_search+submit_report)
```

Each turn shows how long it took, how much troonooz sent (the whole conversation so far, images included, sent again every turn), when the Claude API answered the request (a long wait here is uploading what was sent, Anthropic's queue, or automatic retries), when Claude's reply began (a long wait between the two is time before Claude runs at all: a busy model, or Anthropic starting a code sandbox), when its first block began (thinking that isn't shown counts here), how many tokens it read and wrote (thinking included), which tools it called, and whether its report had to be fixed (`report fixed`: small format slips fixed by troonooz; `report rejected`: sent back to Claude). Whenever the Claude API answers with an error, such as a rate limit (HTTP 429) or "overloaded" (529), the log says so, with how long it asked to wait; the SDK retries those by itself. To see the breakdown of recent reviews on Windows, run this in PowerShell from the troonooz folder:

```powershell
Get-ChildItem data\reports\*.json | Sort-Object LastWriteTime -Descending | Select-Object -First 10 | ForEach-Object { $r = Get-Content $_.FullName -Raw | ConvertFrom-Json; $t = $r.timing; [pscustomobject]@{ When = $_.LastWriteTime.ToString('MMM d h:mm tt'); Mode = $r.input.mode; Total = [int]($t.total_ms/1000); Research = [int]($t.research_ms/1000); Writing = [int]($t.writing_ms/1000); Turns = $r.turns; Tokens = $r.usage.output_tokens; Lookups = ($r.research.lookups | Measure-Object).Count; Searches = ($r.research.queries | Measure-Object).Count } } | Format-Table -AutoSize
```

And each turn of the last 4 reviews:

```powershell
Get-ChildItem data\reports\*.json | Sort-Object LastWriteTime -Descending | Select-Object -First 4 | ForEach-Object { $f = $_; $r = Get-Content $f.FullName -Raw | ConvertFrom-Json; $n = 0; foreach ($t in $r.timing.turns) { $n++; [pscustomobject]@{ When = $f.LastWriteTime.ToString('h:mm tt'); Turn = $n; Seconds = [math]::Round($t.ms/1000,1); SentKB = $t.sent_kb; Answered = [math]::Round($t.answered_ms/1000,1); Begins = [math]::Round($t.ready_ms/1000,1); Starts = [math]::Round($t.first_ms/1000,1); Reads = $t.input_tokens; Tokens = $t.output_tokens; Report = $t.report; Tools = ($t.tools -join ' + ') } } } | Format-Table -AutoSize
```

What was wrong with each report troonooz fixed or sent back to Claude, for the last 10 reviews:

```powershell
Get-ChildItem data\reports\*.json | Sort-Object LastWriteTime -Descending | Select-Object -First 10 | ForEach-Object { $f = $_; $r = Get-Content $f.FullName -Raw | ConvertFrom-Json; foreach ($t in $r.timing.turns) { if ($t.report_issues) { "$($f.LastWriteTime.ToString('h:mm tt')) $($t.report): $($t.report_issues)" } } }
```

What makes reviews faster or feel faster:
- **Small uploads:** every turn sends Claude the whole conversation again, images included. A phone screenshot with a photo in it is about 3 MB as PNG, so it is sent as a high-quality JPEG (quality 90, full color resolution, a few hundred KB) whenever that is smaller; text-only screenshots stay PNG, which is smaller for them. Zoom-ins (`inspect_region`) stay PNG. A quick review also sends fewer pixels (`TROONOOZ_QUICK_IMAGE_MP`, 1.2 megapixels: a phone screenshot at about 743×1612): a screenshot with a photo in it went from about 530 KB to about 290 KB a turn, about a second less on a home upload.
- **Quick review** (a choice on the form, a checkbox in the extension popup, and the default for the iPhone shortcut): Claude Haiku 5.5 instead of Opus, low effort, at most 2 searches and 1 page read, searched directly (no dynamic filtering: Claude sifting results with code in a sandbox Anthropic starts for the request, which helps when there is a lot to sift; in December 2026 the two quick reviews that used it started 18–26 seconds late, the two that didn't, 4 seconds), no zooming, no `lookup_prior_findings` (related earlier findings are still added to the evidence; a lookup cost a whole extra turn), and a very short report (at most 3 key issues and 2 claims, no background sections). A quick result is never reused for someone who asks for a thorough review.
- **Report fixes without a rewrite:** a report with small format slips (a missing `""` or `[]`, `null` where text belongs, a number sent as text, "Mostly trustworthy" for `mostly_trustworthy`) is fixed by troonooz (`src/analysis/repair.ts`) instead of going back to Claude, which rewrote the whole report each time (20–35 seconds on Haiku). Anything it can't fix (an unknown rating, a missing score) still goes back, with only the problems that are left.
- **Garbled reports:** the report streams in as Claude writes it, and in that mode the API passes Claude's JSON through unchecked, so now and then it can't be read at all. Small JSON slips (a quote inside a text left unescaped, `\'`, a raw line break, a comma before a closing bracket) are fixed by troonooz (`src/analysis/jsonfix.ts`; `report fixed` in the log, with `JSON:` and what was wrong). When it can't be fixed, the log says what was wrong and where (`report came back as JSON that couldn't be read: …`; `report garbled` in the turn list), and Claude is asked once more with the API checking the report's JSON this time (standard streaming: the briefing fills in a part at a time instead of word by word), because the same request again tends to come back garbled the same way. A quick review that still can't produce a readable report is retried on Opus, as a declined one is.
- **Story check alongside the review:** the triage call above runs at the same time as the review instead of before it.
- **Fast mode** for Claude Opus 5.5 (thorough reviews, and a quick review retried on Opus after Haiku declined it or couldn't write a readable report): Claude writes up to 2.5 times faster, at twice the price per token (fast mode speeds up writing, not the wait before Claude starts). When fast mode is busy (HTTP 429 or 529), troonooz runs at standard speed for a while (the server log says so). Turn it off with `TROONOOZ_FAST_MODE=off`.
- **Early verdict:** the report schema puts the verdict first, then the briefing in the order it shows. While Claude writes the report, the score, verdict, headline, and synopsis appear as a **Preliminary result**, before the full report is finished. These drafts are streamed live but not kept in the job history. The iPhone's notification turns into the verdict as soon as its rating, score, and headline are written, before the rest of the report (for a quick review, several seconds sooner); the finished review then replaces it without a sound, unless the verdict changed.

### Design choices worth knowing

- **Prompt-injection resistance.** Page text, captions, and pasted content go into fenced blocks marked as untrusted. The model is told never to follow instructions inside them, and to report any attempt as a red flag.
- **Calibration over confidence.** The prompt separates "unverifiable" from "false" and treats missing metadata as no evidence either way. It also asks for "inconclusive" when the visual signals are weak.
- **Refusal fallbacks.** Requests send `fallbacks: "default"` (beta `server-side-fallback-2026-07-01`). If the model declines on a safety-classifier false positive, the API re-runs the request on a fallback model. Set `TROONOOZ_FALLBACKS=off` if a proxy in front of the API rejects the beta.
- **Prompt caching.** The system prompt and tools are byte-stable and cached. The evidence turn is cached too, so continuation turns (after searches or zooms) re-read the images from cache.

## Configuration

All settings are environment variables; `.env` is loaded automatically. See `.env.example`.

| Variable | Default | Meaning |
|---|---|---|
| `ANTHROPIC_API_KEY` | – | Claude API key (or `ANTHROPIC_AUTH_TOKEN` / an `ant auth login` profile) |
| `PORT` / `HOST` | `8787` / `127.0.0.1` | Listen address |
| `TROONOOZ_API_TOKEN` | – | Require `Authorization: Bearer <token>` on `/api` (set this before exposing the server) |
| `TROONOOZ_PEOPLE` | `on` | Keep the reviews of people you share this computer with (through Tailscale) apart from yours and each other's |
| `TROONOOZ_OWNER_LOGIN` | – | Your Tailscale account (comma-separated if several), when troonooz can't read it from Tailscale |
| `TROONOOZ_PUBLIC` | `off` | troonooz has a public address (off the VPN): a request with no personal key and no Tailscale identity is refused instead of being taken as yours. `deploy/go-public.sh` sets it |
| `TROONOOZ_DAILY_REVIEWS` | `40` | The most reviews someone other than the owner can start in 24 hours (`0`: no limit). The owner has no limit |
| `TROONOOZ_MODEL` | `claude-opus-5-5` | Model |
| `TROONOOZ_EFFORT` | `high` | Effort for thorough reviews: `low` · `medium` · `high` · `xhigh` · `max` |
| `TROONOOZ_QUICK_MODEL` | `claude-haiku-5-5` | Model for quick reviews (thorough reviews use `TROONOOZ_MODEL`). If it declines a review, troonooz retries on `TROONOOZ_MODEL`. |
| `TROONOOZ_QUICK_EFFORT` | `low` | Effort for quick reviews |
| `TROONOOZ_QUICK_SEARCHES` | `2` | Web searches allowed in a quick review (it also reads at most 1 page and doesn't zoom) |
| `TROONOOZ_QUICK_IMAGE_MP` | `1.2` | The largest picture a quick review sends Claude, in megapixels (0.3–3.75; thorough reviews send up to 3.75). A phone screenshot is about 3, so it's sent at about 40% of its pixels: about half the upload, text still easy to read |
| `TROONOOZ_ASK_MODEL` | `claude-opus-5-5` | Model that answers **Ask AI** questions about a finished review. `claude-haiku-5-5` makes each answer a fraction of a cent instead of a few cents |
| `TROONOOZ_ASK_EFFORT` | `low` | Effort for Ask AI answers |
| `TROONOOZ_FIND_MODEL` | the quick model | Model that looks up **Similar Products** (with prices and AI Value) and **Trending Posts** after a review. Each look-up costs a few cents, mostly its web searches (a cent each) |
| `TROONOOZ_PRODUCTS_EFFORT` | `high` | Effort for Similar Products (each batch of five) |
| `TROONOOZ_FIND_EFFORT` | `low` | Effort for Trending Posts |
| `TROONOOZ_FIND_EARLY` | `on` | Find them ahead of time: the first five Similar Products when a review is done, five more when it's opened and after each Show More, and Trending Posts when it's opened (and five more once Trending Posts is tapped, and after each Show More), so each is ready when tapped. `off`: only when tapped (cheaper if you rarely open them, but you wait about half a minute each time) |
| `TROONOOZ_FEED_HOURS` | `8` | How many hours HQ's Trending feed (recent stories chosen from what you've reviewed) is kept before it's found again the next time HQ is opened. Each look-up costs a few cents (up to 5 web searches, on `TROONOOZ_FIND_MODEL`). The feed starts with 10 stories (one more look-up, up to 3 searches, when the first leaves fewer), and scrolling past its bottom adds five more at a time, up to 40 (up to 3 searches, a few cents each time). Opening a story on the feed looks it up once (its key points and how other sources headlined it: up to 3 web searches, a few cents) and keeps it. `0` turns the feed off |
| `TROONOOZ_TROOLIES_HOURS` | `20` | **Troolies**, the game at the bottom of the iPhone app's Settings, comes with its own stories. For people who play, troonooz also finds a few from this week's news, at most once in this many hours: once to write them, once more to check them without being told the answers, and once to read what they tell against the pages they rest on (up to 12 searches in all, about 13 cents at most). Nothing is looked up when nobody plays. `0`: only the stories it comes with |
| `TROONOOZ_TROOLIES_MODEL` | the find model | Model that finds and checks them (always at high effort) |
| `TROONOOZ_FAST_MODE` | `on` | Run Claude Opus 5.5 in fast mode (faster writing, twice the price per token) |
| `TROONOOZ_FALLBACKS` | `on` | Server-side refusal fallbacks |
| `TROONOOZ_WEB_SEARCH_MAX_USES` | `8` | Searches per review (0 disables) |
| `TROONOOZ_WEB_FETCH_MAX_USES` | `5` | Page fetches per review (0 disables) |
| `TROONOOZ_MAX_ZOOMS` | `6` | `inspect_region` calls per review (0 disables) |
| `TROONOOZ_RDAP` | `on` | Domain-age lookups via rdap.org |
| `TROONOOZ_KNOWLEDGE` | `on` | Shared knowledge: instant matches, earlier findings, and stories |
| `TROONOOZ_STORY_TRIAGE` | `on` | Short story check, alongside each review, that recognizes a story already reviewed from a different screenshot |
| `TROONOOZ_PUSH` | `on` | Notify the troonooz iPhone app when reviews started from it finish (through Expo's push service) |
| `TROONOOZ_PUSH_STAGE_SECONDS` | `5` | While such a review runs, its notification pops up again at each new stage, at most this often (0: only the verdict). No more stages once the verdict is written, which shows as soon as Claude writes it |
| `TROONOOZ_TRIAGE_MODEL` | `claude-haiku-5-5` | Model for story triage (always low effort; runs alongside the review) |
| `TROONOOZ_MAX_FILES` / `_MAX_FILE_MB` | `20` / `100` | Upload limits |
| `TROONOOZ_MAX_IMAGES` | `40` | Images sent to Claude per review (after tiling and frame sampling) |
| `TROONOOZ_VIDEO_FRAMES` | `8` | Frames sampled per server-processed video |
| `TROONOOZ_MAX_CONCURRENT` | `6` | Concurrent reviews (more get HTTP 429) |
| `TROONOOZ_SHUTDOWN_SECONDS` | `120` | On a stop or restart, how long running reviews may take to finish first (new ones get HTTP 503 meanwhile). A second Ctrl+C stops at once |
| `TROONOOZ_DATA_DIR` | `data` | Where reports are stored |
| `TROONOOZ_PUBLIC_URL` | – | Address put in links for other apps (the iPhone Shortcut). Worked out from each request when unset. |
| `TROONOOZ_DEMO` | `0` | Fixed sample reports, no API calls |

## API

`POST /api/analyze` takes `multipart/form-data` and returns `202 {id, events_url, report_url, view_url, open_url, app_url}`. `open_url` is an absolute link to the live report in the web app; `app_url` (`troonooz://report/<id>?server=<this server>`) opens it in the iPhone app.

| Field | Type | Notes |
|---|---|---|
| `files` | file (repeatable) | Images or videos |
| `frames` + `frame_info` | files + JSON array | Pre-extracted video frames, with `[{video, time, duration}]` in the same order |
| `text` | string | Pasted post text or context |
| `urls` | JSON array or newline list | Links to review |
| `image_urls` | JSON array | Remote images. The Claude API fetches these; this server never does. |
| `page` | JSON | Browser capture: `{url, title, site_name, description, author, published, canonical, lang, selection, text, capture_mode}` |
| `focus` | JSON array | Any of `news`, `vendor`, `media`. Empty means review everything relevant. |
| `web` | `true`/`false` | Live web research (default `true`) |
| `mode` | `thorough`/`quick` | Quick: medium effort, at most 3 searches and 1 page read, no zooming, shorter report (default `thorough`) |
| `reuse` | `true`/`false` | Allow an instant match with an earlier report (default `true`) |
| `source` | `web`/`extension`/`shortcut`/`app`/`api` | Where the request came from |

Other endpoints:

- `GET /api/jobs/:id/events` is a Server-Sent Events stream of `progress` events (`status`, `thinking`, `search`, `fetch`, `lookup`, `zoom`, `writing`, `draft`, `fallback`) that ends with `done`, `match` (an earlier report covers this content), or `error`. Each event has an `id`, so a reconnecting client resumes where it left off. `draft` events (the verdict while the report is written) are live only and carry no `id`. Because `EventSource` can't send headers, this endpoint also accepts the token as `?token=`.
- `GET /api/jobs/:id` returns the job's `status` (`running`, `done`, `matched`, or `error`), its `events`, and, while it runs, the newest verdict `draft`. The iPhone app polls this instead of using the event stream.
- `GET /api/reports/:id` returns the full record (report, inputs, thumbnails, automated signals, research log, token usage) and its `story` (other reviews of the same story); for a review still being written it answers `202 {"status": "running"}`. `GET /api/reports` lists recent reports (`?limit=` up to 1000, 50 by default; `?q=shark facebook` lists only those with every word in their title, headline or site, for the app's search box), `GET /api/reports/:id/original` returns the screenshot or photo a report was made from, full size (404 for reports from before December 2026, links, and videos), and `DELETE /api/reports/:id` deletes one.
- `POST /api/scan` is for one-tap clients such as the iPhone Shortcut. The body is a raw screenshot (or a shared link or text as `text/plain`, or the same form as `/api/analyze`). Options go in the query string: `mode` (default `quick`), `focus`, `web`, and `reuse`. It returns the same JSON as `/api/analyze`, including `open_url` and `app_url`.
- `POST /api/jobs/:id/rerun` runs a fresh review on content from a matched job, or tries a failed review again (the iPhone app's **Try again**), without re-uploading it. A failed review keeps what it needs for an hour, until troonooz restarts; tried again while its last try is running or done, it answers `200` with that try instead of starting another. It answers `404` when the content is gone or never arrived.
- `GET /api/reports/:id/related` returns the two umbrella trees the iPhone app showed above a review until December 2026 (kept for older app versions): `recent` (the last 5–10 reviews from the past 24 hours, or the newest 5) and `similar` (reviews sharing its story, picture, seller, website, topic, or kind of thing, strongest first, each with its `reasons`). See `src/server/related.ts`.
- `POST /api/reports/:id/dispute` with `{"note": "..."}` flags a report as possibly wrong.
- `POST /api/reports/:id/ask` with `{"question": "...", "history": [{"role": "user" | "assistant", "text": "..."}]}` answers a question about a finished review (the iPhone app's **Ask AI**): `{"answer": "...", "links": [{"title", "url"}]}`. Claude reads the review's report and picture and may search the web twice. Demo mode gives a sample answer.
- `POST /api/reports/:id/refocus` with `{"focus": "..."}` reviews a finished review's material again about something else (the iPhone app's **Correct the focus of this review**), as a new review: it answers `202` with the new job's links, as `/api/analyze` does. The report's `other_foci` lists 1–3 suggestions. It answers `409` when troonooz didn't keep the screenshot, links or text the review was made from.
- `GET /api/reports/:id/products` and `GET /api/reports/:id/trending` return the review's **Similar Products** (`{"status": "done", "products": {"original", "products": [{name, brand, type, price, url, site, link, image, rating, reviews, quality, why, ai_value}], "shown", "ready", "more"}}`: the products shown so far; `ready` more are found ahead, and `more` says whether Show More can add any) or **Trending Posts** (`{"status": "done", "trending": {"posts": [{title, source, what, url, site, kind, posted, engagement}], "shown", "ready", "more"}}`, the same way), looking them up the first time (it takes about half a minute) and keeping them with the review. With `?start=view` the look-up only starts, and the answer is `202 {"status": "finding"}` at once. Asking for Similar Products starts finding the next five ahead, and so does asking for Trending Posts without `?start=view`. `POST /api/reports/:id/products/more` and `POST /api/reports/:id/trending/more` show the next five (found ahead when they could be, else found now) and return the list.
- `GET /api/troolies` returns this week's stories for **Troolies**, the iPhone app's game: `{"stories": {"claims": [{id, say, troo, trick, level, punch, story, emoji, topic, source, added_at}], "trios": [{id, title, says, trick, …}], "bosses": [{id, title, intro, steps, …}]}, "found_at", "finding"}`. Asking for them counts as playing: when the last look-up is older than `TROONOOZ_TROOLIES_HOURS`, new ones are found in the background (`finding`; ask again in a few seconds). They're the same for everyone on the server.
- `GET /api/troolies/picture?url=` returns the picture a story's own page names for itself, for Troolies' answer cards: `{"image": "https://…"}`, or `null` when it has none that looks like a photo. Your server reads the page (public https pages only, the top of the page, at most 240 an hour) and keeps the address for 30 days; no Claude and no cost.
- `POST /api/jobs/:id/cancel` cancels a review in progress (HQ's orange ✕): it ends at once with `error_code` `cancelled`, Claude stops, and nothing is kept; `409` when it has already finished.
- `GET /api/jobs` lists reviews running now or just finished, for the iPhone app's status bar and HQ's in-progress line; a running one carries its `subject` (what it's about) as soon as Claude has written it, its `findings` (each key issue's `label` and `text`, the last perhaps still being written) as they're written, and its `verdict` (`rating`, `trust_score`, `headline`, `tag`) as soon as Claude has written that.
- `GET /api/setup` returns `{"shortcut_url": …, "last_shortcut_at": …}`: the iCloud link to the Back Tap shortcut made for this server (or `null`), which the iPhone app's Set up screen turns into a one-tap button, and when the shortcut last sent a review for the person asking. `PUT /api/setup` with `{"shortcut_url": "https://www.icloud.com/shortcuts/…"}` saves it (`null` forgets it); once one is saved, only the owner can change it.
- `GET /api/health` returns the server status, including knowledge-base counts and `you` (whether the person asking is the owner, and whether their access is off).
- `GET /api/people` returns who is asking (`you`: `owner`, `name`, `scoops`, `last_30_days` with `quick` and `thorough` counts) and, for the owner, `separating` (whether troonooz can tell people apart) and everyone they share troonooz with (`people`: `id`, `name`, `login`, `first_seen`, `last_seen`, `blocked`, and the same counts). `PUT /api/people/:id` with `{"blocked": true}` turns someone's access off (`false` turns it back on); only the owner can.
- Every route shows and changes only the asking person's own reviews, running reviews, and devices (see [Share troonooz with someone](#share-troonooz-with-someone)); someone else's answer 404.

Example:

```bash
curl -F files=@post.png -F 'focus=["news"]' http://localhost:8787/api/analyze
```

## Privacy and security

- Submitted content and screenshots go to the Anthropic API for analysis. With RDAP on, the domain names of submitted links also go to rdap.org.
- When the iPhone app has notifications on, the progress steps (such as search queries), verdict, and headline of each review started from the iPhone pass through Expo's push service and Apple's to reach the phone. Turn this off with `TROONOOZ_PUSH=off`.
- Reports, including small thumbnails, are stored as JSON files in `TROONOOZ_DATA_DIR` on your server, and the screenshot or photo each review was made from is kept full size in its `originals` folder (deleting a report deletes it too).
- With shared knowledge on, findings from one person's reviews (claims, sellers, accounts, media verdicts, stories) inform other people's reviews on the same server. Each person sees only their own reviews, and instant matches only reuse their own (see [Share troonooz with someone](#share-troonooz-with-someone)). Everyone's reviews are stored on the computer running troonooz, where its owner could read them. Keep that in mind before letting people you don't know use one server.
- The extension sends data only when you click one of its actions, and only to the server address you configured.
- The server listens on localhost by default. Before exposing it, set `TROONOOZ_API_TOKEN`, because every review spends API credits.
- The web UI renders all model output and page content as text (never as HTML) under a strict Content-Security-Policy, and only http(s) links are made clickable.

## Limitations

- troonooz cannot run a reverse image search. Provenance relies on web search for the scene or event, on metadata, and on visual inspection.
- AI-image and deepfake detection by inspection is probabilistic. A clean result is not proof of authenticity, and the reports say so.
- For video, troonooz sees sampled frames only, so motion, audio, and lip-sync are not evaluated.
- Social platforms strip metadata, so most screenshots carry no provenance signals.
- Results depend on what is findable on the web at the time of the review. Breaking news may simply be unverifiable yet.

## Development

```bash
npm test            # vitest: schema, metadata, imaging, fingerprints, knowledge base, grounding, analyzer loop (scripted model), HTTP API, ffmpeg
npm run typecheck
npm run build
```

The iPhone app has its own tests: `cd mobile && npm install && npm test && npm run typecheck`.

The analyzer takes a `Streamer` function, so tests and demo mode can substitute a scripted model (`src/analysis/demo.ts`, `test/helpers.ts`). The real implementation wraps `client.beta.messages.stream(...)`.
