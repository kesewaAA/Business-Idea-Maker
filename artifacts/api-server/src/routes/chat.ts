import { Router, type IRouter } from "express";
import { createReadStream } from "fs";
import { unlink, mkdir } from "fs/promises";
import path from "path";
import multer from "multer";
import OpenAI from "openai";
import { logger } from "../lib/logger";

const router: IRouter = Router();

const openai = new OpenAI({ apiKey: process.env.OPENAI_API_KEY });

const workspaceRoot = process.cwd().endsWith(path.join("artifacts", "api-server"))
  ? path.resolve(process.cwd(), "../..")
  : process.cwd();

const configPath = path.resolve(workspaceRoot, "artifacts/api-server/data/config.json");
const uploadsDir = path.resolve(workspaceRoot, "artifacts/api-server/uploads");

const { createRequire } = await import("module");
const require = createRequire(import.meta.url);
const config = require(configPath) as {
  assistant_name: string;
  assistant_instructions: string;
  model: string;
  vector_store_id: string;
};

const ASSISTANT_INSTRUCTIONS = `You are a creative yet practical AI assistant that helps users brainstorm and refine business ideas.
Role: Act as an innovative consultant who combines imagination with real-world feasibility.
Tone: Supportive, encouraging, and clear.
Task: Ask clarifying questions about the user's interests, goals, and constraints; generate several business ideas tailored to their context; briefly highlight pros, cons, and potential next steps.
Output: Provide ideas in a bulleted list with short descriptions, followed by 1–2 guiding questions for reflection.
Safety: Decline unethical or unsafe ideas (e.g., scams, harmful products) and redirect toward constructive, responsible options.
When answering questions, use only the information accessible from the uploaded corpus. When citing, explicitly mention the document filename in square brackets, for example: [document.pdf].`;

const SUGGESTED_PROMPTS = [
  "What business ideas suit someone with a tech background and limited capital?",
  "How can I validate a startup idea before investing time and money?",
  "What are the most promising emerging markets to start a business in 2025?",
  "What mistakes do first-time entrepreneurs most commonly make?",
];

const upload = multer({ dest: uploadsDir });

router.get("/config", async (_req, res): Promise<void> => {
  res.json({
    assistantName: "Steve",
    welcomeMessage: "One day or Day one?",
    suggestedPrompts: SUGGESTED_PROMPTS,
    model: config.model || "gpt-4o-mini",
  });
});

router.post("/chat/stream", async (req, res): Promise<void> => {
  const { message, previousResponseId, fileIds } = req.body as {
    message: string;
    previousResponseId?: string;
    fileIds?: string[];
  };

  if (typeof message !== "string") {
    res.status(400).json({ error: "message must be a string" });
    return;
  }

  const hasFileIds = fileIds && fileIds.length > 0;
  if (!message.trim() && !hasFileIds) {
    res.status(400).json({ error: "message or at least one file is required" });
    return;
  }

  res.setHeader("Content-Type", "text/event-stream");
  res.setHeader("Cache-Control", "no-cache");
  res.setHeader("Connection", "keep-alive");
  res.setHeader("X-Accel-Buffering", "no");
  res.flushHeaders();

  const sendEvent = (data: object) => {
    res.write(`data: ${JSON.stringify(data)}\n\n`);
    if (typeof (res as unknown as { flush?: () => void }).flush === "function") {
      (res as unknown as { flush: () => void }).flush();
    }
  };

  try {
    const tools: OpenAI.Responses.Tool[] = [
      {
        type: "file_search",
        vector_store_ids: [config.vector_store_id],
      } as OpenAI.Responses.FileSearchTool,
    ];

    type InputItem = OpenAI.Responses.ResponseInputItem;

    let input: string | InputItem[];
    if (fileIds && fileIds.length > 0) {
      input = [
        {
          role: "user",
          content: [
            { type: "input_text", text: message },
            ...fileIds.map((fileId) => ({
              type: "input_file" as const,
              file_id: fileId,
            })),
          ],
        } as InputItem,
      ];
    } else {
      input = message;
    }

    const createParams: Record<string, unknown> = {
      model: config.model || "gpt-4o-mini",
      instructions: ASSISTANT_INSTRUCTIONS,
      input,
      tools,
      stream: true,
    };

    if (previousResponseId) {
      createParams.previous_response_id = previousResponseId;
    }

    const stream = await openai.responses.create(
      createParams as unknown as OpenAI.Responses.ResponseCreateParamsStreaming,
    );

    let finalResponseId: string | undefined;
    let finalOutput: unknown[] | undefined;

    for await (const event of stream) {
      const e = event as unknown as Record<string, unknown>;
      if (e.type === "response.output_text.delta") {
        const delta = e.delta as string | undefined;
        if (delta) {
          sendEvent({ type: "delta", text: delta });
        }
      } else if (e.type === "response.completed") {
        const response = e.response as Record<string, unknown>;
        finalResponseId = response.id as string;
        finalOutput = response.output as unknown[];
      }
    }

    const seenFilenames = new Set<string>();
    const citations: Array<{ filename: string; index: number }> = [];
    if (finalOutput) {
      for (const item of finalOutput) {
        const outputItem = item as Record<string, unknown>;
        if (outputItem.type === "message") {
          const content = outputItem.content as unknown[];
          for (const c of content) {
            const contentItem = c as Record<string, unknown>;
            if (contentItem.type === "output_text" && contentItem.annotations) {
              for (const ann of contentItem.annotations as unknown[]) {
                const annotation = ann as Record<string, unknown>;
                if (annotation.type === "file_citation") {
                  const filename = (annotation.filename as string) || "document";
                  if (!seenFilenames.has(filename)) {
                    seenFilenames.add(filename);
                    citations.push({ filename, index: citations.length + 1 });
                  }
                }
              }
            }
          }
        }
      }
    }

    if (citations.length > 0) {
      sendEvent({ type: "citations", citations });
    }

    sendEvent({ type: "done", responseId: finalResponseId });
  } catch (err) {
    logger.error({ err }, "Error streaming chat response");
    sendEvent({ type: "error", message: "Failed to get response from AI" });
  } finally {
    res.end();
  }
});

router.post("/upload", upload.single("file"), async (req, res): Promise<void> => {
  if (!req.file) {
    res.status(400).json({ error: "No file uploaded" });
    return;
  }

  const filePath = req.file.path;

  try {
    await mkdir(uploadsDir, { recursive: true });

    const fileStream = createReadStream(filePath);
    const uploaded = await openai.files.create({
      file: fileStream,
      purpose: "assistants",
    });

    res.json({
      fileId: uploaded.id,
      filename: req.file.originalname,
    });
  } catch (err) {
    logger.error({ err }, "Error uploading file to OpenAI");
    res.status(500).json({ error: "Failed to upload file" });
  } finally {
    await unlink(filePath).catch(() => {});
  }
});

export default router;
