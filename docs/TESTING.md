# Testing

| Command | What it covers | Needs |
| --- | --- | --- |
| `npm run check` | Lint, types, legacy API build, production build | |
| `npm test` | API: accounts, authorization, courses, grading, quizzes, parents, admin, files, import, admin script | A build, PostgreSQL |
| `npm run test:e2e` | Browser: every page on desktop, tablet and phone, plus a full journey across all four roles | A build, PostgreSQL, Chrome |
| `npm run test:worker` | The API suite on Cloudflare's runtime | `npx opennextjs-cloudflare build`, PostgreSQL |

Run one file by adding part of its name: `node scripts/test.mjs api auth`.

## Test data

The runner reads the PostgreSQL server from `.env.local`, creates a separate `tutorpulse_test_*` database, applies every migration and drops the database afterwards. Your own database is not touched. The PostgreSQL user must be allowed to create databases. **Do not point it at a production server.**

| Variable | Purpose |
| --- | --- |
| `BROWSER_PATH`, `BROWSER_CHANNEL` | Use a browser other than installed Chrome |
| `SCREENSHOTS` | Folder to save a screenshot of every page |

Each page is checked for console errors, failed requests, sideways scrolling and WCAG A/AA problems that axe can detect. Automated checks do not replace trying the app with a keyboard and a screen reader.

## Not tested

- Real email delivery: tests run with email turned off.
- Automated tests do not run against the live site. It was checked by hand in Chrome as each role.
- Browsers other than Chrome.
- Load beyond short local bursts.

`npm run test:controls` follows every link and presses every button in the four signed-in areas.

GitHub Actions runs `check`, `test`, `test:controls` and `test:e2e` on every push and pull request.
