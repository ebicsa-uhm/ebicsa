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

See the [Developer Guide](https://ebicsa-uhm.github.io/#developer-guide) for the data model, testing, and continuous integration.