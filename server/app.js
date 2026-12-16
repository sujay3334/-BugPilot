import { addSample } from "./sample.js";
import { fileURLToPath } from "node:url";
import { randomBytes, randomUUID } from "node:crypto";
import express from "express";
import jwt from "jsonwebtoken";
import bcrypt from "bcryptjs";
import helmet from "helmet";
import rateLimit from "express-rate-limit";
import { z } from "zod";
import { priorities, statuses } from "../client/src/options.js";
const credentials = z
  .object({
    email: z.string().trim().toLowerCase().email("Enter a valid email address.").max(254, "The email address is too long."),
    password: z
      .string()
      .min(8, "The password must have at least 8 characters.")
      .refine((p) => Buffer.byteLength(p) <= 72, {
        message: "The password must have at most 72 bytes.",
      }),
  })
  .strict("Only the email and password fields are accepted.");
const project = z
  .object({
    name: z
      .string()
      .trim()
      .min(1, "Enter a project name.")
      .max(48, "The project name must have at most 48 characters."),
  })
  .strict("Only the name field is allowed.");
const issue = z
  .object({
    description: z
      .string()
      .trim()
      .max(2000, "The description must have at most 2000 characters.")
      .optional(),
    dueDate: z
      .union([z.literal(""), z.iso.date()], {
        error: "Enter the due date as YYYY-MM-DD.",
      })
      .optional(),
    title: z
      .string()
      .trim()
      .min(1, "Enter an issue title.")
      .max(90, "The issue title must have at most 90 characters."),
    project: z
      .string()
      .trim()
      .min(1, "Select an existing project.")
      .max(48, "The project name must have at most 48 characters."),
    priority: z.enum(priorities, {
      error: "Choose a priority from " + priorities.join(", ") + ".",
    }),
    status: z.enum(statuses, {
      error: "Choose a status from " + statuses.join(", ") + ".",
    }),
  })
  .strict("Only the title, description, dueDate, project, priority and status fields are allowed.");
const cookie = { httpOnly: true, sameSite: "strict", path: "/api" };
const fail = (res, status, error) => res.status(status).json({ error });
export function createApp(store) {
  const app = express(),
    key = randomBytes(32);
  app.disable("x-powered-by");
  app.use(helmet());
  app.use(express.json({ limit: "16kb" }));
  const limiter = rateLimit({
    windowMs: 15 * 60 * 1000,
    max: 100,
    message: { error: "Too many requests from this IP, please try again after 15 minutes." },
    standardHeaders: true,
    legacyHeaders: false,
  });
  app.use("/api/auth/register", rateLimit({
    windowMs: 15 * 60 * 1000,
    max: 20,
    message: { error: "Too many registrations from this IP, please try again after 15 minutes." },
    standardHeaders: true,
    legacyHeaders: false,
  }));
  app.use("/api/auth/login", rateLimit({
    windowMs: 15 * 60 * 1000,
    max: 20,
    message: { error: "Too many login attempts from this IP, please try again after 15 minutes." },
    standardHeaders: true,
    legacyHeaders: false,
  }));
  app.use("/api", limiter);
  app.use("/api", (req, res, next) => {
    res.set("Cache-Control", "no-store");
    if (req.method !== "GET" && req.get("X-BugPilot") !== "1")
      return fail(res, 403, "Missing application header.");
    next();
  });
  app.get("/api/health", (_, res) => res.json({ ok: true, mode: store.mode }));
  for (const action of ["register", "login"])
    app.post("/api/auth/" + action, async (req, res) => {
      const { email, password } = credentials.parse(req.body);
      let user = await store.find({ email });
      if (action === "register") {
        if (user) return fail(res, 409, "Email already registered.");
        user = {
          _id: randomUUID(),
          email,
          hash: await bcrypt.hash(password, 10),
          session: 0,
          revision: 0,
          projects: [{ id: randomUUID(), name: "Inbox" }],
          issues: [],
        };
        await store.create(user);
      } else if (!user || !(await bcrypt.compare(password, user.hash)))
        return fail(res, 401, "Incorrect email or password.");
      const token = jwt.sign({ sub: user._id, session: user.session }, key, {
        expiresIn: "8h",
      });
      res
        .cookie("bp", token, cookie)
        .status(action === "register" ? 201 : 200)
        .json({ email });
    });
  app.use("/api", async (req, res, next) => {
    let payload;
    try {
      payload = jwt.verify(
        req.headers.cookie?.match(/(?:^|;\s*)bp=([^;]+)/)?.[1],
        key,
        { algorithms: ["HS256"] },
      );
    } catch {
      return fail(res, 401, "Sign in to continue.");
    }
    const user = await store.find({
      _id: payload.sub,
      session: payload.session,
    });
    if (!user) return fail(res, 401, "Sign in to continue.");
    req.account = user;
    req.commit = async (data, status = 200) =>
      (await store.save(user))
        ? res.status(status).json(data)
        : fail(res, 409, "Workspace changed. Reload and retry.");
    next();
  });
  app.get("/api/auth/me", (req, res) => res.json({ email: req.account.email }));
  app.post("/api/auth/logout", async (req, res) => {
    req.account.session++;
    res.clearCookie("bp", cookie);
    await req.commit({ ok: true });
  });
  app.post("/api/sample", async (req, res) => {
    const project = addSample(req.account);
    if (!project) return fail(res, 409, "Sample project already exists.");
    return req.commit(project, 201);
  });
  app.get("/api/activities", (req, res) =>
    res.json(req.account.activities || []),
  );
  for (const type of ["projects", "issues"]) {
    const path = "/api/" + type;
    app.get(path, (req, res) => res.json(req.account[type]));
    app.get(path + "/:id", (req, res) => {
      const row = req.account[type].find((x) => x.id === req.params.id);
      return row ? res.json(row) : fail(res, 404, "Not found.");
    });
    for (const method of ["post", "patch", "delete"])
      app[method](
        path + (method === "post" ? "" : "/:id"),
        async (req, res) => {
          const user = req.account,
            rows = user[type],
            creating = method === "post",
            isProject = type === "projects";
          const row = creating
            ? { id: randomUUID() }
            : rows.find((x) => x.id === req.params.id);
          if (!row) return fail(res, 404, "Not found.");
          const before = row.status || row.name;
          function log(action) {
            user.activities = [
              {
                id: randomUUID(),
                at: new Date(),
                action,
                label: row.title || row.name,
              },
              ...(user.activities || []),
            ].slice(0, 100);
          }
          if (method === "delete") {
            if (
              isProject &&
              (rows.length === 1 ||
                user.issues.some((x) => x.project === row.name))
            )
              return fail(
                res,
                409,
                "Keep one project and move its issues before deletion.",
              );
            log(isProject ? "Deleted project" : "Deleted issue");
            rows.splice(rows.indexOf(row), 1);
            return req.commit({ ok: true });
          }
          if (isProject) {
            const { name } = project.parse(req.body);
            if (
              rows.some(
                (x) => x !== row && x.name.toLowerCase() === name.toLowerCase(),
              )
            )
              return fail(res, 409, "Project name already exists.");
            if (!creating)
              for (const item of user.issues)
                if (item.project === row.name) item.project = name;
            row.name = name;
          } else {
            const fields = creating
              ? issue.parse(req.body)
              : issue
                  .partial()
                  .refine((x) => Object.keys(x).length > 0)
                  .parse(req.body);
            Object.assign(row, fields);
            if (!user.projects.some((x) => x.name === row.project))
              return fail(res, 400, "Select an existing project.");
            if (creating) row.createdAt = new Date();
          }
          log(
            isProject
              ? creating
                ? "Created project"
                : "Renamed " + before + " →"
              : creating
                ? "Created issue"
                : before !== row.status
                  ? before + " → " + row.status
                  : "Edited issue",
          );
          if (creating) rows.unshift(row);
          return req.commit(row, creating ? 201 : 200);
        },
      );
  }
  app.use("/api", (_, res) => fail(res, 404, "Unknown endpoint."));
  app.use(
    express.static(fileURLToPath(new URL("../client/dist/", import.meta.url))),
  );
  app.use((err, req, res, next) => {
    if (err.code === 11000) return fail(res, 409, "Email already registered.");
    if (err instanceof z.ZodError) {
      const fields = err.issues.map((issue) => issue.path.join(".")).join(", ");
      const message = err.issues[0]?.message ?? "Check your fields.";
      return fail(res, 400, "Invalid " + fields + ". " + message);
    }
    if (err.status === 400) return fail(res, 400, err.message);
    if (err.status === 413) return fail(res, 413, "Request too large.");
    fail(res, 500, "Could not complete the request.");
  });
  return app;
}
