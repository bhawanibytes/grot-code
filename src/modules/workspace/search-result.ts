import { maxResultBytes } from "@/configs/workspace"
import { fitItems, jsonBytes } from "./result-size"
import type { SearchMatch } from "./search-matches"

type Limit = "scan-limit" | "input-limit" | "match-limit" | "byte-limit"

export type SearchResult = {
    readonly matches: readonly SearchMatch[]
} & ({ readonly truncated: false } | { readonly truncated: true; readonly reason: Limit })

export function searchResult(matches: readonly SearchMatch[], reason?: Limit): SearchResult {
    const result: SearchResult = reason
        ? { matches, truncated: true, reason }
        : { matches, truncated: false }
    if (jsonBytes(result) <= maxResultBytes) return result

    const partial = { matches: [], truncated: true, reason: "byte-limit" } as const
    return { ...partial, matches: fitItems(matches, partial) }
}
