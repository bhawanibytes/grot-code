import { maxResultBytes } from "@/configs/workspace"

export function jsonBytes(value: unknown) {
    return Buffer.byteLength(JSON.stringify(value))
}

// Count the empty array and truncation metadata first, then whole items and commas.
export function fitItems<T>(items: readonly T[], emptyResult: object) {
    let bytes = jsonBytes(emptyResult)
    const included: T[] = []
    for (const item of items) {
        bytes += jsonBytes(item) + (included.length ? 1 : 0)
        if (bytes > maxResultBytes) break
        included.push(item)
    }
    return included
}
