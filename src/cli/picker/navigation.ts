import type { Key } from "node:readline"

export function isEnter(key: Key) {
    return key.name === "return" || key.name === "enter"
}

export function isCancel(key: Key) {
    return key.name === "escape" || (key.ctrl && (key.name === "c" || key.name === "d"))
}

export function moveSelection(index: number, key: Key, count: number) {
    if (count === 0) return 0
    if (key.name === "up") return index === 0 ? count - 1 : index - 1
    if (key.name === "down") return index === count - 1 ? 0 : index + 1
    return 0
}
