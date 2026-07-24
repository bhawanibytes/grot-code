import type { Key } from "node:readline"
import { moveSelection } from "./navigation"

export type Menu<T extends string> = {
    readonly options: readonly T[]
    readonly matches: readonly T[]
    readonly query: string
    readonly index: number
}

export function createMenu<T extends string>(options: readonly T[], selected?: T): Menu<T> {
    const index = selected ? Math.max(0, options.indexOf(selected)) : 0
    return { options, matches: options, query: "", index }
}

export function menuChoice<T extends string>(menu: Menu<T>) {
    return menu.matches[menu.index]
}

function filterMenu<T extends string>(menu: Menu<T>, query: string): Menu<T> {
    const search = query.toLowerCase()
    const matches = menu.options.filter((item) => item.toLowerCase().includes(search))
    return { ...menu, query, matches, index: 0 }
}

export function updateMenu<T extends string>(menu: Menu<T>, key: Key, text: string): Menu<T> {
    if (key.name === "up" || key.name === "down") {
        const index = moveSelection(menu.index, key, menu.matches.length)
        return { ...menu, index }
    }

    if (key.name === "backspace") return filterMenu(menu, menu.query.slice(0, -1))
    if (key.ctrl || key.meta || !/^[\w./:@ -]$/.test(text)) return menu
    return filterMenu(menu, menu.query + text)
}
