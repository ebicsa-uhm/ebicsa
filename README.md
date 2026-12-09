[![ci](https://github.com/ebicsa-uhm/ebicsa/actions/workflows/ci.yml/badge.svg)](https://github.com/ebicsa-uhm/ebicsa/actions/workflows/ci.yml)

# Even Better ICS Advising (EBICSA)

For the user guide, full developer guide, and project history, please see https://ebicsa-uhm.github.io/.

## Installation

1. **Install Node.js and PostgreSQL**, then create a database for the app:
	```bash
	createdb ebicsa
	```

2. **Clone this repo:**
	```bash
	git clone https://github.com/ebicsa-uhm/ebicsa.git
	cd ebicsa
	```

3. **Install dependencies:**
	```bash
	npm install
	```

4. **Create your .env file:**
	- Copy `sample.env` to `.env`, put your PostgreSQL password in `DATABASE_URL`, set `AUTH_SECRET` to any long random string, and add a `GEMINI_API_KEY` for the chat assistant.

5. **Run database migrations:**
	```bash
	npx prisma migrate dev
	```

6. **Generate Prisma client:**
	```bash
	npx prisma generate
	```

7. **Seed the database:**
	```bash
	npm run seed
	```

8. **Start the development server:**
	```bash
	npm run dev
	```

The app will be available at [http://localhost:3000](http://localhost:3000). Sign in with `john@foo.com` / `changeme`.

## Refreshing the course catalog

Course data is generated offline from the public UH Banner "Class Availability" API and committed to the repo — the site itself never calls Banner. To refresh for a new term (or to pick up schedule/seat changes):

```bash
npx tsx courses/sync.ts <term> ICS       # 1. ICS courses + pathway related courses (MATH/ECE) -> staged
npx tsx courses/sync-gened.ts <term>    # 2. all GenEd-tagged subjects (~5 min)              -> staged
npx tsx courses/gened.ts <term>         # 3. GenEd requirement catalogs                       -> staged
npx tsx courses/publish.ts              # 4. promote all three only if complete and same term
npx tsx src/export-catalog.ts           # 5. data/*.json + data/csv/* exports
npx prisma migrate dev                  # 6. apply any new migrations (before seeding)
npx prisma generate                     # 7. regenerate the Prisma client (before seeding)
npm run seed                            # 8. reload Postgres (term-scoped, retires stale CRNs)
```

Steps 1–3 write `*.next` files beside the live ones; nothing goes live until step 4. Publish refuses — and the previous complete snapshot stays live — if any sync failed, if ICS or GenEd came back empty, if the three parts are from different terms, or if the term isn't supported (`YYYY10` = Fall, `YYYY30` = Spring). The export, the seed, and the build also reject mixed terms. Re-run the failed step and publish again.

**For a new term,** also update `ICS_COURSE_TERM` in `src/lib/schedule-builder.ts` to the new term's label (e.g. `'Spring 2027'`) — saving schedules only accepts sections from that term, and `unit-tests/catalog.test.ts` fails CI if it disagrees with the catalog.

The course browser header shows the term and the sync time of the complete snapshot (the older of the ICS and GenEd syncs).

**Cadence (Issue 44):** refreshes are run **manually, once a week**, by a maintainer, plus once before each registration period and after any Banner schedule rebuild. Course schedules change when the university rebuilds the term (~monthly) and seat counts move during registration, so weekly is enough; daily would add ~1,400 requests to UH's API for little benefit. Automating this with a scheduled GitHub Action is tracked as a separate follow-up issue.

See the [Developer Guide](https://ebicsa-uhm.github.io/#developer-guide) for the data model, testing, and continuous integration.