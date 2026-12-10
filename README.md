# Expense Runway

A personal budget and expense tracker that answers one question: **how long will my money last this month?**

Set a monthly budget, log what you spend (by typing a normal sentence or filling in a form), and the app shows your daily limit, your spending pace, and where your money is going. Gemini AI reads your sentences, spots patterns, and gives savings tips.

It started as a Java console app and grew, step by step, into a full-stack web app. The commit history shows that progression.

**Try it live: [expense-runway.onrender.com](https://expense-runway.onrender.com)**

> ⏳ **The first load can take 2–3 minutes.** The app runs on free hosting that goes to sleep when nobody has used it for a while. The first visit wakes it up; after that it is fast.

## Features

- **Add an expense by sentence**: type "spent 450 on lunch with friends" and Gemini fills in the amount, category, and note for you to check. Manual entry is always there too.
- **Monthly budget and runway**: daily limit, burn rate, projected month-end total, and a "watch your pace" warning when you are spending too fast.
- **History**: every expense grouped by day, with month, category, and text filters. Open any expense to edit or delete it.
- **Analysis**: spending by category, a next-month forecast (average of your last 3 months), and AI insights with things to cut back on.
- **Alerts**: over-budget and unusual-expense alerts that update after every change.
- **Accounts**: sign up, log in, edit profile, change password, delete account, and password reset by email (one-time link, expires after 30 minutes).
- **Built for phones**: every screen is designed at phone width and works in any mobile browser.

## Tech stack

| Part | What it uses |
|---|---|
| Backend | Java 21, Spring Boot 4 (REST API), Spring Data JPA |
| Database | MySQL (locally), TiDB Cloud, which is MySQL-compatible (live site) |
| Security | Spring Security, JWT login tokens, BCrypt passwords |
| AI | Google Gemini API (tries several models in order if one is busy) |
| Email | Spring Mail over SMTP (Gmail app password, or Brevo/Resend) |
| Frontend | Plain HTML, CSS, and JavaScript, served by Spring Boot |
| Tests | JUnit and Spring Boot Test (71 tests) |
| Packaging | Docker and Docker Compose |
| Hosting | Render (runs the Docker image, free plan) |

## How it fits together

```
Phone or laptop browser
        │  HTTPS (handled by Render)
        ▼
Spring Boot app in a Docker container ──── Gemini API (AI features)
  ├─ HTML/CSS/JS pages                       SMTP (reset emails)
  └─ REST API under /api
        │  encrypted connection
        ▼
TiDB Cloud database (MySQL on your own computer)
```

## Run it on your computer

You need **Java 21** and **MySQL**.

1. Create the database:
   ```sql
   CREATE DATABASE expense_tracker;
   ```
2. Copy the settings file and fill it in:
   ```bash
   cp .env.example .env
   ```
   `DB_PASSWORD` and `JWT_SECRET` are required. Add `GEMINI_API_KEY` (free from [Google AI Studio](https://aistudio.google.com/apikey)) for the AI features. Everything else is optional and explained in `.env.example`.
3. Load the settings and start the app:
   ```bash
   set -a; source .env; set +a
   ./mvnw spring-boot:run
   ```
4. Open [http://localhost:8080](http://localhost:8080) and sign up.

Tables are created automatically on the first start.

To run the tests (they also need the settings loaded):
```bash
./mvnw test
```

## Run it with Docker

With Docker you don't need Java or MySQL installed: Docker Compose starts the app and its own MySQL database together.

1. Create `.env` as in step 2 above.
2. Build and start everything:
   ```bash
   docker compose up --build
   ```
3. Open [http://localhost:8080](http://localhost:8080).

What is in the setup:
- **`Dockerfile`**: a two-stage build. Maven builds the jar in the first stage; the final image has only the jar on a small Java 21 runtime and runs as a non-root user.
- **`docker-compose.yml`**: the app plus MySQL 8.4. The app waits until the database is healthy, and the data is kept in a volume so it survives restarts and rebuilds.
- **`.dockerignore`**: keeps `.env` and build leftovers out of the image.

Stop it with `Ctrl+C`, or `docker compose down`. Your data stays until you run `docker compose down -v`.

## Deployment

The live site runs on two free services:

- **[Render](https://render.com)** builds the app from this repo's `Dockerfile` and runs it, with HTTPS included. Every push to the deployed branch builds and deploys the new version automatically.
- **[TiDB Cloud](https://tidbcloud.com)** hosts the database. It speaks the MySQL protocol, so the app connects with the normal MySQL driver over an encrypted connection (`sslMode=VERIFY_IDENTITY`). The app creates the tables itself on the first start.

How it was set up:
1. Create a free TiDB Cloud cluster, run `CREATE DATABASE expense_tracker;`, generate a password, and allow connections from any IP (the free host has no fixed address; the password and encryption protect it).
2. On Render, create a **Web Service** from the GitHub repo with the **Docker** runtime and the **Free** instance type.
3. Add the settings as Render **environment variables** (never in git): `DB_URL`, `DB_USERNAME`, `DB_PASSWORD`, a new long `JWT_SECRET`, `GEMINI_API_KEY` (required, the app will not start without it), the `MAIL_*` values, and `APP_BASE_URL` set to the live address (reset links are built from it).
4. After it went live: sign up, log in, add an expense, add one by sentence, and do a full password reset with a real inbox (the link must open the live site, not localhost).

The free plan has 512 MB of memory, so the `Dockerfile` caps Java's memory use (`-XX:MaxRAMPercentage=75`) and uses a small garbage collector.

## Using the app

> **Live demo: [expense-runway.onrender.com](https://expense-runway.onrender.com)**
>
> ⏳ If nobody has used it for a while, the first load takes 2–3 minutes while the free server wakes up. Please wait, it is not broken.

Anyone with the link can use it, no install needed:

1. Open the link in any browser, on a phone or a laptop.
2. Sign up with an email and a password (8+ characters, with a number and a special character).
3. Set this month's budget, then add expenses as you spend.

Every account is private: you only ever see your own expenses, budgets, and alerts.

## Project structure

```
src/main/java/com/zeeniya/expense_tracker/
├── controller/   REST endpoints (auth, users, expenses, budgets, alerts)
├── service/      business logic: burn rate, forecasts, alerts, password reset
├── ai/           Gemini calls: sentence parsing and insights
├── security/     JWT filter and token handling
├── mail/         console and SMTP email senders
├── entity/       database tables (User, Expense, Budget, BudgetAlert, ...)
├── dto/          request and response shapes for the API
├── repository/   database queries
├── exception/    errors returned as clear JSON messages
└── config/       security and HTTP client setup
src/main/resources/static/   the frontend (one HTML page + JS file per screen)
```

## Scope and known limits

This is a portfolio project, not a production finance app. Things it does not do yet, and what the next step would be:

- **Login tokens last 5 hours and there are no refresh tokens.** A production app would use short-lived access tokens plus refresh tokens.
- **`JWT_SECRET` is a long random string.** Fine for a demo; production should use a properly generated cryptographic key, rotated and stored in a secrets manager.
- **No email verification at sign-up.** Anyone can sign up with any email address. A production app would send a confirmation link first. (Password reset already avoids revealing whether an account exists.)
- **AI answers are not guaranteed.** Gemini can answer "503: high demand" when Google is overloaded. The app tries several models in order (`GEMINI_MODELS` in `.env` changes the list) and if all fail it says the AI is not available right now and offers manual entry, which always works.
- **Password reset emails print in the console** unless SMTP is set up in `.env`. Gmail sends about 500 emails a day and may land in spam; a real launch would switch to an email service like Brevo or Resend (only `.env` changes).
- **The month-end projection assumes a steady daily rate.** A big bill early in the month (like rent on day 1) pushes the projection up. The pace warning waits until day 7 to soften this.
- **No rate limiting.** Every AI request uses the owner's Gemini key, so a public launch should add per-user limits and a quota on the key.
- **Free hosting sleeps.** Render's free plan stops the app after about 15 minutes without visitors, so the next visit waits 2–3 minutes while it starts again. A paid plan or an always-on server would remove the wait.

## Ideas for later

- **Receipt scanning**: take a photo of a receipt and let Gemini read the amount and category.
- Refresh tokens and email verification (see above).

## Feedback

Found a bug, have an idea, or something felt confusing? I'd love to hear it.

- Open an issue: [Personal-Expense-Runway issues](https://github.com/zeeniyamalik/Personal-Expense-Runway/issues/new)
- Please say what you did, what you expected, and what happened instead. A screenshot helps.

## License

All rights reserved. See [LICENSE](LICENSE).
