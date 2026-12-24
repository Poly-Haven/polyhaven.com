# polyhaven.com

See the parent `CLAUDE.md` for how this fits with the other services.

## Deploying

**A push to master is a production deploy to millions of users. Never run `git push` on this repo or on `api` directly.** Use `scripts/deploy.mjs`, which deploys both, in the right order, checks that everything still works, and watches for errors. It never prompts, and its last line is always `RESULT: OK`, `RESULT: NOT DEPLOYED` or `RESULT: PROBLEM`. Run it from this folder.

### Procedure

1. **See what would go out:** `node scripts/deploy.mjs status`. It lists the unpushed commits of both repos and anything blocking a deploy. Other people and agents commit to these same checkouts, so read the list and don't assume it is only your work.
2. **Check that it builds.** Website: `npm run build` once, with `CLAUDE_VERIFY_BUILD=1` set so it doesn't break a running dev server, and `NEXT_PUBLIC_API_URL` unset. Api: `npm run typecheck`. The api goes live several minutes before the website, so api changes have to keep working with the website that is live now.
3. **Get Greg's explicit go-ahead for those exact commits.** Being asked to write, fix or commit something is not a go-ahead. List the commits, and ask in the same message whether you may roll back by yourself if it goes wrong.
4. **Deploy:** `node scripts/deploy.mjs push --api <commit> --web <commit>`, with the approved hashes. Leave out the one that isn't being deployed. It pushes exactly those commits, so newer ones stay behind. **It takes 15 to 30 minutes: run it in the background and don't end your work until you have read the verdict.** Don't push, purge or change Cloudflare settings while it runs.
5. **Look at the site in a real browser once the website is live.** The script does not run JavaScript, so this is the only check that would catch a page that loads and then crashes. Open the home page, a library page, an asset page including its download menu, and every page the deploy changed, one of them at phone width. Check the console for errors. Compare anything odd with "Things that look wrong but aren't" below.
6. **Report honestly:** what is live, the verdict, what you saw in the browser, and anything you skipped. Run `node scripts/deploy.mjs check` once more about half an hour later if you can.

### What the verdicts mean

- **`OK`** (exit code 0): everything is live, purged and passing.
- **`NOT DEPLOYED`** (1): nothing was pushed and production is untouched. Fix the reason it gives. Only use `--despite-problems` when the deploy is the fix for a site that is already broken, and Greg knows.
- **`PROBLEM`** (2): production needs attention now. Tell Greg immediately, with the `PROBLEM:` lines. If a build failed, the previous version is still live and there is no hurry. If the api failed, the website was not pushed. If visitors are getting errors, roll back first and look for the cause afterwards.
- **No verdict** (the script was interrupted): don't run `push` again. The deploy carries on without the script. Follow it with `gh run list -R Poly-Haven/polyhaven.com -w purge-cloudflare.yml`, then run `node scripts/deploy.mjs check --watch`.

### Rolling back

A rollback changes production too, so it needs a go-ahead, unless Greg already gave one for this deploy. Neither kind undoes changes to data.

- **Website, seconds:** the script prints the previous commit and its Vercel deployment before it pushes. Then all three steps:
  1. `npx vercel@latest rollback <deployment url> --scope polyhaven --yes`
  2. `gh workflow run purge-cloudflare.yml -R Poly-Haven/polyhaven.com -f sha=<previous commit>`. Without this, Cloudflare keeps serving the broken pages for up to 12 hours.
  3. `node scripts/deploy.mjs check`
- **Website, afterwards:** Vercel stops putting new pushes live after a rollback, until a deployment is promoted. To ship the fix, run `push` with `--despite-problems`, and when it reports that `purge-cloudflare.yml` is in progress, run `npx vercel@latest promote <new deployment url> --scope polyhaven --yes`. The workflow waits up to 10 minutes for that.
- **Api, a few minutes:** `git revert` the commit, then deploy the revert with `push --api <commit> --despite-problems`.

### Things that look wrong but aren't

All of these came up in real deploys. Anything else that looks wrong needs explaining before you call the deploy good.

- **"Failed to register a ServiceWorker" for `download-sw.js`, in the Claude app's built-in browser.** That browser can't register any site's service worker. Check in Chrome or Edge before treating it as a bug, because downloads depend on that file.
- **A blocked `static.cloudflareinsights.com` script.** That is the browser's own tracking protection or an ad blocker.
- **An almost empty chart on `/stats`.** It takes several seconds to draw, and longer in a background tab. Wait about 15 seconds before taking a screenshot.
- **No download menu on an asset page.** Vaulted assets show "Vaulted Asset" instead. Use a free one, such as `/a/ArmChair_01`.
- **Around 2,000 to 4,000 failed `/_next/data/` requests in the first few minutes.** They come from tabs that still have the previous build open, and Next.js loads the full page instead. The path contains the build's commit: failures for the new commit are a real problem.
- **Website requests 10 to 15% lower than usual just after a deploy.** Browsers have no old copies of the new build's data files to re-check yet. Page views and downloads should stay level: if those drop, something is wrong.
- **`npm run build` changes `next-env.d.ts`, and warns about pages with more than 128 kB of data.** Undo the change with `git checkout -- next-env.d.ts`. The warnings are not new.

### How it works

- Vercel builds each push to master. When it reports success, `.github/workflows/purge-cloudflare.yml` waits until only the new build has been seen for a full minute, purges `polyhaven.com` and `www` from Cloudflare twice, and checks the site. The api's own workflow purges `api.polyhaven.com` after both nodes are updated.
- **The wait matters.** Vercel serves the old and new builds mixed for around 10 seconds. Purging during that puts old pages back in Cloudflare for 12 hours, without the scripts and styles they need. This is the likely cause of the errors many users reported when we used to purge right away.
- **Leave the "polyhaven.com/*" page rule in Cloudflare on "Cache Everything", always.** Older notes describe switching it to "Bypass" during a deploy. That is no longer done, and forgetting to switch it back sends all traffic to Vercel, which is very expensive.
- Skew Protection is on in Vercel, for 30 days, so tabs that were open during a deploy can still load the files of the build they came from. The 30 days count from when that build was created, so it doesn't help if the previous deploy was longer ago than that.
- To purge by hand: `gh workflow run purge-cloudflare.yml -R Poly-Haven/polyhaven.com`.
- Both repos need the secrets `CLOUDFLARE_ZONE` and `CLOUDFLARE_PURGE_TOKEN`. The token is the same one admin uses for its purges, so replacing it means updating admin and both repos. Error rates come from `CLOUDFLARE_ANAL_TOKEN` in admin's `.env.local`, so deploy from a machine that has it.
- The pages and endpoints that get checked are listed at the top of `scripts/siteChecks.mjs`. Add to them when you add a new kind of page or an endpoint others depend on.

## i18n / i18nexus

i18nexus is the source of truth; `public/locales/**` is generated. **Never hand-edit a locale file to
change a translation** — the next pull overwrites it.

There is an `i18nexus` skill in `.claude/skills/i18nexus` with a `scripts/import.js` that is the
right tool for changing a translation (dry-runs by default, diffs, backs up, polls until the value
lands, fails loudly on unintended changes). **`.claude` is gitignored**, so that skill may not exist
in a fresh clone — hence the facts below live here, in a tracked file.

`npm run translate` (`i18nexus pull && jsonsort`) pulls **every** namespace, so it can bring down
unrelated translation edits other people made since the last pull. Check
`git diff --numstat public/locales` and split anything that isn't yours into its own commit. Most
files come back "modified" with zero line changes — i18nexus writes LF, the repo stores CRLF — and
those are no-ops on commit.

### The CLI cannot write per-locale translations. The API can.

`npx i18nexus` offers only `pull`, `add-string`, `update-string`, `delete-string` and `import`, and
every write command operates on the **English base string**; `update-string` has no translations
field at all. That is a limit of the CLI, **not of i18nexus** — do not conclude from a CLI `--help`
that setting a French string is impossible.

Auth for the REST API is `Authorization: Bearer <I18NEXUS_PERSONAL_ACCESS_TOKEN>` plus
`?api_key=<I18NEXUS_API_KEY>`; both are in `.mcp.json` (gitignored). `@i18nexus/mcp` is a thin
wrapper over the same endpoints, so `npm pack @i18nexus/mcp` and reading `dist/i18nexusClient.js` is
the quickest way to find a request shape. Verified 2026-09-17:

- `POST /project_resources/import.json` — what `import.js` wraps, and the way to change the
  translations of a string that already exists. Merges by key; unlisted keys and other languages are
  untouched. Values land **unconfirmed**, which is the normal flow — a human confirms them in the
  web UI later, and there is no API to confirm them.
- `POST /project_resources/base_strings.json` — add a string. **Accepts
  `translations: { fr: "...", … }`, but only at creation.** Omitted languages get machine-translated.
- `PATCH /project_resources/base_strings.json` — base string only. `id` is an **object**,
  `{ namespace, key }`; a string `id` 422s with "Incorrect format for 'id'". A `translations` field
  is **silently ignored**: 200, nothing changed.
- `DELETE /project_resources/base_strings.json` — same object `id`, and returns **204**, not 200.
  Don't gate a follow-up call on `status === 200`.
- `POST /project_resources/base_strings/bulk_create.json` — create-only. An existing key returns 200
  with `{"base_strings_invalid_values":["<key>"]}` and writes nothing.
- `GET /project_resources/project.json` — project settings. Ours has
  `mcp_prefer_agent_translations: true`, so **supply translations when adding a string**. Add one
  without them and every language is machine-translated: that is how `common:more` first arrived with
  French "En savoir plus" ("learn more") on a show-more button.
- `GET /project_resources/languages.json` — `full_code` matches the `public/locales/<code>` folder
  names. 27 targets plus English.
- `GET /project_resources/translations/<lang>/<namespace>.json` — read one locale back without a full
  pull. `confirmed_only=true` is **silently ignored here** and returns everything, which looks like a
  fully-confirmed locale; use the MCP's `get_translation_json` with `confirmedOnly` for that.

**Do not fix an existing translation by deleting and re-POSTing the string.** It works, but it throws
away every confirmed translation on it, and re-sending only the languages you care about lets
i18nexus re-machine-translate the rest. Reads also lag writes by ~10–30s, so poll rather than
checking once.

### Choosing a key

Prefer `common` for any string a second page might want: it is loaded on every page, so it costs
nothing extra. A namespace added to a page's `serverSideTranslations` is serialised into that page's
`__NEXT_DATA__` for every locale — pulling `home` onto the asset page to reuse one word cost 2.5 KB
(en) / 3.0 KB (de) per page view, and German asset pages already sit at Next's 128 KB warning
threshold.

Reusing an existing key across contexts has a second cost: a translator retuning it for the original
context silently changes it everywhere else it is used.
