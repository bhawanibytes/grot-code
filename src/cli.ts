import { createInterface } from "node:readline";
import { createAgent, type StreamModel } from "./agent";
import { localCommand } from "./cli/commands";
import { runTurn } from "./cli/turn";

export async function runCli(
  model: StreamModel,
  input: NodeJS.ReadableStream = process.stdin,
  output: NodeJS.WritableStream = process.stdout,
) {
  const terminal = createInterface({ input, output, historySize: 0 });
  const write = (text: string) => output.write(text);
  let agent = createAgent(model);
  const clear = () => {
    agent = createAgent(model);
  };

  let closed = false;
  terminal.once("close", () => {
    closed = true;
  });
  write("Grot Code — type /help for commands.\n");
  terminal.prompt();
  try {
    for await (const raw of terminal) {
      const line = raw.trim();
      if (line === "/exit") break;

      const response = localCommand(line, clear);
      if (response === undefined) {
        await runTurn(agent, line, terminal, write);
      } else if (response) {
        write(`${response}\n`);
      }
      if (!closed) terminal.prompt();
    }
  } finally {
    terminal.close();
  }
}
