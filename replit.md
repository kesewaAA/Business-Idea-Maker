# Business Idea Generator

A polished AI chat app powered by an assistant named "Steve" — formal, minimalistic, and classy. Uses OpenAI Responses API with vector store-backed file search for grounded business advice.

## Run & Operate

- `pnpm --filter @workspace/api-server run dev` — run the API server (port 5000)
- `pnpm --filter @workspace/business-idea-generator run dev` — run the frontend
- `pnpm run typecheck` — full typecheck across all packages
- `pnpm run build` — typecheck + build all packages
- `pnpm --filter @workspace/api-spec run codegen` — regenerate API hooks and Zod schemas from the OpenAPI spec
- Required env: `OPENAI_API_KEY` — OpenAI API key (read from environment secrets)

## Stack

- pnpm workspaces, Node.js 24, TypeScript 5.9
- API: Express 5 + OpenAI SDK v2 (Responses API)
- Frontend: React + Vite + Tailwind CSS + shadcn/ui, Inter font
- Validation: Zod (`zod/v4`), `drizzle-zod`
- API codegen: Orval (from OpenAPI spec)
- Build: esbuild (CJS bundle)

## Where things live

- `lib/api-spec/openapi.yaml` — OpenAPI spec (source of truth for API contracts)
- `lib/api-client-react/src/generated/` — generated React Query hooks
- `lib/api-zod/src/generated/` — generated Zod schemas
- `artifacts/api-server/src/routes/chat.ts` — chat, upload, and config routes
- `artifacts/api-server/data/config.json` — assistant config (vector_store_id, model, name)
- `artifacts/api-server/uploads/` — temp directory for file uploads (cleaned after upload to OpenAI)
- `artifacts/business-idea-generator/src/pages/home.tsx` — main chat page
- `artifacts/business-idea-generator/src/hooks/use-chat.ts` — SSE streaming hook
- `artifacts/business-idea-generator/src/hooks/use-upload.ts` — file upload hook

## Architecture decisions

- Uses OpenAI **Responses API** (`client.responses.create()`), NOT the deprecated Assistants/threads API
- `previous_response_id` chaining for multi-turn conversation context
- Streaming via SSE (`text/event-stream`) — frontend reads with raw fetch + ReadableStream
- Vector store `vs_6a3bf2279928819184aca9a73007c818` is pre-loaded with corpus; never rebuilt
- File uploads go to OpenAI with `purpose: "assistants"` and are referenced by `file_id` in each message
- Citations parsed from `response.output[*].content[*].annotations` where `type === "file_citation"`

## Product

- Hero section with assistant name "Steve" and tagline
- Welcome message: "One day or Day one?"
- 4 clickable suggested prompts that auto-submit
- Streaming chat responses with markdown rendering
- Expandable citation references styled as "Show sources"
- File attachment support (PDF, txt, docx, md)

## User preferences

_Populate as you build — explicit user instructions worth remembering across sessions._

## Gotchas

- `react-markdown` must be installed in `@workspace/business-idea-generator` — it's not in the catalog
- `format: binary` in OpenAPI spec generates browser-only types (`File`, `Blob`) that break `@workspace/api-zod` (Node env). Do not add binary file upload fields to the OpenAPI spec.
- The `multer` upload route (`/api/upload`) is NOT codegen-managed — it uses raw multer middleware
- `createParams as unknown as ResponseCreateParamsStreaming` double-cast is required because `previous_response_id` isn't in the strict type but is accepted at runtime

## Pointers

- See the `pnpm-workspace` skill for workspace structure, TypeScript setup, and package details
