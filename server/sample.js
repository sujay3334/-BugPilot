import { randomUUID } from "node:crypto";
import { statuses, priorities } from "../client/src/options.js";
const examples = [
  [
    "Offline bill fails to print",
    "Disconnect the network and print a paid order.",
    0,
    1,
    1,
  ],
  [
    "Cart total misses discount",
    "Apply a coupon before adding a second item.",
    1,
    0,
    2,
  ],
  [
    "QR code clipped on mobile",
    "Review checkout at a narrow screen width.",
    2,
    2,
    3,
  ],
  [
    "Receipt footer alignment",
    "Align the tax label on compact paper.",
    3,
    3,
    4,
  ],
  ["Duplicate payment notification", "Reopen a completed order.", 1, 2, 2],
  [
    "Invoice search ignores spaces",
    "Paste an invoice number with a trailing space.",
    2,
    1,
    5,
  ],
  ["Missing stock warning", "Sell the last available unit.", 0, 3, 6],
  [
    "Shop name wraps on invoices",
    "Try a shop name longer than 32 characters.",
    3,
    0,
    0,
  ],
];
export function addSample(user) {
  const name = "Miniutz · Sample";
  if (user.projects.some((x) => x.name.toLowerCase() === name.toLowerCase()))
    return null;
  const project = { id: randomUUID(), name };
  user.projects.unshift(project);
  const now = Date.now();
  const issues = examples.map(([title, description, p, s, age]) => ({
    id: randomUUID(),
    title,
    description,
    project: name,
    priority: priorities[p],
    status: statuses[s],
    createdAt: new Date(now - age * 86400000),
    dueDate: new Date(now + (3 - age) * 86400000).toISOString().slice(0, 10),
  }));
  user.issues.unshift(...issues);
  user.activities = [
    {
      id: randomUUID(),
      at: new Date(),
      action: "Added 8 sample issues",
      label: name,
    },
    ...(user.activities || []),
  ].slice(0, 100);
  return project;
}
