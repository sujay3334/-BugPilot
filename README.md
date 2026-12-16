# BugPilot

A personal issue tracker for developers. Record a bug, assign a priority and due date, then move it through review and resolution. Each account has a private workspace.

## Try it in three minutes

Use Node.js 24 with npm. From the project root run

~~~sh
npm ci
npm run dev
~~~

Open [BugPilot](http://127.0.0.1:5173). Register with test credentials and choose **Add sample project**. This creates eight fictional Miniutz issues. Open **Board**, move a card to **In progress**, and check **Activity**. On a phone, use the status menu on each card.

With no MONGODB_URI configured, the API stores data in memory. Restarting it clears demo accounts and issues.

## Persistent storage

Copy .env.example to .env in the project root if .env does not exist. Set MONGODB_URI to a dedicated MongoDB database. For a running local instance use

~~~dotenv
MONGODB_URI=mongodb://127.0.0.1:27017/bugpilot
~~~

For Atlas, use the driver URI with the bugpilot database name. Keep credentials out of Git. Run `npm run db:check` to ping MongoDB, then restart the API. To check writes, register, move a card, restart the server and sign in again. Confirm the card remains in its new lane.

## Using the workspace

- Create and rename projects. Move issues out before deleting a project.
- Search issue titles and descriptions. Filter by project, status, priority or overdue date. Export the filtered results to CSV.
- Review seven days of issue creation, priority distribution and the latest 100 workspace events.
- Press **N** to create an issue, **B** for the board, or **/** to search. Switch between light and dark themes.

## Architecture

~~~mermaid
flowchart TD
  UI["React 19 client"] --> |"JSON over /api"| API["Node.js and Express 5"]
  API --> Auth["JWT session and Zod validation"]
  Auth --> Store["Workspace storage"]
  Store --> DB["Mongoose and MongoDB"]
  Store --> Demo["In-memory demo"]
~~~

Vite proxies development requests to port 5050. Express verifies the session cookie and loads the signed-in user's workspace. Passwords are hashed with bcrypt. Projects, issues and activity are embedded in one workspace document. A revision check rejects conflicting writes with HTTP 409. Reload before retrying.

## Testing and production build

~~~sh
npm test
npm run build
npm start
~~~

Stop the development server before npm start. The compiled app runs at [port 5050](http://127.0.0.1:5050). Node's test runner and Supertest cover authentication, account isolation, issue workflows, validation, response headers and CSV output. The MongoDB test requires TEST_MONGODB_URI in the shell pointing to a disposable test database. It skips by default.

## Development with AI

Code0 helped review architecture, implement authentication rate limits and add Helmet response headers and tests. [Development notes and verification](CODE0_USAGE.md) distinguish observed results from suggestions. ChatGPT also assisted with application development, debugging and documentation.

## Limitations

Designed for local use. The signing key rotates when the backend restarts, so persistent users sign in again. Workspaces load as a whole and suit small projects. Shared team boards and password recovery are outside this version.

## Screenshots

![BugPilot screen 1](docs/screenshots/Screenshot%202026-12-17%20020353.png)

![BugPilot screen 2](docs/screenshots/Screenshot%202026-12-17%20021337.png)

![BugPilot screen 3](docs/screenshots/Screenshot%202026-12-17%20021344.png)

![BugPilot screen 4](docs/screenshots/Screenshot%202026-12-17%20021350.png)

![BugPilot screen 5](docs/screenshots/Screenshot%202026-12-17%20021354.png)

![BugPilot screen 6](docs/screenshots/Screenshot%202026-12-17%20021359.png)

![BugPilot screen 7](docs/screenshots/Screenshot%202026-12-17%20021426.png)
