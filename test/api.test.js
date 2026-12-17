import test from "node:test";
import assert from "node:assert/strict";
import request from "supertest";
import mongoose from "mongoose";
import { randomUUID } from "node:crypto";
import { createApp } from "../server/app.js";
import { demoStore, mongoStore } from "../server/store.js";

const app = createApp(demoStore());
const agent = (server = app) => request.agent(server).set("X-BugPilot", "1");
const account = () => ({
  email: randomUUID() + "@example.org",
  password: "Example1234",
});
const valid = {
  title: " Test issue ",
  priority: "High",
  status: "To do",
  project: "Inbox",
};

async function register(server = app) {
  const api = agent(server),
    user = account();
  const res = await api.post("/api/auth/register").send(user).expect(201);
  assert.deepEqual(res.body, { email: user.email });
  return { api, user, cookie: res.headers["set-cookie"][0].split(";")[0] };
}

for (const path of ["projects", "issues", "auth/me"]) {
  test("private " + path, async () => {
    await agent()
      .get("/api/" + path)
      .expect(401);
  });
}

test("invalid credentials", async () => {
  await agent()
    .post("/api/auth/register")
    .send({ ...account(), password: "x" })
    .expect(400);
});

test("duplicate email", async () => {
  const { api, user } = await register();
  await api
    .post("/api/auth/register")
    .send({ ...user, email: user.email.toUpperCase() })
    .expect(409);
});

test("logout invalidates old token and login works", async () => {
  const { api, user, cookie } = await register();
  await api.post("/api/auth/logout").expect(200);
  await agent().get("/api/auth/me").set("Cookie", cookie).expect(401);
  await api
    .post("/api/auth/login")
    .send({ ...user, password: "wrong123" })
    .expect(401);
  await api.post("/api/auth/login").send(user).expect(200);
  await api.get("/api/auth/me").expect(200, { email: user.email });
});

test("workspace ownership", async () => {
  const { api } = await register(),
    other = (await register()).api;
  const issue = (await api.post("/api/issues").send(valid)).body;
  const project = (await api.get("/api/projects")).body[0];
  await other.get("/api/issues").expect(200, []);
  for (const path of ["issues/" + issue.id, "projects/" + project.id]) {
    for (const method of ["get", "patch", "delete"])
      await other[method]("/api/" + path).expect(404);
  }
  await api.get("/api/issues/" + issue.id).expect(200, issue);
});

async function workflow(api) {
  const p = (
    await api.post("/api/projects").send({ name: "Pilot" }).expect(201)
  ).body;
  const path = "/api/projects/" + p.id;
  const row = (
    await api
      .post("/api/issues")
      .send({ ...valid, project: p.name })
      .expect(201)
  ).body;
  assert.equal(row.title, "Test issue");
  await api.delete(path).expect(409);
  await api.patch(path).send({ name: "Miniutz" }).expect(200);
  const url = "/api/issues/" + row.id;
  await api.patch(url).send({ status: "Resolved" }).expect(200);
  const saved = (await api.get(url)).body;
  assert.equal(saved.project, "Miniutz");
  assert.equal(saved.status, "Resolved");
  await api.delete(url).expect(200);
  await api.delete(path).expect(200);
}

test("project and issue lifecycle", async () =>
  workflow((await register()).api));

for (const [key, value] of Object.entries({
  title: "  ",
  priority: "Huge",
  status: "none",
  project: "none",
  owner: "invalid",
})) {
  test("invalid " + key, async () => {
    const { api } = await register();
    await api
      .post("/api/issues")
      .send({ ...valid, [key]: value })
      .expect(400);
  });
}

test("MongoDB workflow", { skip: !process.env.TEST_MONGODB_URI }, async () => {
  try {
    const store = await mongoStore(process.env.TEST_MONGODB_URI);
    const { api, user } = await register(createApp(store));
    try {
      await workflow(api);
    } finally {
      await mongoose.model("Workspace").deleteOne({ email: user.email });
    }
  } finally {
    await mongoose.disconnect();
  }
});

test("private history and status transitions", async () => {
  const { api } = await register();
  const other = (await register()).api;
  const row = (
    await api
      .post("/api/issues")
      .send({ ...valid, description: "Reproduce", dueDate: "2028-02-29" })
      .expect(201)
  ).body;
  const url = "/api/issues/" + row.id;
  await api.patch(url).send({ status: "In progress" }).expect(200);
  const updated = (await api.get(url)).body;
  assert.equal(updated.description, "Reproduce");
  assert.equal(updated.dueDate, "2028-02-29");
  await api.delete(url).expect(200);
  assert.deepEqual(
    (await api.get("/api/activities")).body.map((x) => x.action),
    ["Deleted issue", "To do \u2192 In progress", "Created issue"],
  );
  await other.get("/api/activities").expect(200, []);
});

for (const fields of [
  { dueDate: "2027-02-29" },
  { description: "x".repeat(2001) },
])
  test("reject invalid " + Object.keys(fields)[0], async () => {
    const { api } = await register();
    await api
      .post("/api/issues")
      .send({ ...valid, ...fields })
      .expect(400);
    await api.get("/api/activities").expect(200, []);
  });

test("sample project is private and cannot be added twice", async () => {
  const { api } = await register();
  await agent().post("/api/sample").expect(401);
  await api.post("/api/sample").expect(201);
  await api.post("/api/sample").expect(409);
  assert.equal((await api.get("/api/issues")).body.length, 8);
  assert.equal((await api.get("/api/activities")).body.length, 1);
  await (await register()).api.get("/api/issues").expect(200, []);
});

// --- Tests for security improvements (Helmet, rate limiting) ---

// Use a separate app instance so its rate limiter buckets are isolated.
const secureApp = createApp(demoStore());
const secureAgent = () => request.agent(secureApp).set("X-BugPilot", "1");

test("helmet security headers on API responses", async () => {
  const res = await secureAgent().get("/api/health").expect(200);
  const headers = res.headers;
  assert.ok(headers["x-content-type-options"], "X-Content-Type-Options missing");
  assert.equal(headers["x-content-type-options"], "nosniff");
  assert.ok(headers["x-frame-options"], "X-Frame-Options missing");
  assert.equal(headers["x-frame-options"], "SAMEORIGIN");
  assert.ok(headers["content-security-policy"], "CSP missing");
});

test("helmet security headers on static files (frontend)", async () => {
  const res = await request(secureApp).get("/");
  const headers = res.headers;
  assert.ok(
    headers["x-content-type-options"] === "nosniff",
    "Static file missing nosniff",
  );
});

test("rate limiting kicks in on login after threshold", async () => {
  const user = account();
  // Perform max allowed requests to exhaust the login bucket for this IP.
  for (let i = 0; i < 20; i++) {
    await secureAgent()
      .post("/api/auth/login")
      .send({ ...user, password: "wrong123" })
      .expect(401);
  }
  // Now the next request should be rate limited.
  const res = await secureAgent()
    .post("/api/auth/login")
    .send(user)
    .expect(429);
  assert.match(res.body.error, /Too many login attempts/i);
});

test("rate limiting does not block other endpoints while login is throttled", async () => {
  await secureAgent().get("/api/health").expect(200);
});
