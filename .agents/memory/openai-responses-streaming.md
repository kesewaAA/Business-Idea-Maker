---
name: OpenAI Responses API streaming TypeScript quirks
description: Type casting and previous_response_id handling for the OpenAI Responses API in Node/TypeScript
---

**previous_response_id:** The `ResponseCreateParamsStreaming` type does not include `previous_response_id` in its strict TypeScript definition, but the OpenAI API accepts it at runtime for conversation chaining. Build params as `Record<string, unknown>`, add the field, then double-cast: `params as unknown as ResponseCreateParamsStreaming`.

**Streaming event casting:** `ResponseStreamEvent` union type cannot be directly cast to `Record<string, unknown>`. Must double-cast through `unknown`: `event as unknown as Record<string, unknown>` to safely access `.type`, `.delta`, and `.response` fields.

**input field for file attachments:** When attaching files, wrap content in a message object with role:
```typescript
input = [{ role: "user", content: [{ type: "input_text", text: message }, { type: "input_file", file_id: fileId }] }]
```
Do NOT use `ResponseInputMessageContentList` directly — it must be wrapped in a `ResponseInputItem` with a role.

**Why:** OpenAI SDK v2 (openai@6.x) has strict TypeScript types that don't expose all runtime-accepted fields. The double-cast pattern is the standard workaround.
