---
name: OpenAPI binary fields break api-zod
description: Using format:binary in the OpenAPI spec generates browser-only types that fail in the Node.js api-zod package
---

Do NOT use `format: binary` in `lib/api-spec/openapi.yaml` for file upload fields.

**Why:** Orval generates `zod.instanceof(File)` and `Blob` type references for `format: binary` fields. These are browser globals and do not exist in Node.js. The `lib/api-zod` package runs in Node (for server-side validation), so the generated code fails TypeScript compilation with "Cannot find name 'File'" and "Cannot find name 'Blob'".

**How to apply:** For multipart file upload endpoints, skip the requestBody schema entirely (or use a placeholder that doesn't include binary fields). Handle the upload in the Express route with `multer` middleware and do not rely on codegen Zod schemas for the file field. The route itself is not codegen-managed.
