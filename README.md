# 75th Ranger Regiment | BRM5 — Version 3.2

A full-stack, unofficial Roblox roleplay community portal. Public sections: Recruitment, Personnel & Ranks, Uniforms, and Activities. The owner-only dashboard has application decisions and personnel/promotion management. No applicant accounts, no real-name fields or analytics. Roblox usernames are pseudonymous identifiers, not fully anonymous.

## Run locally
Install Node.js 22.13+ from https://nodejs.org/. Extract the ZIP and open a terminal in the extracted folder. Set a private, unique owner password of at least 16 characters without leading/trailing spaces. Never send it in chat or add it to source code.

Windows PowerShell:
```
$env:OWNER_PASSWORD = 'REPLACE-WITH-YOUR-PRIVATE-PASSWORD'
node local-server.mjs
```
macOS/Linux:
```
read -s OWNER_PASSWORD; export OWNER_PASSWORD
node local-server.mjs
```
Open http://localhost:8787. The local database persists in `.local/ranger.sqlite`. Keep the terminal open. Local server is loopback-only, not intended for internet hosting. Opening the HTML alone will not enable the backend.

## Public deployment — Cloudflare Workers + D1 free tier
1. Create a free Cloudflare account and install Node.js. Open a terminal in the extracted project.
2. Run `npm install` then `npx wrangler login` and authorize in your browser.
3. Run `npx wrangler d1 create ranger-brm5-db`. Copy the database ID into `wrangler.jsonc` in place of `REPLACE_WITH_DATABASE_ID`. Verify the binding is named DB if Wrangler updates the file automatically.
4. Run `npx wrangler d1 migrations apply ranger-brm5-db --remote`.
5. Run `npx wrangler deploy` and note the HTTPS address displayed.
6. Run `npx wrangler secret put OWNER_PASSWORD` and enter your private unique password (at least 16 characters, no leading/trailing spaces).
7. Open the HTTPS site, submit a fictional test application, sign into Owner access, approve and promote it. Check that signing out blocks the dashboard. Remove test records.

This is a full-stack Workers project, not a static Pages upload. Cloudflare free-tier limits apply. The deployed D1 database is separate from local SQLite. See https://developers.cloudflare.com/d1/get-started/ and https://developers.cloudflare.com/workers/wrangler/configuration/.

## Features and decisions
- Applications: Roblox username, specialization, optional in-game experience, motivation and consent. Owner approves/rejects with a reason. Approval creates a Private record automatically.
- Promotions: owner selects a higher rank, provides a reason (10–2,000 characters), and records old/new ranks, username, date and owner authorization. Rank skipping is allowed. Entry to General ranks requires leadership confirmation. Database enforces one General of the Army.
- Owner-only roster, filtering, search, JSON export and record deletion. Removing a member permanently deletes their associated application and promotion history for privacy. Keep exports private.
- Server-side password secret, rate-limited login, hashed random session tokens, eight-hour expiration and secure HTTP-only SameSite cookies. Private APIs check authentication. No default credentials. Password rotation does not revoke active sessions; delete rows from `sessions` to revoke them.
- The repeated First Sergeant was consolidated; unfinished descriptions remain pending. Edit `public/ranks.js` for descriptions. Do not reorder or add ranks after deployment without a database migration, because rank IDs are stored in the database.
- No CAPTCHA, automated Roblox identity verification or live Discord integration. Verify usernames through your Roblox community before approving. Add abuse protection if needed. Add your real community contact and review youth privacy, moderation and Roblox rules before public launch. Do not collect real-world personal information or private off-platform contact details from players. Use age-appropriate Roblox communication tools. Hosting providers may process ordinary connection data.

## Testing
`npm test` runs an API integration test using SQLite, including authentication, origin protection, consent, duplicate prevention, approval/rejection, promotions, rank uniqueness, deletion and logout. Public deployment still needs account authorization and live verification.

## V3.0 uniform guide
New public Uniforms section: infantry regulations and two cropped supplied screenshots; proposed Medical, Flight / Airforce and Administration role concepts with original schematic avatar illustrations. No database migration is required. The two owner modules and backend are unchanged.

V3.1 adds inventory for all six roles and targets the existing falling-bird-4170 Worker. Proposed gear availability is unverified.

## V3.2
Adds the public Activities section (Territory raids, PvP, Mission assistance), the supplied Discord invite in the navigation, hero, activity section and footer, and the Instagram creator credit @ltr_max_. Links are external; no Discord bot or account integration. No backend or database schema changes. Existing database can be reused.
