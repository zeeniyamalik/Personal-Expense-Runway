# FRONTEND_PROGRESS

Plain HTML, CSS and JS in `src/main/resources/static`. No backend changes: if an endpoint or field is missing, it is listed under "Backend gaps" with what, why and the change needed.
Figma file: `HDac6KVUQlf53BkDuo3WWW`. Frame names come from `FIGMA_DESIGN_GAPS.md`; layouts must be read from Figma or from PNG exports before a screen is built.

## Blocker (2026-11-17)

The Figma MCP call limit on the Starter plan is used up (`get_metadata` refused on 2026-11-17). Screens cannot be matched to Figma until either the limit resets or PNG exports of each frame are provided. No screen after Home has been started.

## Agreed plan (2026-11-17)

- The user will share the complete Figma flow as PNG exports in a folder, later, when they continue.
- Screens that are not in the Figma file (the "missing screens" in `FIGMA_DESIGN_GAPS.md`, section B) are built by me: interpret them from the user's designs and the other screens, in the same style. Ask the user only when something cannot be worked out.
- Nothing after Home is started. First step next session: read the exported folder, list the frames in flow order, and update the "Screens still to build" list below.
- Before each commit: `/code-review` on the diff, show the findings, get the commit message approved (see CLAUDE.md).

## Order of work

1. Home, then Expenses and every screen after it
2. Home, then Budget and every screen after it
3. Every section under the 4 bottom tabs (Home, Budget, History, Analysis)

## Done

| Screen | Files | Endpoints | Notes |
|---|---|---|---|
| Login, signup, forgot, reset (auth.html) | `auth.html`, `css/auth.css`, `js/auth.js` | `/api/auth/*` | committed earlier |
| Add expense flow (sentence, review, manual, AI-unavailable popup, saved, not saved, invalid amount) | `add-expense.html`, `js/add-expense.js`, `css/app.css` | `POST /expenses/parse/preview`, `POST /expenses` | built 2026-11-23 from `designs-png/`; checked in headless Chrome against a mock API; not committed yet |
| Account (details, log out with confirm) | `account.html`, `js/account.js` | `GET /users/me` | avatar on Home opens it; Log out moved here; edit profile, change password and delete account still to build |
| Home (5 states) | `home.html`, `css/app.css`, `js/home.js` | `GET /expenses/burn-rate`, `/alerts/active`, `/expenses?from&to`, `/expenses/summary/category?month` | commit `eacce8f`; checked in headless Chrome; no-budget Home added: budget card first, expenses below, no runway cards; Log out lives on Account |

## Screens still to build (endpoints that exist for each)

Names are from `FIGMA_DESIGN_GAPS.md`; the exact list is confirmed once the frames can be read.

**Home → Expenses**
- Add expense (sentence box): `POST /expenses/parse/preview` `{userInput}`
- Review expense (saves): `POST /expenses`; `categoryChanged` gives the "We filed this under ..." note
- Manual expense, and its "service unavailable" variant (parse answers 503): `POST /expenses`
- Expense saved / not saved / invalid amount: result states of `POST /expenses` (max Rs. 10,000,000)

**Home → Budget**
- Monthly budget: `GET /budgets/{month}` (404 when none), `GET /expenses/burn-rate`
- Edit your budget: `PUT /budgets/{month}`; set next month: `POST /budgets`; delete: `DELETE /budgets/{month}`
- Budget history: `GET /budgets/history`

**Bottom tabs**
- Home: done
- Budget: as above
- History: `GET /expenses?category&from&to`, `GET /expenses/{id}`, `PUT /expenses/{id}`, `DELETE /expenses/{id}` (search filters in the browser)
- Analysis: `GET /expenses/summary/category?month`, `/expenses/summary/monthly`, `/expenses/forecast`, `GET /ai/insights`
- Alerts: `GET /alerts/active`, `PUT /alerts/{id}/dismiss`
- Account: `GET/PUT /users/me`, `PUT /users/me/password`, `DELETE /users/me`

## Backend gaps

None found so far. To be rechecked against each Figma frame.

## Decisions to keep

- Search expenses in the browser; no Undo for dismissed alerts; forecast shows the flat 3-month average (see `FIGMA_DESIGN_GAPS.md`, section D).
- Frontend-design skill (CLAUDE.md) is not available in this session.
