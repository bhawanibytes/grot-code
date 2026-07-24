import type { Selection } from "@/configs/model"
import type { Agent, StreamModel } from "@/modules/agent/types"

export type ConnectModel = (choice: Selection) => StreamModel | Promise<StreamModel>

export type RememberModel = (choice: Selection) => void

type Conversation = {
    readonly selection: Selection
    readonly agent: Agent
}

export type Session = {
    readonly connectModel: ConnectModel
    readonly rememberModel: RememberModel
    readonly conversation?: Conversation
}

type ActiveSelection = {
    readonly session: Session
    readonly selection: Selection
    readonly saved: boolean
}

export type SelectionResult =
    | (ActiveSelection & { status: "selected"; historyCleared: boolean })
    | (ActiveSelection & { status: "unchanged" })
    | { status: "failed"; session: Session; reason: string }
