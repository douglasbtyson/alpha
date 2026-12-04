# Working on troonooz

## How the owner likes replies

- End every reply that involves setup or next steps with a **to-do checklist** for the owner: what's done (✅), what they should do next (☐, in order, with the exact command or setting), and optional items for later. List only things the owner does themselves, not work Claude does.
- The owner is not a developer and works from an iPhone and a Windows PC. Explain in plain language and give exact clicks or commands.
- Always use American English, never British English: in replies, code, comments, docs, app text, and the prompts that shape troonooz's reports (color, analyze, center, gray).
- **The 3D tree experience is everything.** If a suggestion or change would remove or flatten the 3D tree in the iPhone app, say so in a very clear, bold heads-up before doing it, and don't do it without the owner's OK. Say plainly in each reply that touches the tree whether the 3D experience is kept.

## How reports read

- Never describe the material as an "iPhone screenshot" (or any screenshot or device): say what it shows. The prompt asks for this, and `src/analysis/wording.ts` and `mobile/src/lib/tree.ts` clean up anything that slips through.
- An audit's title (at the top of the tree) is "Kind: what it's about", e.g. "Ad: 90%-off designer handbags", "Post: shark on a flooded I-95", "Article: …", "Event: …", "Product: …", "Vendor: …". It never names the site or app it was seen on ("Facebook post: …", "Instagram ad for …"). The prompt asks for this (`src/analysis/schema.ts`), and `mobile/src/lib/title.ts` turns older titles into this form.
- The audit tree has three branches: Insight (verdict, claims, related audits; called Take before December 2026; What's going on and What to do were taken out in December 2026), Signals (red and green flags), and Authenticity (images and video, seller, product, websites, with sources at the bottom). There is no color key.
- Before a branch is opened, the Signals card shows the most significant flags in a few words (each red flag's `short` label in the report), and the Authenticity card shows every score that applies: Images, Vendor, Product, and Site (the report's `site` score, only when `well_known` is false).
- What troonooz does is called an **audit** (renamed from "check" in December 2026). Everything people read says audit, auditing, audited: the app, the website, notifications, the extension, the docs, and the prompts' wording for reports. Code names, API routes and data keys (`CheckView`, `/api/scan`, `nothing_to_check`) keep "check", and so do plain instructions ("Check that Tailscale is connected") and the app's Check for updates button.

## The 3D tree

- Never use native 3D transforms (`perspective`, `rotateX`, `rotateY`): on iOS they stop nearby text being drawn. The tree is placed with our own 3D math (`mobile/src/lib/tree3d.ts`), and each glass screen's 3D turn is drawn with a flat shear and two scales (`mobile/src/lib/glass.ts`).
- Dragging the tree sideways turns it and dragging up or down tips it, within strict limits (`STEER` in `tree3d.ts`); the subject's screen stays put at the top, in the middle, and the tree turns back to face you shortly after you let go. Every block of text on the tree sits on a see-through glass screen with a visible thickness (`GLASS.depth`), and the tree floats in a starry sky (`StarField`). While a new audit runs, sideways swipes do nothing: the tree doesn't turn and the screen doesn't swipe back.
- Tapping the picture at the top opens the original screenshot full size (the server keeps it: `GET /api/reports/:id/original`).
- Tapping a branch turns the ring to bring it to the front and center, then that branch's own screen grows across the phone with its details under its title (no separate screen under the tree). The open screen holds still while the tree sways behind it; screens behind it fade so its words stay readable. Nothing opens by itself while an audit runs.

## Audit speed

- The owner mostly runs quick audits (Back Tap). In December 2026 they took 36–128 seconds, mostly "research". The per-turn timings showed why: every quick audit spent a whole turn on `lookup_prior_findings`, 3 of 4 had their report rejected and rewritten once or twice (20–35 s each), and each turn waited 5–29 s before Claude's first block. Since then: quick audits use low effort, at most 2 searches, no lookup tool, and a very short report (`QUICK_INSTRUCTION` in `src/analysis/prompts.ts`); small report format slips are fixed locally (`src/analysis/repair.ts`); the story check (triage) runs on Haiku alongside the audit instead of before it; Opus runs in fast mode (`TROONOOZ_FAST_MODE`); and the server log notes every Claude API error (rate limits, overloaded) with its wait (`src/analysis/apilog.ts`). After that, every quick audit took one turn and 18–36 s; the two that used dynamic filtering (Claude sifting search results with code in a sandbox Anthropic starts) waited 18–26 s for the reply to begin, the two that didn't, 4 s. So quick audits now search directly (`allowed_callers: ["direct"]`, `filtering` in the analyzer's limits), and each turn records when the API answered (`answered_ms`).
- Each report's `timing.turns` and the server log's `turns:` line show every model turn (seconds, when the reply began, when its first block began, tokens read and written, tools, whether its report was fixed or rejected). Look there before guessing where time goes; the PowerShell command in README's **Speed** section lists recent audits.
- Settings in the owner's own `.env` override these defaults, and the server's startup line shows what is in effect.

## The owner's setup

- troonooz runs on their Windows PC (PowerShell). PowerShell blocks `npm`/`npx` scripts there, so always write commands as `npm.cmd` and `npx.cmd`.
- The iPhone reaches the PC through Tailscale; the Back Tap Shortcut posts screenshots to `/api/scan`.
- The PC copy can update itself from GitHub (`scripts/windows/update.cmd`, after a one-time `switch-to-git.cmd`).
- The iPhone app is in `mobile/` (Expo). It is built in Expo's cloud, so no Mac is needed; see `mobile/README.md`.
- App changes that are JavaScript only ship with `npx.cmd eas-cli@latest update --channel production --message "…"` (no rebuild). Changes that add native modules, config plugins, or other `app.json` changes need a new build and TestFlight submit; bump `expo.version` in `mobile/app.json` for those (runtimeVersion follows the app version). Tell the owner which kind each change is.
- Pushing changes under `mobile/` starts the Expo workflow (`mobile/.eas/workflows/ship-iphone-app.yml`), which sends JS-only changes as a quick update by itself. On Expo's free plan a run can wait up to about an hour before it starts, so tell the owner to expect that, or to send the update sooner from the PC (`scripts\windows\update.cmd`, then the `eas-cli update` command above from `mobile`). In the app, the menu button (three bars, top right) → App updates → Check for updates installs a sent update right away.
