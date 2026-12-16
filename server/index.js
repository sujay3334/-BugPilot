import "dotenv/config";
import { createApp } from "./app.js";
import { demoStore, mongoStore } from "./store.js";
const uri = process.env.MONGODB_URI?.trim();
try {
  const store = uri ? await mongoStore(uri) : demoStore();
  createApp(store).listen(5050, "127.0.0.1", () =>
    console.log(
      "BugPilot API on http://127.0.0.1:5050 in " + store.mode + " mode",
    ),
  );
} catch {
  console.error(
    "Could not connect to MongoDB. Check your URI, credentials and database access.",
  );
  process.exit(1);
}
