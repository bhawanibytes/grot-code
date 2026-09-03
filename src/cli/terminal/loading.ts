import { clearLine, cursorTo } from "node:readline"
import type { WorkspaceProgress } from "./workspace-progress"

const frames = "⠋⠙⠹⠸⠼⠴⠦⠧⠇⠏"

function loadingLine(frame: string, label: string, width: number) {
    const status = `${frame} ${label}`
    const short = `${frame} ${label.split(" ")[0]}…`
    const options = [`${status}  Ctrl+C to cancel`, `${status}  Ctrl+C`, `${short}  Ctrl+C`, short]
    return options.find((text) => text.length <= width) ?? frame
}

export function startLoading(
    output: NodeJS.WritableStream & { readonly columns: number },
    progress?: WorkspaceProgress,
) {
    let frame = 0
    let stopped = false

    function draw() {
        const label = progress?.nextFrame() ?? "Waiting for reply…"
        const width = Math.max(1, (output.columns || 80) - 1)
        cursorTo(output, 0)
        clearLine(output, 0)
        output.write(loadingLine(frames.charAt(frame), label, width))
        frame = (frame + 1) % frames.length
    }

    draw()
    const timer = setInterval(draw, 100)

    return function stopLoading() {
        if (stopped) return
        stopped = true
        clearInterval(timer)
        progress?.finish()
        cursorTo(output, 0)
        clearLine(output, 0)
    }
}
