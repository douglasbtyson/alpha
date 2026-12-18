# Run troonooz in the cloud

troonooz can run on a small cloud server instead of your PC, so it works when the PC is off. It runs
the same way it does on the PC: privately, through Tailscale, with nothing on the public internet. Your
iPhone app, Back Tap shortcut, notifications and the people you share troonooz with keep working.

What runs on the server, in Docker:

- **tailscale** joins your tailnet and serves troonooz over HTTPS (`serve.json`), as
  `tailscale serve` does on the PC. It adds the Tailscale-User-Login header that keeps each person's
  reviews apart.
- **troonooz**, built by GitHub (`.github/workflows/server-image.yml`) as the private image
  `ghcr.io/douglasbtyson/troonooz`. It shares Tailscale's network, so Tailscale reaches it on
  127.0.0.1, which is the only place troonooz trusts that header from.

Everything troonooz keeps is in `/opt/troonooz/data`, the same `data` folder as on the PC. The
server checks for a newer version every 15 minutes (`update.sh`), so a merge on GitHub is live
within about 20 minutes, and backs up `data` at 3:30 AM New York time (`backup.sh`). Running reviews finish before troonooz restarts.

The commands below are for PowerShell on your Windows PC. Replace `SERVER_IP` with the IP address on
your Droplet's page in DigitalOcean.

## 1. Before you start

1. **A DigitalOcean Droplet**: Ubuntu 24.04 LTS, Basic → Regular, 2 GB (not smaller), with Backups on
   and your SSH key added.
2. **A GitHub token**, so the server can download troonooz's image: github.com → your picture →
   Settings → Developer settings → Personal access tokens → **Tokens (classic)** → Generate new token
   (classic). Note "troonooz server", Expiration "No expiration", tick only **read:packages**, then
   Generate token and copy it. GitHub shows it only once.
3. **The newest troonooz on your PC**: `.\scripts\windows\update.cmd` in the troonooz folder. It
   brings this `deploy` folder.

A Tailscale auth key is optional: without one, the server is signed in to Tailscale with a link
(step 2.4), which avoids a mistyped key.

## 2. Set up the server (about 15 minutes)

1. In Notepad, make a file named `keys.env` in the troonooz folder (Save as type: **All files**)
   with your answers, one per line:
   ```
   ANTHROPIC_API_KEY=sk-ant-...
   TROONOOZ_OWNER_LOGIN=you@example.com
   GHCR_TOKEN=ghp_...
   TS_AUTHKEY=
   ```
   (the Claude key is the `ANTHROPIC_API_KEY=` line of the PC's `.env`; leave `TS_AUTHKEY=` empty to
   sign in with a link). Typing answers over ssh doesn't work in every Windows terminal, so the setup
   reads this file instead, and deletes it on the server once read.
2. From the troonooz folder on the PC:
   ```
   copy keys.env deploy\keys.env
   scp -o StrictHostKeyChecking=accept-new -r deploy root@SERVER_IP:/root/troonooz-deploy
   del keys.env, deploy\keys.env
   ssh root@SERVER_IP "sed -i 's/\r$//' /root/troonooz-deploy/*.sh /root/troonooz-deploy/*.yml && bash /root/troonooz-deploy/setup.sh"
   ```
   (`accept-new` trusts the new server the first time without asking; the `sed` part removes
   Windows line endings.)
3. The setup takes a few minutes and ends with either troonooz's address or a
   `https://login.tailscale.com/a/…` link.
4. **Open the link** (if it printed one) and click **Connect**. The server joins your tailnet as
   **troonooz-cloud**; check with
   `ssh root@SERVER_IP "cd /opt/troonooz && docker compose exec -T tailscale tailscale status"`.
5. **Keep it signed in**: login.tailscale.com → Machines → **troonooz-cloud** → **…** → **Disable key
   expiry**. Otherwise Tailscale signs it out after a few months.
6. Open `https://troonooz-cloud.<your tailnet>.ts.net` on the PC and run a review. The first load
   takes about 20 seconds while it gets its certificate.

If Tailscale on the server keeps restarting with "invalid key" in
`docker compose logs tailscale`, the key was wrong: clear it and sign in with a link instead:
```
ssh root@SERVER_IP "cd /opt/troonooz && sed -i 's/^TS_AUTHKEY=.*/TS_AUTHKEY=/' .env && docker compose up -d --force-recreate && sleep 20 && docker compose logs tailscale 2>&1 | grep -A3 -i authenticate"
```

## 3. Rehearse with a copy of your data

While troonooz still runs on the PC, copy its data to the server. In the troonooz folder on the PC:

```
tar -czf troonooz-data.tgz data
scp troonooz-data.tgz root@SERVER_IP:/opt/troonooz/
ssh root@SERVER_IP "/opt/troonooz/import-data.sh /opt/troonooz/troonooz-data.tgz"
```

Then, in the iPhone app, menu button → Settings → server address → the troonooz-cloud address.
Check that HQ lists your reviews, open one, and try Ask AI and Similar Products or Trending Posts.
Run a review from the app with Upload Review and check the notification arrives. Then set the
server address back to the PC's.

## 4. Switch over (about 20 minutes)

Pick a time you're not reviewing.

1. **Snapshot the server**: DigitalOcean → your Droplet → Snapshots → Take live snapshot.
2. **Stop troonooz on the PC**: close the troonooz window, then in the troonooz folder:
   ```
   .\scripts\windows\uninstall-autostart.cmd
   tailscale serve reset
   ```
3. **Copy the data one last time**, with the same three commands as in step 3.
4. **Give the server the PC's name** in the Tailscale admin console (login.tailscale.com →
   Machines):
   1. The PC (**desktop-pk918rb**) → … → Edit machine name → turn off "Auto-generate from OS
      hostname" → `desktop-pk918rb-old` → Update name.
   2. **troonooz-cloud** → … → Edit machine name → turn off "Auto-generate" → `desktop-pk918rb` →
      Update name.
5. **Restart the server's Tailscale** so it gets a certificate for its new name:
   ```
   ssh root@SERVER_IP "cd /opt/troonooz && docker compose up -d --force-recreate"
   ```
6. **Check**: double-tap the back of the iPhone. The review should run and notify as before; nothing
   on the phone changes, because its address now leads to the server.
7. **Friends**: in Machines, the new **desktop-pk918rb** → … → Share… and send them the invite.
   Shares belong to a machine, so the PC's old share doesn't carry over. Their app's address stays
   the same.

## 5. If something goes wrong (rollback)

Any time while the PC still has troonooz:

1. Pack the server's data (it includes reviews made since the switch) and bring it to the PC. In the
   troonooz folder on the PC:
   ```
   ssh root@SERVER_IP "/opt/troonooz/export-data.sh"
   scp root@SERVER_IP:/opt/troonooz/troonooz-data-export.tgz .
   Rename-Item data data-before-rollback
   tar -xzf troonooz-data-export.tgz
   ```
2. In Tailscale's Machines, rename the server back to `troonooz-cloud` and the PC back to
   `desktop-pk918rb`.
3. On the PC: `tailscale serve --bg 8787`, then `.\scripts\windows\install-autostart.cmd`, and sign
   out and back in to Windows (or start `scripts\windows\troonooz-autostart.cmd`).

## Clean up kept reviews

One command on the PC looks through every review troonooz has kept and prints a report:

```powershell
ssh root@SERVER_IP "cd /opt/troonooz && ./update.sh && docker compose exec -T troonooz cat /app/deploy/cleanup.sh > cleanup.sh && bash cleanup.sh"
```

What it does:

1. **Deletes gray reviews** (nothing to verify). New ones are no longer kept at all.
2. Has Claude look at each review left, its picture and what its report says, for **nudity**,
   **graphic content** (gore, serious injury, brutal violence) and **illegal content**. This costs a
   fraction of a cent for each review.
3. **Deletes the pictures** of reviews with nudity or graphic content (the screenshot, the portrait
   and the small picture on HQ's row); the review itself stays, without a picture.
4. **Deletes reviews with illegal content whole.**
5. Prints the report, also kept as `data/cleanup-report.txt`. A review Claude declined to look at
   loses its pictures too, to be safe; one that couldn't be checked is listed and left as it was.

What it deletes can't be brought back. To see the report first without changing anything, end the
command with `bash cleanup.sh dry` in place of `bash cleanup.sh`.

## Take troonooz off the VPN (a public address)

By default troonooz is reached only through Tailscale. `go-public.sh` gives it a public address, so
the app works with Tailscale off and the people you invite need no Tailscale at all. On the PC:

```powershell
ssh root@SERVER_IP "cd /opt/troonooz && ./update.sh && docker compose exec -T troonooz cat /app/deploy/go-public.sh > go-public.sh && docker compose exec -T troonooz cat /app/deploy/go-private.sh > go-private.sh && bash go-public.sh"
```

What it does, in this order:

1. Checks that troonooz is new enough to know **personal keys**: each iPhone's app keeps a long
   random key in its Keychain and sends it with every request, which is how troonooz knows who is
   asking once Tailscale isn't telling it. An app that reaches troonooz through Tailscale is given
   its key by itself the next time it opens; someone new gets theirs from an invite link.
2. Sets `TROONOOZ_PUBLIC=on` in `troonooz.env`, restarts, and checks that a request with no key and
   no Tailscale identity is now refused. If it isn't, the script stops there and nothing is exposed.
3. Switches on **Tailscale Funnel** in `serve.json`, so the address troonooz already has
   (`https://<name>.<tailnet>.ts.net`) answers from anywhere. No port is opened on the server.
4. Asks that address from the public internet and says whether it answered. If Funnel isn't allowed
   in your Tailscale account yet, it prints Tailscale's link to enable it; run the script again after.

Afterwards: open troonooz on your iPhone once **with Tailscale on** (Settings → People then says
"✓ This iPhone works without Tailscale"), and after that Tailscale can be off. People you already
share with through Tailscale get their keys the same way. New people: **Settings → People → Invite
someone → Send the invite**.

To undo it: `ssh root@SERVER_IP "bash /opt/troonooz/go-private.sh"`.

What protects it: every request needs a key (only its hash is kept, in `data/people.json`) or a
Tailscale identity; an invite's code works once and for a week; **Turn off access** in the app stops
someone's key; a burst of wrong keys is turned away for a minute; and someone you invited can start
at most `TROONOOZ_DAILY_REVIEWS` reviews in 24 hours (default 40), since they're paid from your
Claude account. Funnel has bandwidth limits set by Tailscale; they're far above what troonooz uses.

## Everyday

All of these run on the PC.

| To | Run |
| --- | --- |
| See what troonooz is doing | `ssh root@SERVER_IP "cd /opt/troonooz && docker compose logs --tail 50 troonooz"` |
| Update now instead of at the next 15-minute check | `ssh root@SERVER_IP /opt/troonooz/update.sh` |
| Restart troonooz | `ssh root@SERVER_IP "cd /opt/troonooz && docker compose restart troonooz"` |
| Change a setting | `ssh root@SERVER_IP` then `nano /opt/troonooz/troonooz.env` (Ctrl+O, Enter, Ctrl+X to save), then `cd /opt/troonooz && docker compose up -d` |
| Back up now | `ssh root@SERVER_IP /opt/troonooz/backup.sh` |
| Get a backup | `scp root@SERVER_IP:/opt/troonooz/backups/troonooz-data-2026-12-20.tgz .` (with the date you want) |
| See the newest reviews' timings | `ssh root@SERVER_IP "ls -t /opt/troonooz/data/reports/*.json \| head"` |

Settings in `troonooz.env` are the same as in the PC's `.env` (see the main README's
Configuration). `HOST`, `PORT` and `TROONOOZ_DATA_DIR` are set by `docker-compose.yml`.

### Backups off the server (optional)

Nightly backups stay on the server for 14 nights, and DigitalOcean's weekly backups copy the whole
server. To also keep a copy elsewhere, set up an rclone remote named `offsite` (for example a
DigitalOcean Spaces bucket): `ssh root@SERVER_IP` then `rclone config`, and follow its questions with
the bucket's access key. `backup.sh` then copies each backup there too and keeps 30 days.
