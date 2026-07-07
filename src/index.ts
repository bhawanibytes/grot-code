#!/usr/bin/env node
import { setTimeout } from "node:timers/promises";
import type { StreamModel } from "./agent";
import { runCli } from "./cli";

const preview: StreamModel = async function* (messages, signal) {
  const turn = (messages.length + 1) / 2;
  yield `[Preview] Turn ${turn}. `;
  await setTimeout(800, undefined, { signal });
  yield "No model connected yet.";
};

await runCli(preview);
