# Vatrate — Netlify deployment

## Security model

- `public/` contains only the website frontend. The 7,467 tax records are not embedded in `public/index.html`.
- The records are stored in a private Netlify Blobs store named `vatrate-private-data`.
- The public search endpoint is `/.netlify/functions/search`. It returns only matching result pages (maximum 40 records per request), not the original Excel file or an unrestricted download.
- The source Excel workbook is not included in the public build. Keep original `.xlsx` files outside `public/` and outside Git.

**Important:** tax values displayed to visitors can still be copied or collected from repeated searches. No public search website can make displayed data impossible to scrape. This package limits each response and includes a best-effort per-function-instance throttle; add a Netlify WAF / edge rate-limit rule for stronger distributed protection.

## Deploy

1. Create a private Git repository for this project.
2. Unzip this package and review the files.
3. Keep `private/records.json` on your local machine only. `.gitignore` excludes the entire `private/` directory and Excel/CSV files. Do not force-add it to Git.
4. Push the project to the private repository. The deploy contains `public/`, `netlify/functions/`, `netlify.toml`, and `package.json`, but not the private data file.
5. In Netlify, **Add new project → Import an existing project**, connect the repository, and deploy. Build command can be left blank; publish directory is `public`.
6. In Netlify project settings, copy the Project ID. Create a Netlify Personal Access Token for the one-time data seeding step.
7. On your own computer, in this project folder, run:

   ```bash
   npm install
   export NETLIFY_SITE_ID="YOUR_NETLIFY_PROJECT_ID"
   export NETLIFY_AUTH_TOKEN="YOUR_NETLIFY_PERSONAL_ACCESS_TOKEN"
   npm run seed
   ```

   On Windows PowerShell, use `$env:NETLIFY_SITE_ID="..."` and `$env:NETLIFY_AUTH_TOKEN="..."`.

8. Remove the token from the shell/session when finished. Do not add either value to frontend code, Git, or Netlify public environment variables.
9. Open the deployed site and test searches, filters, result cards, detail modal and calculator.

## Updating the private data

Replace `private/records.json` with a validated export of the updated dataset, then run `npm run seed` again using your local credentials. Do not upload the data file into `public/`.

## Security checklist

- Keep the Git repository private.
- Never commit `private/`, `.xlsx`, `.xls`, `.csv`, `.env`, or personal access tokens.
- Do not create a public download route for the data store.
- Review Netlify deploy previews before production. The same site-wide Blob store is available to all deploy contexts; avoid untrusted preview code.
- Configure a WAF / rate-limiting rule if available on your Netlify plan.
- Enable two-factor authentication on the Netlify account.
- Treat all displayed rates as public information, and verify legal applicability against official sources.

## Files

- `public/index.html` — current Vatrate UI, with server-backed search.
- `netlify/functions/search.mjs` — validated, paginated search function.
- `private/records.json` — local-only seed data; excluded from Git and public deploy.
- `scripts/seed-data.mjs` — one-time upload to private Netlify Blobs.
