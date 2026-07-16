import { type Agent, createAgent, type StreamModel } from "../agent"
import { setupMessage } from "../configs/error"
import { parseSelection, type Selection } from "../configs/model"
import { modelLabel } from "./model-info"

type ConnectModel = (choice: Selection) => StreamModel | Promise<StreamModel>

type RememberModel = (choice: Selection) => void

type Conversation = {
    readonly selection: Selection
    readonly agent: Agent
}

export type Session = {
    readonly connectModel: ConnectModel
    readonly rememberModel: RememberModel
    readonly conversation?: Conversation
}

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

function rememberSelection(session: Session, choice: Selection, message: string) {
    try {
        session.rememberModel(choice)
        return { session, message }
    } catch {
        return { session, message: `${message} Could not save the model for next time.` }
    }
}

export async function switchModel(session: Session, provider: string, model: string) {
    const current = session.conversation?.selection
    if (current?.provider === provider && current.model === model) {
        return rememberSelection(
            session,
            current,
            `Already using ${modelLabel(current)}. History kept.`,
        )
    }

    try {
        const selection = parseSelection(provider, model)
        const nextSession = await startConversation(session, selection)
        const label = modelLabel(selection)
        const message = current ? `Selected ${label}. History cleared.` : `Selected ${label}.`
        return rememberSelection(nextSession, selection, message)
    } catch (error) {
        return { session, message: setupMessage(error) }
    }
}
