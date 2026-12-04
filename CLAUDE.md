# Working on troonooz

## How the owner likes replies

- End every reply that involves setup or next steps with a **to-do checklist** for the owner: what's done (✅), what they should do next (☐, in order, with the exact command or setting), and optional items for later. List only things the owner does themselves, not work Claude does.
- The owner is not a developer and works from an iPhone and a Windows PC. Explain in plain language and give exact clicks or commands.
- Always use American English, never British English: in replies, code, comments, docs, app text, and the prompts that shape troonooz's reports (color, analyze, center, gray).
- **The 3D tree experience is everything.** If a suggestion or change would remove or flatten the 3D tree in the iPhone app, say so in a very clear, bold heads-up before doing it, and don't do it without the owner's OK. Say plainly in each reply that touches the tree whether the 3D experience is kept.

## How reports read

- Never describe the material as an "iPhone screenshot" (or any screenshot or device): say what it shows. The prompt asks for this, and `src/analysis/wording.ts` and `mobile/src/lib/tree.ts` clean up anything that slips through.
- An audit's title (at the top of the tree) is "Kind: what it's about", e.g. "Ad: 90%-off designer handbags", "Post: shark on a flooded I-95", "Article: …", "Event: …", "Product: …", "Vendor: …". It never names the site or app it was seen on ("Facebook post: …", "Instagram ad for …"). The prompt asks for this (`src/analysis/schema.ts`), and `mobile/src/lib/title.ts` turns older titles into this form.
- The audit tree has three branches: Insight (verdict, what's going on, claims, what to do, related audits; called Take before December 2026), Signals (red and green flags), and Authenticity (images and video, seller, product, websites, with sources at the bottom). There is no color key.
- What troonooz does is called an **audit** (renamed from "check" in December 2026). Everything people read says audit, auditing, audited: the app, the website, notifications, the extension, the docs, and the prompts' wording for reports. Code names, API routes and data keys (`CheckView`, `/api/scan`, `nothing_to_check`) keep "check", and so do plain instructions ("Check that Tailscale is connected") and the app's Check for updates button.

## The 3D tree

- Never use native 3D transforms (`perspective`, `rotateX`, `rotateY`): on iOS they stop nearby text being drawn. The tree is placed with our own 3D math (`mobile/src/lib/tree3d.ts`), and each glass screen's 3D turn is drawn with a flat shear and two scales (`mobile/src/lib/glass.ts`).
- Dragging the tree sideways turns it and dragging up or down tips it, within strict limits (`STEER` in `tree3d.ts`); the subject's screen stays put at the top, in the middle, and the tree turns back to face you shortly after you let go. Every block of text sits on a see-through glass screen with a little thickness.
- Tapping a branch turns the ring to bring it to the front and center, then that branch's own screen grows across the phone with its details under its title (no separate screen under the tree). The open screen holds still while the tree sways behind it; screens behind it fade so its words stay readable. Nothing opens by itself while an audit runs.

## The owner's setup

- troonooz runs on their Windows PC (PowerShell). PowerShell blocks `npm`/`npx` scripts there, so always write commands as `npm.cmd` and `npx.cmd`.
- The iPhone reaches the PC through Tailscale; the Back Tap Shortcut posts screenshots to `/api/scan`.
- The PC copy can update itself from GitHub (`scripts/windows/update.cmd`, after a one-time `switch-to-git.cmd`).
- The iPhone app is in `mobile/` (Expo). It is built in Expo's cloud, so no Mac is needed; see `mobile/README.md`.
- App changes that are JavaScript only ship with `npx.cmd eas-cli@latest update --channel production --message "…"` (no rebuild). Changes that add native modules, config plugins, or other `app.json` changes need a new build and TestFlight submit; bump `expo.version` in `mobile/app.json` for those (runtimeVersion follows the app version). Tell the owner which kind each change is.
- Pushing changes under `mobile/` starts the Expo workflow (`mobile/.eas/workflows/ship-iphone-app.yml`), which sends JS-only changes as a quick update by itself. On Expo's free plan a run can wait up to about an hour before it starts, so tell the owner to expect that, or to send the update sooner from the PC (`scripts\windows\update.cmd`, then the `eas-cli update` command above from `mobile`). In the app, the menu button (three bars, top right) → App updates → Check for updates installs a sent update right away.
