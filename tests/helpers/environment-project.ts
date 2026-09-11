import { writeProjectFiles } from "./workspace"

export async function writeEnvironmentProject(root: string) {
    const path = "src/configs/env.ts"
    const schema = "const keySchema = z.string().trim().min(1)"
    const validation = "    const key = keySchema.safeParse(source.EXAMPLE_KEY)"
    await writeProjectFiles(root, {
        "README.md": "Environment variables are validated in src/settings.ts",
        "src/settings.ts": "// Moved to the configuration module",
        "src/index.ts": 'import { boot } from "./app"\nboot(process.env)',
        "src/app.ts": [
            'import { loadKey } from "./configs/env"',
            "export function boot(env: NodeJS.ProcessEnv) {",
            "    return loadKey(env)",
            "}",
        ].join("\n"),
        "src/configs/options.ts": "export const verbose = false",
        [path]: [
            'import { z } from "zod"',
            "",
            schema,
            "",
            "export function loadKey(source: NodeJS.ProcessEnv) {",
            validation,
            '    if (!key.success) throw new Error("Missing example key")',
            "    return key.data",
            "}",
        ].join("\n"),
        ".env.local": "private-marker",
        ".gitignore": "ignored/",
        "ignored/env.ts": "private-marker",
    })

    const question =
        "Where does this project validate environment variables? Show the relevant lines."
    const reply =
        "The schema is at src/configs/env.ts:3 and validation runs at src/configs/env.ts:6."
    return { path, schema, validation, question, reply }
}
