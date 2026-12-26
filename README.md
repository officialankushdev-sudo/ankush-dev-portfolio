# Ankush Portfolio

Version 1.0.0 of Ankush Dev’s responsive portfolio for Cloudflare.

The first film, The AI Advertising Paradox, is included as a web-optimized MP4. It starts muted when visible, plays in the hero, restarts with sound from its Play sound button and stops when scrolled away. With a mouse, other videos play on hover, and turning sound on for one turns it on for all until it is switched off. On touch screens the most visible video plays muted. The other 15 original cards use temporary artwork until their files or links are supplied. Every original project is listed once, in site/projects.json. The temporary preview’s expiry and private access configuration are excluded.

## Deployment

The site runs on Cloudflare Workers, using the settings in wrangler.jsonc.

1. In Cloudflare, open Workers & Pages, import this GitHub repository and choose main. Leave the build command empty and the deploy command as `npx wrangler deploy`. Preview builds can stay off. The project name must match `name` in wrangler.jsonc. The public site works after this step.
2. Create a D1 database and add its ID to wrangler.jsonc as `"d1_databases": [{ "binding": "DB", "database_name": "...", "database_id": "..." }]`. The ID is not a secret. Do not add the binding only in the dashboard, because the next deploy would remove it.
3. Generate a random key of 32 to 256 letters, digits, underscores or dashes. In the Worker's Settings, under Variables and Secrets, add it with the type Secret and the name ADMIN_KEY. Build variables are a different setting and do not reach the site. Keep the value out of Git.
4. Open /Ankush and sign in with ADMIN_USERNAME (default `ankush`) and ADMIN_KEY as the password. The tables are created automatically, including when updating from an earlier version.

Cloudflare Pages also works: use no framework, no build command and the output directory `site`, then bind D1 as DB and add ADMIN_KEY in the Pages settings.

## Enquiry alerts

The contact form saves each enquiry in D1 and lists it in the editor. To get an email as well:

1. Create a free account at resend.com with the address that should receive alerts, then create an API key.
2. In the project's Variables and Secrets, add the key as an encrypted secret named RESEND_API_KEY, and add a variable named ALERT_EMAIL with that same address.
3. Redeploy, send yourself a test enquiry and check spam too.

Resend's test sender only delivers to your own account address. To alert another address, verify a domain in Resend and set ALERT_FROM, for example `Portfolio <hello@yourdomain.com>`. If an alert fails, the enquiry is still saved and the failure appears under Recent errors in the editor.

Each address can send five enquiries an hour. Enquiries contain personal details, so delete them in the editor when they are no longer needed.

## Editor security

The editor uses a random in-memory session for up to 30 minutes. Sign out to revoke it. D1 limits sign-in to five attempts per address per 15 minutes, counting an IPv6 /64 network as one address. A successful login clears the counter. There is no shared limit, because strangers could use it to lock the owner out. Protection against guessing from many addresses therefore depends on ADMIN_KEY being randomly generated, so never use a word or phrase. Keep D1 separate between deployments. If rotating credentials after suspected exposure, clear login_sessions in D1 too. Keep HTTPS enabled.

The homepage is split into index.html, styles.css and app.js. The content security policy in site/_headers only allows scripts served from the site itself, so keep scripts out of the HTML. Test video playback and login on the deployed domain.

## Managing work

Use Edit to replace a card or paste an HTTPS URL to add a project. Automatic detection supports direct videos, images, Google Drive file previews, YouTube and standard Vimeo links. External players manage their own controls. Use direct MP4 files for muted autoplay and the sound button. Instagram and generic links open separately.

Use the arrows in the project list to set the order, then Save order. Projects added later go first until you move them. The first film keeps its place at the top of the page.

Visitors get a copy of the project list cached for up to 60 seconds, so a change can take a minute to appear everywhere. The last 50 server errors are kept in D1, and the editor shows the latest 20.

To change an original project in the source, edit site/projects.json and run `node scripts/build-page.mjs`, which updates the cards in index.html.

Admin edits live in D1. They do not change the source files. The HTML includes the original cards as a fallback if the API is unavailable. Hiding a card does not make its assets private.

## Local development

Install Node.js and run the following commands from the repository root. Use a separate local key.

```sh
node -e "console.log('ADMIN_KEY='+require('node:crypto').randomBytes(32).toString('hex'))" > .dev.vars
npx wrangler pages dev site --d1 DB
```

Use the local URL printed by Wrangler. Test sign-in, add a project, refresh the homepage, then remove the test project. Check the first film on phone and desktop.

## Tests

```sh
cd tests
npm ci
npx playwright install chromium
npm test
```

They run the real Worker with a temporary database and never send email. GitHub runs them on every push to main. A failed run does not stop Cloudflare from deploying.

Keep the repository private unless you are ready to share the source and included media. Deployment visibility is controlled separately by Cloudflare.


## Uploads

**Upload video or image** in the editor stores a file in Cloudflare KV (binding `MEDIA`), in 4 MB parts, and serves it at `/uploads/`. A file can be up to 50 MB and all files together up to 950 MB, which stays inside the free 1 GB. The free plan also allows 1,000 KV writes a day, and each 4 MB uses one. Files that no project uses are removed an hour later, when the next upload starts.

## Google Drive files and the promo

Drive files play in the site's own player, so the shared mute button and stop-on-scroll work. The Worker looks for a web-sized copy at `site/media/<Drive file ID>.mp4` or `.jpg` first (H.264, under 25 MB). If there is none, it passes the file through from Drive, but only for files in a visible project. If that fails, the page shows Google's player.

One video can be the promo, shown above the work. Choose it in the editor with **Set as promo**. Without a promo, the section is not shown.

New Drive files are copied automatically: `.github/workflows/media.yml` checks the live site every hour, runs `scripts/copy-media.mjs` and commits the copies. Files that cannot be copied are listed as warnings in the run. GitHub turns off scheduled jobs after 60 days without repository activity; turn it back on in the Actions tab.
