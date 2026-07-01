import assert from "node:assert/strict";
import { test } from "node:test";
import manifest from "../package.json" with { type: "json" };

test("the compiled grot entry point prints its startup message", async (t) => {
  const chunks = [];
  const output = t.mock.method(process.stdout, "write", (chunk) => {
    chunks.push(String(chunk));
    return true;
  });

  await import(new URL(`../${manifest.bin.grot}`, import.meta.url));
  output.mock.restore();
  assert.match(chunks.join(""), /^Grot Code/);
});
