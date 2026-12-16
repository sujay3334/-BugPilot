import mongoose from "mongoose";
import { priorities, statuses } from "../client/src/options.js";
// A single versioned workspace per account keeps project changes atomic.
export function demoStore() {
  const users = new Map();
  return {
    mode: "demo",
    async find(filter) {
      return structuredClone(
        [...users.values()].find((u) =>
          Object.entries(filter).every(([k, v]) => u[k] === v),
        ),
      );
    },
    async create(user) {
      if ([...users.values()].some((u) => u.email === user.email))
        throw Object.assign(Error(), { code: 11000 });
      users.set(user._id, structuredClone(user));
    },
    async save(user) {
      if (users.get(user._id)?.revision !== user.revision) return false;
      users.set(
        user._id,
        structuredClone({ ...user, revision: user.revision + 1 }),
      );
      return true;
    },
  };
}
export async function mongoStore(uri) {
  await mongoose.connect(uri, { serverSelectionTimeoutMS: 6000 });
  const project = new mongoose.Schema(
    { id: String, name: String },
    { _id: false },
  );
  const issue = new mongoose.Schema(
    {
      id: String,
      title: String,
      description: String,
      dueDate: String,
      project: String,
      priority: { type: String, enum: priorities },
      status: { type: String, enum: statuses },
      createdAt: Date,
    },
    { _id: false },
  );
  const User = mongoose.model(
    "Workspace",
    new mongoose.Schema({
      _id: String,
      email: { type: String, unique: true, required: true },
      hash: String,
      revision: Number,
      session: Number,
      projects: [project],
      issues: [issue],
      activities: [
        { id: String, at: Date, action: String, label: String, _id: false },
      ],
    }),
  );
  await User.init();
  return {
    mode: "mongodb",
    find: (filter) => User.findOne(filter).lean(),
    create: (user) => User.create(user),
    async save({ _id, revision, projects, issues, activities, session }) {
      const result = await User.updateOne(
        { _id, revision },
        {
          $set: { projects, issues, activities, session },
          $inc: { revision: 1 },
        },
        { runValidators: true },
      );
      return result.modifiedCount === 1;
    },
  };
}
