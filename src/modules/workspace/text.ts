import { type BigIntStats, constants } from "node:fs"
import { type FileHandle, lstat, open, realpath } from "node:fs/promises"
import { maxFileBytes } from "@/configs/workspace"
import type { Workspace } from "./root"

export function sourceLines(text: string) {
    const lines = text.split(/\r\n?|\n/)
    // A final newline terminates the preceding line, including a blank one.
    if (lines.at(-1) === "") lines.pop()
    return lines
}

export function isSmallRegularFile(stats: BigIntStats) {
    return stats.isFile() && stats.size <= maxFileBytes
}

function sameFile(before: BigIntStats, after: BigIntStats) {
    return (
        after.isFile() &&
        before.dev === after.dev &&
        before.ino === after.ino &&
        before.size === after.size &&
        before.ctimeNs === after.ctimeNs
    )
}

async function readBytes(file: FileHandle, size: number, signal?: AbortSignal) {
    // A growing file must never increase the amount we read.
    const bytes = Buffer.alloc(size)
    let offset = 0
    while (offset < size) {
        signal?.throwIfAborted()
        const result = await file.read(bytes, offset, size - offset, offset)
        if (result.bytesRead === 0) return
        offset += result.bytesRead
    }
    return bytes
}

function decodeText(bytes: Buffer) {
    // Allow common text whitespace, but skip NULs and other binary control bytes.
    if (bytes.some((byte) => byte < 32 && byte !== 9 && byte !== 10 && byte !== 13)) return
    return new TextDecoder("utf-8", { fatal: true }).decode(bytes)
}

export async function readBoundedText(
    file: FileHandle,
    expected: BigIntStats,
    signal?: AbortSignal,
) {
    signal?.throwIfAborted()
    if (!isSmallRegularFile(expected)) return
    if (!sameFile(expected, await file.stat({ bigint: true }))) return
    const bytes = await readBytes(file, Number(expected.size), signal)
    if (!bytes) return
    if (!sameFile(expected, await file.stat({ bigint: true }))) return
    signal?.throwIfAborted()
    return decodeText(bytes)
}

// Internal reader for both allowed source files and local ignore rules.
export async function readCheckedText(
    target: string,
    expected: BigIntStats,
    { reserveRead, signal }: Pick<Workspace, "reserveRead" | "signal"> = {},
) {
    signal?.throwIfAborted()
    if (!isSmallRegularFile(expected) || (await realpath(target)) !== target) return
    if (!sameFile(expected, await lstat(target, { bigint: true }))) return
    // Charge the original byte count even if decoding or a later identity check fails.
    signal?.throwIfAborted()
    if (reserveRead && !reserveRead(Number(expected.size))) return

    // Do not follow a swapped symlink or block on a FIFO at open time.
    const file = await open(
        target,
        constants.O_RDONLY | constants.O_NOFOLLOW | constants.O_NONBLOCK,
    )
    try {
        if ((await realpath(target)) !== target) return
        return await readBoundedText(file, expected, signal)
    } finally {
        await file.close()
    }
}
