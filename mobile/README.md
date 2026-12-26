# troonooz for iPhone

The troonooz app shows each review in 3D, in a starry sky that turns with it, every block of text on a thick see-through glass screen. A finished review is one screen: what was reviewed at the top, titled like a newspaper headline ("Dallas Airport iPad Theft"), with the verdict in a few words under the title ("True story • wrong date"), how sure troonooz is and when it ran under that ("High confidence · Dec 5, 9:35 PM"), and its score beside them (the only one it shows, with no circle, weighted upward so a middling 50 reads as 75), and under that title a briefing made to fit on one phone screen: the headline, a brief synopsis, the key issues (each with the site that backs it), reviews (or, for posts and stories, what others say), and the bottom line (and, for products, a link to the product page, with a warning when the score is below 86), with **Sources** under it to fold out the sources it used, in light blue (tap one to open it). The synopsis always shows in full; longer parts end in a light-blue "…" that you tap to read the rest. Under that screen hang two smaller glass screens on 3D pipes laid out like a family tree, all the same width, running only straight down and straight across: **Ask AI**, and **Similar Products** (for products, stores, and ads) or **Trending Posts** (for articles, posts, and claims). Tap one and, with the review staying where it is, its briefing folds away and that screen grows out of it across the phone, its pipe lit violet to blue and the other one faded: Ask AI is a chat about the review, with three suggested questions to tap and a box to type your own, and for posts and products **Correct the focus of this review**, which offers 1–3 other things it could have been about and a box to write your own, then reviews it again about that as a new review; Similar Products is a table of the reviewed product on its maker's site and five similar products from other brands, each with its picture, "Brand: type", price, and AI Value (1–10), and a Show More button that adds five more (found ahead, so they're usually there at once); Trending Posts is a short feed of 3–5 pages and social posts people are sharing (each about a different but similar story, at most two from any one source), each as its headline and who posted it, in at most two lines ("Shark photo is from 2011 — AP News") with when it was posted, what it adds, and how widely it's shared under it, and a Show More button that adds five more. Tap its ✕ or the review's own screen to close it and go back up to the review (the spheres at the top go to HQ); tapping the open one again just presses it in. Tap the picture at the top to see the original screenshot. Drag the screen to turn and tip it a little (the stars sweep past behind it, as if the whole sky turned); it turns back to face you when you let go. **Feedback / Input** sits at the bottom of the screen. The menu button (the three gray bars, top right) is on every screen, and **HQ** (top left, never Back; called Home until December 2026) lists your past reviews, each on one line (a small picture, when it ran, the title, and the score), product reviews in light purple and post reviews in light blue, under a search box that finds reviews by any words in their title, headline, site or date; each row starts with when it ran ("12/09 5:34pm"). Reviews in progress have no screen of their own: the top of HQ shows them in a block five lines tall: each one's title as soon as troonooz has named it ("Review in progress: Shark on Flooded I-95", on two lines when it needs them), the newest one's key findings as they're written, newest first ("**Photo origin:** First posted in 2011…"), and on the last line how long it has run and what it's doing ("24s · Searched: “shark flooded highway”"), with three small spheres at the right growing and shrinking one after another, and an orange ✕ at its left that asks "Cancel Review?" (tap **Yes** to stop it on your server; the line then says "Cancelled review: …" until you tap its ✕ again). Starting a review (Back Tap, Share) shows it there. With none in progress, it has no words, just the three spheres, larger, floating slowly in its middle. The spheres stand for HQ's three sections, lined up side by side: blue on the left for **Posts** (post reviews only), green in the middle for **HQ** (every review), purple on the right for **Products** (product reviews only). The one for the section you're on is enlarged, with its name above it in futuristic lettering ("POSTS", "HQ", "PRODUCTS"); tap a sphere, or swipe left or right across them, to change section, and tap the enlarged one to jostle them. When a review finishes while you're on HQ, its words move down from the line to the top of the list as its new row's glass fades in behind them, the rows under it sliding down to make room; a new review's row glows 50% brighter, with a sparkle at its top-left corner, until you open it. Scroll to the bottom of the list and 20 more load, with three small spheres pulsing in turn and "More loading..." under them. HQ has no status banner, so its list never jumps. HQ floats in the same starry sky as the reviews, each row a glass slab as see-through as a review's screen, with the stars drifting behind the list as it scrolls. A review pops out of its row: tap a row and its glass screen, the color of its row, grows out of the row to the top of the page while the list behind pulls back and dims, as a story on HQ's feed does, and there it unfolds into its briefing, the way it does when Similar Products or Trending Posts closes; going back to HQ (a sphere at the top, or a swipe across the review), the review folds up into its headline, which sinks back into its row. Scores are red (0–50), orange (51–70), yellow (71–85) or green (86–100), shaded within each. Settings has a yellow back arrow on the left of its title bar, and a **Sound** switch as its first card, on to begin with: troonooz has a low sci-fi hum in the background, a soft pulse while a review is in progress, a boop when it's done, a soft zap when you tap a screen, a futuristic zap when you go to a new screen, and a whoosh when a screen expands or minimizes, all quiet, following the iPhone's silent switch and volume buttons, playing alongside your music, and stopping when troonooz leaves the screen. Once double-tap reviews are fully set up, Settings' Double-tap review card folds down to "Shortcut setup complete!" with an **Edit** button that opens it again. There is no title bar: the spheres float at the top of every page in the same starry sky. The app opens on HQ, on the page the last review is on (Posts or Products), with HQ's stories preloaded behind it, and goes to HQ as soon as a new review starts. Settings is the only place with a status bar at the top. It talks to your own troonooz server (the one running on your computer), so set that up first: see **Scan your iPhone screen** in the [main README](../README.md).

It's built with [Expo](https://expo.dev) (React Native). You don't need a Mac: Expo's cloud service (EAS) builds the iPhone app and sends it to TestFlight.

## Try it now with Expo Go (free, no Apple account)

This runs the app from your computer, so it's for trying it out. Back Tap can't open it this way (the Shortcut's `troonooz://` links only work in the installed app), but everything else works.

1. On your iPhone, install **Expo Go** from the App Store.
2. On your computer, in PowerShell, from the troonooz folder:
   ```
   cd mobile
   npm.cmd install
   npx.cmd expo start
   ```
3. With your iPhone on the same Wi-Fi as the computer, scan the QR code with the Camera app. troonooz opens in Expo Go.
4. Tap the menu button (the three gray bars, top right) to open **Settings**, and enter your troonooz address (the `https://….ts.net` address from the Phone page), then **Save and test**.

## Install it on your iPhone with TestFlight

You need:
- An **Apple Developer Program** membership ($99 a year): [developer.apple.com/programs](https://developer.apple.com/programs/). Enrolment can take a day or two.
- A free **Expo account**: [expo.dev/signup](https://expo.dev/signup).

Steps, in PowerShell from the troonooz folder:

1. **Your app's ID** is `com.troonooz.app` (`ios.bundleIdentifier` in `mobile/app.json`), and the Expo project ID is already filled in. Apple ties the app to this ID for good, so change it only before your first build, if at all.
2. **Install and sign in:**
   ```
   cd mobile
   npm.cmd install
   npx.cmd eas-cli@latest login
   ```
3. **Build the app in the cloud:**
   ```
   npx.cmd eas-cli@latest build --platform ios --profile production
   ```
   The first time, it asks you to sign in to your Apple account so it can create the certificates the app needs (let it, and let it generate anything it offers to). The build takes about 10–20 minutes; the command shows a link where you can watch it.
4. **Send it to TestFlight:**
   ```
   npx.cmd eas-cli@latest submit --platform ios --latest
   ```
   This uploads the build to App Store Connect, creating the app there if needed. Apple then processes it (usually 10–30 minutes) and emails you.
5. **Install it:** on your iPhone, install **TestFlight** from the App Store. In [App Store Connect](https://appstoreconnect.apple.com) → your app → **TestFlight**, add yourself under **Internal Testing**. Open the invitation on your iPhone and tap **Install**.
6. **Point your Shortcut at the app:** in the Shortcuts app, open your troonooz shortcut, and in **Get Dictionary Value** change the key from `open_url` to `app_url`. Now Back Tap opens reviews in troonooz. The first one also tells the app your server's address.

To update the app later, repeat steps 3 and 4 (the build number goes up by itself), or set up automatic updates below.

If your troonooz server uses an API token, enter it in the app's Settings. It's kept in the iPhone's Keychain and only sent to that server.

### Connecting the app to a server

A new copy of the app opens on **Connect to a troonooz server**, with a link for each step: **Get Tailscale** (its App Store page), then **Enter server address** (Settings). Nobody has to type the address, though: a **connect link**, `troonooz://connect?server=your-computer.your-tailnet.ts.net`, opens the app on a screen that names the server and asks before anything is saved (**Connect**, or **Switch to …** when the app already uses another server), checks that it answers as troonooz, and then offers **Set up double-tap reviews**. If the server can't be reached, it says to check Tailscale and has a link to it. A fresh TestFlight install runs the last build's screens the first time it opens and picks up quick updates on the next open, so until a build includes the connect screen, a new tester opens troonooz, waits about 10 seconds, swipes it closed and opens it again before tapping the link; the invite tells them to. The owner gets the link from **Settings → People → Invite someone** (see [Share troonooz with someone](../README.md#share-troonooz-with-someone)).

## Double-tap and Share

Once troonooz is installed from TestFlight, there are two ways to review what's on screen without opening the app first:

- **Double-tap the back of the iPhone (Back Tap).** The first time troonooz opens, it asks to send notifications. Each time it opens (or you come back to it after 5 minutes away) while a step still needs doing, a reminder pops up with the checklist, what's done (✓) and what's still needed, over **Finish setting up**, **Not now** and **Don't remind me**, which stay in view under the list. It never pops up while a review is running. Any time after, tap the menu button (the three gray bars, top right): the **Double-tap review** card shows each step with a ✓ when it's set up. **Every step that isn't done has its own link under it**, on the card and on the reminder (the owner asked for a link for each step in December 2026): one tap does the step, or as much of it as iOS lets an app do, and a line under the link says what's left to tap (iOS doesn't let apps choose their banner style, add a shortcut or turn on Back Tap themselves). The card's button opens the **Double-tap review** page, which explains each step and has the same links as buttons. The steps:
  1. **Turn on notifications:** the link has iOS ask. If you said no before, iOS won't ask again, so the link opens troonooz's notification settings, where **Allow Notifications** is.
  2. **Keep banners on screen:** the link opens troonooz's notification settings in the iPhone's Settings (not just troonooz's page there); tap **Banner Style → Persistent** and come back. The step shows a ✓ once it's set.
  3. **Add the shortcut:** the link opens the shortcut that comes with troonooz in the Shortcuts app; tap **Add Shortcut**. There is nothing to make by hand. The shortcut does **Take Screenshot → Copy to Clipboard → Open URLs `troonooz://scan`**, so troonooz opens, sends the screenshot itself, and shows the review in progress on HQ; it has no server address in it, so the one shortcut works on every iPhone. The first time, iOS asks whether troonooz may paste from Shortcuts: tap **Allow Paste**. It asks on every double-tap until **Paste from Other Apps** is set to **Allow** in troonooz's settings; once the shortcut has sent a review, the card has a link there (**Stop the Allow Paste question**). Stay in troonooz until the review has started.
  4. **Turn on Back Tap:** Settings → Accessibility → Touch → Back Tap → Double Tap → the troonooz shortcut. iOS has no link to this screen, so the step's link opens the iPhone's Settings on troonooz's page (go back from there to the main list) and says where to tap.

  The steps show as done when: notifications are allowed and your server has registered this iPhone; Banner Style is Persistent; your server has had a review from the shortcut (the time of the latest is shown); and, for Back Tap, the same (iOS doesn't let apps read the Back Tap setting, so a double-tap review arriving is the proof).

  **Choosing the shortcut.** Settings' Double-tap review card has the choice of shortcut (Open troonooz, or Stay where you are, which needs Tailscale) and of what starts it (double tap, triple tap, or the Action Button on iPhones that have one), each with its button. The shortcut that opens troonooz has no built-in link yet: the owner makes it once and taps **Save the copied link**, and from then on it's one tap for everyone.

  **Making the shortcut by hand.** The end of the Double-tap review page has both shortcuts' steps. The one that opens troonooz is what the link adds (add `?mode=thorough` to its address for thorough reviews). The one that keeps you scrolling is **Take Screenshot → Get Contents of URL** (your server's `/api/scan?mode=quick`, POST, Request Body File): it sends the screenshot straight to your server, so troonooz doesn't open and leaving early can't interrupt it. Don't add a Show Notification action to it: troonooz sends its own "Tap for troonooz review" notification as soon as the screenshot starts uploading, and tapping it opens the review in troonooz (a Shortcut's own notification opens the Shortcuts app).
- **Share → Check with troonooz.** Take a screenshot (side button + volume up), tap the preview, tap Share, and choose **Audit with troonooz** (**Check with troonooz** in app version 1.1 and earlier). The same works for photos, for links in Safari and other apps, and for text. This comes with the app; nothing to set up. (It needs the installed app; Expo Go doesn't include it.)

**A shortcut of your own in its place:** the owner can have step 3's link add a shortcut they made (say, the one that keeps you scrolling) on every iPhone connected to their server. Once it works, open the Shortcuts app, touch and hold it, tap **Share → Copy iCloud Link**, then go back to troonooz's **Double-tap review** page and tap **Save the copied link** (step 3; only the owner sees this part). Your troonooz server keeps the link, and **Go back to troonooz's own shortcut** forgets it. Anyone with the link can see the shortcut, including any server address in it (which only your own Tailscale devices can reach).

The older shortcut from the troonooz Phone page (Get Contents of URL → Get Dictionary Value) keeps working too; change its key from `open_url` to `app_url` to open results in the app.

## Review status and notifications

- **Status bar in the app:** while any review runs (however it was started), the app goes straight to it and keeps the screen from dimming and locking while you watch (it sleeps as usual once you leave troonooz or the review finishes); if you go back to another screen, a bar under the title shows "Reviewing · 0:45" and the current step; when it finishes, it shows the verdict for a minute. Tap it to open the review.
- **Notifications:** troonooz asks for them the first time it opens; if you said no, tap the menu button (the three gray bars, top right), then the link under Notifications on the **Double-tap review** card. With the shortcut that keeps you scrolling, you can stay in the app you're in: double-tap, keep scrolling, and a notification says "Tap for troonooz review" as soon as the screenshot starts uploading, then "Analyzing…" once it's in, then pops up again as the review reaches each step ("Analyzing · 24s / Searched: …", at most every 5 seconds), then turns into the verdict ("Questionable · 38"). It's one notification that keeps being replaced. Tap it to open the full review. For this, make the shortcut that doesn't open troonooz (at the end of the **Double-tap review** page). If you already have the shortcut that sends screenshots to your computer, delete its Get Dictionary Value and Open steps. If your shortcut has a Show Notification action, delete it too: troonooz's own "Tap for troonooz review" notification replaces it.
- Notifications need the installed app (not Expo Go) and go through Expo's free push service. The first build with them asks to set up push notifications: answer **yes**.

## Quick updates (no rebuild)

The app checks for updates each time it opens (Expo's EAS Update), so most changes don't need a new build and TestFlight round trip. From the troonooz folder on your PC:

```
.\scripts\windows\send-app-update.cmd "what changed"
```

It downloads the latest changes from GitHub, installs the app's packages if they changed, and sends the update. It takes a minute or two (a few more the first time). It always picks Expo's **production** environment, so Expo doesn't ask "Select an environment". If you run the Expo command yourself (from the `mobile` folder), include `--environment production` for the same reason:

```
npx.cmd eas-cli@latest update --channel production --environment production --platform ios --message "what changed"
```

On the iPhone, open troonooz, wait a few seconds, then close it fully (swipe it away) and open it again: the update is in. Claude says whether a change can go out this way or needs a full build.

**Not seeing an update?** In the app, tap the menu button (the three gray bars, top right) and scroll to **App updates**. It shows which version is running (the one that came with the build, or the quick update and when it was sent), and **Check for updates** asks Expo's update service right away and installs anything new. "You have the latest version" means the update was never sent: check the project's **Workflows** page on expo.dev, or send it by hand with the command above.

A full build (and TestFlight) is still needed when a change adds iPhone features that need native code (like the Share option did) or changes `app.json`. For those, the app's `version` in `app.json` goes up, so quick updates for the old version never reach builds they don't fit.

## Automatic updates

Once the app is on TestFlight, Expo can ship every app change by itself. When a change to the app (anything in `mobile/`) is pushed to GitHub, the workflow in `.eas/workflows/ship-iphone-app.yml`:

- sends a **quick update** when the app's native code hasn't changed (most changes). The app downloads it the next time it opens; no build is used.
- otherwise **builds** the app in Expo's cloud and sends it to **TestFlight**, where your iPhone offers the update.

Changes that only touch the server don't ship anything here.

One-time setup:

1. **App details in the repository:** done. The app ID, the Expo project ID, and the App Store Connect app number (`ascAppId` in `eas.json`) are all in place.
2. **Do the first build and submission by hand** (steps 3 and 4 above). This stores the signing certificates, and the App Store Connect API key that `eas submit` offers to create, on Expo's servers, so later builds need nobody at the keyboard.
3. **Connect GitHub to Expo.** On [expo.dev](https://expo.dev) → your project → **Project settings** → **GitHub**, connect the repository, and set the **base directory** to `mobile`.

After that, you don't need to run anything. To ship by hand (for example, to retry), open your project's **Workflows** page on expo.dev and run **Ship the iPhone app**, or run `npx.cmd eas-cli@latest workflow:run .eas/workflows/ship-iphone-app.yml` from the `mobile` folder.

Each build uses one of your plan's iPhone builds (15 a month on Expo's Free plan); quick updates don't. If pushes to `mobile/` don't start the workflow, run it by hand as above and ask Claude to check the trigger.

## How it's put together

| Path | What it is |
|---|---|
| `src/app/` | Screens (Expo Router): `index.tsx` (opens on the running or most recent review), `history.tsx` (HQ, called My Scoops and then Home until December 2026; `leaveFor` plays the whole move to a review, and a move back from one glides its stars into place; its header and rows are in `components/HqList.tsx`), `report/[id].tsx` (any one review), `settings.tsx` |
| `src/components/CheckView.tsx` | One review: the growing tree while it runs, then the finished tree |
| `src/components/Tree3D.tsx` | The 3D scene: the subject's screen (with the review's briefing inside it, `inside`), the Ask AI and Similar Products or Trending Posts child screens hanging under it and the screen that grows out of the one you tap (`kidSheet`); drag to turn and tip it. (Its trunk and ring of branch screens are no longer used.) |
| `src/components/CheckTree.tsx` | The 3D tree with the review's one-screen briefing on its own screen (`BriefView`, with its light-blue Sources fold, and while it runs its latest steps, `LiveSteps`), the child screens' contents (`KidScreen`, `AltList`, and `AskChat.tsx`), the starry sky behind it, and Feedback / Input kept at the bottom of the screen |
| `src/components/AskChat.tsx`, `src/lib/ask.ts` | Ask AI: three suggested questions, the conversation (kept on the iPhone for each review), and the input box |
| `src/components/Refocus.tsx`, `src/lib/refocus.ts` | Correct the focus of this review: 1–3 other things it could be about (`fociOf`), a box to write your own, and Refocus the review, which starts a new review about it |
| `src/components/Clamp.tsx`, `src/lib/clamp.ts` | Cutting a long part of the briefing to a few lines, ending in a light-blue "…" with its source's link still showing after it |
| `src/components/StarField.tsx`, `src/lib/stars.ts` | The starry sky: the same stars every time, twinkling gently, in three layers that sweep past as the tree turns, the near ones faster (not with Reduce Motion) |
| `src/components/ImageViewer.tsx` | The original screenshot, full size, when you tap the picture at the top of the tree |
| `src/lib/tree3d.ts`, `src/lib/sway.ts` | The ring's geometry and perspective, where the child screens hang (`CHILDREN`), the family-tree routing of the pipes to them (`elbowPath`, `pathPieces`, `pathUpTo`), the strict limits on dragging it (`STEER`), and the slow sway (at most 5°), all unit-tested |
| `src/lib/glass.ts` | The see-through glass screens: how a turned screen looks with flat transforms, its thickness, and its colors (unit-tested) |
| `src/lib/tree.ts` | Turns a report into the tree: the subject (never "iPhone screenshot"), the one-screen briefing (synopsis, key issues, reviews, bottom line; built from the rest of the report for older reviews), the rest of the report in Insight, Authenticity and Signals sections (not shown in the app since Ask AI replaced the Full Review), the alternatives (`alternativesOf`: Similar Products or Trending Posts, from the report, shown when the look-up finds nothing), Ask AI's suggested questions (`questionsOf`), and a running review's briefing as far as it's written (`draftBrief`) |
| `src/lib/title.ts` | A review's title: a short name for what it's about, in Title Case ("Dallas Airport iPad Theft"), never the kind of thing ("Post: …"), the site it was seen on or the verdict's words; turns older titles into this form (unit-tested) |
| `src/components/Finds.tsx` | Similar Products (a table of the reviewed product on its maker's site, then similar products from other brands, each its picture, "Brand: type", price and AI Value, with a Show More button) and Trending Posts ("Source: headline", then when, what it adds, and how widely it's shared, with a Show More button) |
| `src/lib/finds.ts` | Rows for those screens, and looking them up: asked for when a finished review opens (`prefetchFinds`, which also has the server find the next five similar products ahead), kept for the session |
| `src/lib/travel.ts`, `src/components/Travel.tsx`, `src/components/HqList.tsx`, `src/components/ScoopHeadline.tsx`, `src/lib/scoopCache.ts`, `src/components/Pipes.tsx` | The move between HQ (on the left) and a review: where each screen sits in the world so the arm runs level, and where the view is at each moment as it pulls back half as far as it would take to show both screens whole and travels on a diagonal without stopping (`courseOf`, `cameraAt`, `layerAt`), played whole by the screen it starts on and set off for the other as it starts (`setOff`, `onSetOff`, `tripFor`, `arrived`), how each screen leaves (`canLeave`, `leaverOf`), each screen's stand-in for the other (`HqStandIn`, and `ScoopHeadline`: the review folded to its headline, from HQ's row until the review is fetched, `summaryHead`), the review's screen folding to its headline and unfolding (Tree3D's `collapsed`; `leave` in `CheckTree.tsx`), reviews kept and fetched ahead (`scoopCache.ts`), the lit arm (`ArmTrack`), and the 3D pipes, collars and spark (`Pipe`, `Joint`, `Collar`, `Spark`) (unit-tested) |
| `src/components/TopBar.tsx` | The top of every page: a strip of the starry sky with the section spheres floating in it and, at the top right, the menu button, three thick gray bars (`MenuBars.tsx`). No title bar; a yellow back arrow (`TopBarCaret`) in Settings. |
| `src/components/BackForward.tsx`, `src/lib/backForward.ts` | Which screens are open (the yellow back and forward arrows were removed in December 2026), and where you've been (unit-tested) |
| `src/lib/autoOpen.ts` | Going straight to each new review when it starts (unit-tested) |
| `src/lib/api.ts`, `useCheck.ts` | Talking to the server; following a review until its report is ready |
| `src/lib/settings.tsx`, `server.ts` | The server address (per-server tokens in the Keychain) and the quick/thorough choice |
| `src/components/PeopleCard.tsx`, `src/lib/people.ts` | Settings' People card: for the owner, everyone they share troonooz with through Tailscale (each with their own reviews), how much each has used it, Turn off access, and **Invite someone**: the TestFlight public link pasted once, then, when the server has a public address, their name and one message with two links (install, connect), or otherwise each person's Tailscale invite pasted and a message with a link for each step; for anyone else, that their reviews are their own |
| `src/app/backtap.tsx`, `scan.tsx` | The Double-tap review page (Back Tap setup, with a checklist of which steps are done and a button for each), and `troonooz://scan`, which sends the screenshot the shortcut copied |
| `src/lib/setup.ts`, `src/lib/setupStatus.ts`, `src/lib/setupActions.ts`, `src/components/SetupChecklist.tsx`, `DoubleTapCard.tsx`, `SetupReminder.tsx` | Whether each setup step is done and the link that does it (`setupSteps`, `StepLink`, unit-tested), the shortcut that comes with troonooz (`BUILT_IN_SHORTCUT`, `shortcutToAdd`), what each link does (`runStepLink`: ask for notifications, open troonooz's notification settings, open the shortcut, open Settings), checked again whenever you come back to troonooz, the checklist on the Double-tap review page and in Settings, and the reminder that pops up as troonooz opens while a step still needs doing (`remindStep`) |
| `src/app/connect.tsx`, `src/lib/connect.ts` | The connect link's screen (`troonooz://connect?server=…`), and the link, the invite it goes in and what the server's answer means (`connectLink`, `inviteText`, `connectVerdict`, unit-tested) |
| `src/lib/troolies/`, `src/components/troolies/`, `src/app/troolies.tsx` | Troolies, the game at the bottom of Settings (`troonooz://troolies` opens it too): its stories, rules and 3D math, all unit-tested, and its screens. [docs/troolies.md](../docs/troolies.md) says what each file is, and how to try it in a browser |
| `src/lib/keepAwake.ts` | Keeping the screen on while a review runs and troonooz is open |
| `src/app/share.tsx`, `src/lib/share.tsx`, `src/app/+native-intent.tsx` | The Share sheet's **Audit with troonooz** (the `expo-share-intent` extension) |
| `src/lib/incoming.ts` | Turns shared items and system links into reviews (unit-tested) |

The 3D tree is real 3D math (rotation and perspective) drawn with ordinary 2D views, not WebGL or native 3D transforms (which can stop nearby text being drawn on iOS), so it runs the same everywhere and its text stays sharp. The glass screens turn the same way: each one's 3D turn is drawn with a flat shear and two scales. Each branch's card is a button that VoiceOver reads, and an open branch's details are ordinary text on its screen, which works with large text.

A link like `troonooz://report/<id>?server=https://…` opens a review. If the app has no server yet it uses that one; if it already has a different one, it asks before switching, so a link from someone else can't quietly redirect your reviews.

```
npm test            # unit tests: evidence tree (on the server's sample reports), its 3D layout and the sway's limits, server address handling, progress steps
npm run typecheck
npm run export:web  # a browser build, used for screenshot checks
```
