# BugPilot — Track. Prioritize. Resolve.

Batches 05 and 06 add private accounts. Register with a test email and password. Use + Project to create a project. Select it in the filter to rename or delete it. Keep at least one project and move or remove its issues before deletion. Create an issue, assign a project and priority, search by title or ID, then select a row to change its status. The dashboard shows counts across all issues, including a seven-day creation chart. Search filters the list and board. The project selector filters both the metrics and the list.

## Run locally
Use Node 24 with npm and Git. On Windows extract the entire ZIP into a new directory and double-click Start-BugPilot.cmd. It initializes a local Git repository if Git is available, copies .env.example if needed, installs dependencies on first launch, checks the API and starts both servers. Open http://127.0.0.1:5173 after Vite starts. Stop with Ctrl+C.

Manual equivalent from this folder (PowerShell):
```powershell
git init -b main
if (!(Test-Path .env)) { Copy-Item .env.example .env }
npm.cmd ci
npm.cmd test
npm.cmd run dev
```
For the compiled UI stop dev, run npm run build and then npm start. Open http://127.0.0.1:5050. Use npm ci again after a dependency update.

## Storage
Blank MONGODB_URI stores accounts and issues in server memory. Each account starts with an empty Inbox. Reloading the page retains changes. Restarting the API resets them. For persistent storage edit the root .env and restart. An example for an already running local MongoDB instance is
```
MONGODB_URI=mongodb://127.0.0.1:27017/bugpilot
```
For Atlas use a dedicated database and replace the example with your private connection string including the database name. Never commit .env or include credentials in screenshots. A new database starts empty. Confirm the dashboard says MongoDB, create a record, restart, sign in again and verify it remains.

## Architecture and testing
React in client/src calls Express through Vite's /api proxy. server/app.js validates requests with Zod. server/store.js supplies a demo adapter or Mongoose model. GET /api/health reports the selected mode at startup. GET and POST /api/issues list and create records. PATCH /api/issues/:id updates selected fields by UUID.

npm test runs Node and Supertest. The optional database test creates a temporary account and attempts cleanup after the workflow. Use only a disposable test database. With a running local MongoDB, in PowerShell:
```powershell
$env:TEST_MONGODB_URI='mongodb://127.0.0.1:27017/bugpilot_test'
npm.cmd test
Remove-Item Env:TEST_MONGODB_URI
```

## Account and storage design
POST /api/auth/register and /api/auth/login accept email and password. GET /api/auth/me returns the signed-in email. POST /api/auth/logout revokes all current sessions for that account. Send X-BugPilot set to 1 on writes. Projects and issues support GET and POST at their collection routes and GET, PATCH and DELETE by UUID.

Passwords are hashed using bcrypt. JWTs live in HttpOnly SameSite Strict cookies for up to eight hours. Restarting the server rotates the signing key. Each account has one workspace document with embedded projects and issues. A revision check prevents overlapping writes from replacing each other. This design suits small workspaces. Batch 02 records have no owner and are left untouched in their old collection.

## Limitations
Local development only. No TLS configuration, login throttling, recovery, team collaboration or team invitations yet. Avoid real credentials. Do not publish this as a public service. Code0 activities still need to be completed and recorded.

## Board and history
Open Board and drag a card to To do, In progress, In review or Resolved. On touch devices or with a keyboard use the status menu on the card. The card changes lanes after the server confirms the update. A status or overdue filter may hide it after a move. Clear filters clears search, priority, overdue and status while preserving the selected project.

The overdue count includes unresolved issues due before today according to the browser's calendar. Dates are stored as YYYY-MM-DD. Search includes descriptions. Summary metrics cover the selected project. Activity shows the latest 100 workspace changes across all projects, including deleted issue titles. GET /api/activities requires login.

## Upgrading
Keep the old folder intact. Copy your local .env into the new project only if you want to reuse a configured database. Demo data cannot be migrated after server shutdown. After npm ci and configuring .env, run npm run db:check for a read-only ping. Restart the API after editing .env. Test persistence by signing in, adding a card and checking it after a restart. Use the separate test database instructions above for automated database checks.

## Batch 07 and 08
After registering, click Add sample project to create eight fictional Miniutz issues. In database mode these are persistent records. The sample button is hidden while the sample project exists under its original name. The command does not replace your own work.

- N opens New issue. B opens Board. / focuses search. Escape closes the issue form. These shortcuts leave typing inside fields alone.
- Choose Light mode or Dark mode. Your browser remembers the theme locally.
- Export CSV downloads the current filtered issue set, including descriptions. The export escapes quotes and prefixes formula-like cells with an apostrophe. Treat exported data as private.
- The POST /api/sample route creates the example project and issues in a single versioned update.

### Verification
Node 24 on Linux, MongoDB 7.0.24. With a dedicated TEST_MONGODB_URI, npm test ran 27 checks with no failures or skips. Without that variable the integration test skips. To repeat the restart check, use a disposable local database, register a test account, add the example project and confirm eight issues and one activity. Stop both processes, restart MongoDB and the API using the same data directory and URI, sign back in and check those counts. Do not perform this check on a shared service.
