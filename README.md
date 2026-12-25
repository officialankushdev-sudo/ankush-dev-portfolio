# Ankush Portfolio

Version 1.0.0 of Ankush Dev’s responsive portfolio for Cloudflare Pages.

The first film, The AI Advertising Paradox, is included as a web-optimized MP4. It starts muted when visible, plays in the hero, restarts with sound from its Play sound button and stops when scrolled away. With a mouse, other videos play on hover, and turning sound on for one turns it on for all until it is switched off. On touch screens the most visible video plays muted. The other 15 original cards use temporary artwork until their files or links are supplied. Original filenames are in site/_worker.js. The temporary preview’s expiry and private access configuration are excluded.

## Deployment

1. In Cloudflare Pages, connect this GitHub repository and choose main for production. Use no framework, leave the build command empty and set the output directory to site.
2. Create a D1 database and bind it to the Pages project under the name DB.
3. Generate a random key of 32 to 256 letters, digits, underscores or dashes. Store it as an encrypted Pages secret named ADMIN_KEY. Keep the value out of Git.
4. Redeploy after configuring both settings. Open /Ankush and sign in with ADMIN_USERNAME (default `ankush`) and ADMIN_KEY as the password. The first sign-in initializes the table. Preview deployments should have separate credentials and storage.

## Editor security

The editor uses a random in-memory session for up to 30 minutes. Sign out to revoke it. D1 limits sign-in to five attempts per address and 25 total per 15-minute window. A successful login clears the address counter. Keep D1 separate between deployments. If rotating credentials after suspected exposure, clear login_sessions in D1 too. Keep HTTPS enabled.

The homepage is split into index.html, styles.css and app.js. The content security policy in site/_headers only allows scripts served from the site itself, so keep scripts out of the HTML. Test video playback and login on the deployed domain.

## Managing work

Use Edit to replace a card or paste an HTTPS URL to add a project. Automatic detection supports direct videos, images, Google Drive file previews, YouTube and standard Vimeo links. External players manage their own controls. Use direct MP4 files for muted autoplay and the sound button. Instagram and generic links open separately.

Admin edits live in D1. They do not change the source files. The HTML includes the original cards as a fallback if the API is unavailable. Hiding a card does not make its assets private.

## Local development

Install Node.js and run the following commands from the repository root. Use a separate local key.

```sh
node -e "console.log('ADMIN_KEY='+require('node:crypto').randomBytes(32).toString('hex'))" > .dev.vars
npx wrangler pages dev site --d1 DB
```

Use the local URL printed by Wrangler. Test sign-in, add a project, refresh the homepage, then remove the test project. Check the first film on phone and desktop.

Keep the repository private unless you are ready to share the source and included media. Deployment visibility is controlled separately by Cloudflare.

