import { type InspectColor, styleText } from "node:util"

export type Style = (format: InspectColor | InspectColor[], text: string) => string

export const color: Style = (format, text) => styleText(format, text, { validateStream: false })
export const plain: Style = (_format, text) => text
