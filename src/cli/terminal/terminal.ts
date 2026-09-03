import { ReadStream, WriteStream } from "node:tty"
import { createWorkspaceProgress, type WorkspaceProgress } from "./workspace-progress"

export type Terminal =
    | { interactive: true; input: ReadStream; output: WriteStream; progress?: WorkspaceProgress }
    | {
          interactive: false
          input: NodeJS.ReadableStream
          output: NodeJS.WritableStream
          progress?: never
      }

export function createTerminal(
    input: NodeJS.ReadableStream,
    output: NodeJS.WritableStream,
    workspaceOutput?: NodeJS.WritableStream,
): Terminal {
    if (!(input instanceof ReadStream && output instanceof WriteStream)) {
        return { interactive: false, input, output }
    }
    if (workspaceOutput instanceof WriteStream) {
        const progress = createWorkspaceProgress(workspaceOutput)
        return { interactive: true, input, output, progress }
    }
    return { interactive: true, input, output }
}
