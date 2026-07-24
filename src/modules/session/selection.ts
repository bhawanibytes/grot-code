import { parseSelection, type Selection } from "@/configs/model"
import { setupMessage } from "@/errors/config"
import { startConversation } from "./session"
import type { SelectionResult, Session } from "./types"

function rememberSelection(session: Session, choice: Selection) {
    try {
        session.rememberModel(choice)
        return true
    } catch {
        // The current session remains usable even if preferences cannot be written.
        return false
    }
}

export async function switchModel(
    session: Session,
    provider: string,
    model: string,
): Promise<SelectionResult> {
    const current = session.conversation?.selection
    if (current?.provider === provider && current.model === model) {
        return {
            status: "unchanged",
            session,
            selection: current,
            saved: rememberSelection(session, current),
        }
    }

    try {
        const selection = parseSelection(provider, model)
        const nextSession = await startConversation(session, selection)
        return {
            status: "selected",
            session: nextSession,
            selection,
            historyCleared: current !== undefined,
            saved: rememberSelection(nextSession, selection),
        }
    } catch (error) {
        return { status: "failed", session, reason: setupMessage(error) }
    }
}
