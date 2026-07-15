import { clearLine, cursorTo } from "node:readline"
import type { WriteStream } from "node:tty"

const frames = ["⠋", "⠙", "⠹", "⠸", "⠼", "⠴", "⠦", "⠧", "⠇", "⠏"]

export function startLoading(output: WriteStream) {
    let frame = 0
    let stopped = false

    function draw() {
        const text = `${frames[frame]} Waiting for reply…  Ctrl+C to cancel`
        const width = Math.max(1, (output.columns || 80) - 1)
        cursorTo(output, 0)
        output.write(text.slice(0, width))
        frame = (frame + 1) % frames.length
    }

    draw()
    const timer = setInterval(draw, 100)

    return function stopLoading() {
        if (stopped) return
        stopped = true
        clearInterval(timer)
        cursorTo(output, 0)
        clearLine(output, 0)
    }
}
