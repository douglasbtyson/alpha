# Working on troonooz

## How the owner likes replies

- End every reply that involves setup or next steps with a **to-do checklist** for the owner: what's done (✅), what they should do next (☐, in order, with the exact command or setting), and optional items for later. List only things the owner does themselves, not work Claude does.
- The owner is not a developer and works from an iPhone and a Windows PC. Explain in plain language and give exact clicks or commands.
- Always use American English, never British English: in replies, code, comments, docs, app text, and the prompts that shape troonooz's reports (color, analyze, center, gray).
- **The 3D tree experience is everything.** If a suggestion or change would remove or flatten the 3D tree in the iPhone app, say so in a very clear, bold heads-up before doing it, and don't do it without the owner's OK. Say plainly in each reply that touches the tree whether the 3D experience is kept.

## How reports read

- Never describe the material as an "iPhone screenshot" (or any screenshot or device): say what it shows. The prompt asks for this, and `src/analysis/wording.ts` and `mobile/src/lib/tree.ts` clean up anything that slips through.
- The check tree has three branches: Take (verdict, what's going on, claims, what to do, related checks), Signals (red and green flags), and Authenticity (images and video, seller, product, websites, with sources at the bottom). There is no color key.

## The owner's setup

- troonooz runs on their Windows PC (PowerShell). PowerShell blocks `npm`/`npx` scripts there, so always write commands as `npm.cmd` and `npx.cmd`.
- The iPhone reaches the PC through Tailscale; the Back Tap Shortcut posts screenshots to `/api/scan`.
- The PC copy can update itself from GitHub (`scripts/windows/update.cmd`, after a one-time `switch-to-git.cmd`).
- The iPhone app is in `mobile/` (Expo). It is built in Expo's cloud, so no Mac is needed; see `mobile/README.md`.
- App changes that are JavaScript only ship with `npx.cmd eas-cli@latest update --channel production --message "…"` (no rebuild). Changes that add native modules, config plugins, or other `app.json` changes need a new build and TestFlight submit; bump `expo.version` in `mobile/app.json` for those (runtimeVersion follows the app version). Tell the owner which kind each change is.
- Pushing changes under `mobile/` starts the Expo workflow (`mobile/.eas/workflows/ship-iphone-app.yml`), which sends JS-only changes as a quick update by itself. On Expo's free plan a run can wait up to about an hour before it starts, so tell the owner to expect that, or to send the update sooner from the PC (`scripts\windows\update.cmd`, then the `eas-cli update` command above from `mobile`). In the app, Settings → App updates → Check for updates installs a sent update right away.
