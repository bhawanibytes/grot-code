import type { Selection } from "@/configs/model"
import { createAgent } from "@/modules/agent/agent"
import type { Agent } from "@/modules/agent/types"
import type { ConnectModel, RememberModel, Session } from "./types"

export function createSession(
    connectModel: ConnectModel,
    rememberModel: RememberModel = () => undefined,
): Session {
    return { connectModel, rememberModel }
}

export async function startConversation(session: Session, selection: Selection): Promise<Session> {
    const model = await session.connectModel(selection)
    const agent = createAgent(model)
    return { ...session, conversation: { selection, agent } }
}

export function withAgent(session: Session, agent: Agent): Session {
    const current = session.conversation
    if (!current || current.agent === agent) return session
    return { ...session, conversation: { ...current, agent } }
}

export function clearHistory(session: Session): Session {
    const current = session.conversation
    if (!current) return session

    return withAgent(session, createAgent(current.agent.model))
}
