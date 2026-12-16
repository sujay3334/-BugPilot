import { test } from "node:test";
import assert from "node:assert/strict";
import { cell, csv } from "../client/src/export.js";
for (const value of ["=1+1", " +1", "-2", "@SUM", "\t2", "\r3"])
  test("neutralize " + JSON.stringify(value), () =>
    assert.equal(cell(value), "\"'" + value + '"'),
  );
test("escape quotes commas and line breaks", () =>
  assert.equal(cell('a,"b"\nc'), '"a,""b""\nc"'));
test("empty export only includes headers", () =>
  assert.equal(csv([]).split("\r\n").length, 1));
test("exports only requested columns", () =>
  assert(
    !csv([{ title: "visible", internal: "private" }]).includes("private"),
  ));
