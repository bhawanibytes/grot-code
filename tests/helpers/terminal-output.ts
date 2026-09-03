import { Writable } from "node:stream"
import { stripVTControlCharacters } from "node:util"

export function terminalOutput(columns: number) {
    let output = ""
    const stream = new Writable({
        write(chunk: Buffer, _encoding, done) {
            output += chunk.toString()
            done()
        },
    })

    return {
        stream: Object.assign(stream, { columns }),
        read: () => stripVTControlCharacters(output),
    }
}
