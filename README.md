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
npx tsx courses/sync.ts <term> ICS        # ICS courses + pathway related courses (MATH/ECE)
npx tsx courses/sync-gened.ts <term>     # all GenEd-tagged subjects (~5 min)
npx tsx courses/gened.ts <term>          # GenEd requirement catalogs
npx tsx src/export-catalog.ts            # data/*.json + data/csv/* exports
npm run seed                             # reload Postgres (term-scoped, retires stale CRNs)
npx prisma migrate dev                   # only when schema.prisma changed
```

Each sync aborts without touching existing files if any subject fails, so a broken refresh can't wipe the last good catalog. The term and last-refresh timestamp are exported as `catalogTerm`/`catalogSyncedAt` and shown in the course browser header.

**Cadence:** course schedules change when the university rebuilds the term (~monthly); seat counts move during registration. Weekly refreshes are sufficient; daily adds ~1,400 requests to UH's API for little benefit. Run the full pipeline before each registration period and after any Banner schedule rebuild.

See the [Developer Guide](https://ebicsa-uhm.github.io/#developer-guide) for the data model, testing, and continuous integration.