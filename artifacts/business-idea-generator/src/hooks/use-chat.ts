import { useState, useRef, useCallback } from "react";

export interface Citation {
  filename: string;
  index: number;
}

export interface ChatMessage {
  id: string;
  role: "user" | "assistant";
  content: string;
  citations?: Citation[];
  fileIds?: string[];
}

export function useChat() {
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [isStreaming, setIsStreaming] = useState(false);
  const [error, setError] = useState<string | null>(null);
  
  const previousResponseId = useRef<string | undefined>(undefined);

  const sendMessage = useCallback(async (content: string, fileIds?: string[]) => {
    if (!content.trim() && (!fileIds || fileIds.length === 0)) return;
    
    setError(null);
    
    const userMsgId = crypto.randomUUID();
    const userMsg: ChatMessage = {
      id: userMsgId,
      role: "user",
      content,
      fileIds,
    };
    
    setMessages(prev => [...prev, userMsg]);
    
    const assistantMsgId = crypto.randomUUID();
    const assistantMsg: ChatMessage = {
      id: assistantMsgId,
      role: "assistant",
      content: "",
    };
    
    setMessages(prev => [...prev, assistantMsg]);
    setIsStreaming(true);

    try {
      const response = await fetch("/api/chat/stream", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          message: content,
          previousResponseId: previousResponseId.current,
          fileIds: fileIds && fileIds.length > 0 ? fileIds : undefined
        }),
      });

      if (!response.ok) {
        throw new Error("Failed to send message");
      }

      if (!response.body) {
        throw new Error("No response body");
      }

      const reader = response.body.getReader();
      const decoder = new TextDecoder();
      let buffer = "";

      while (true) {
        const { done, value } = await reader.read();
        if (done) break;

        buffer += decoder.decode(value, { stream: true });
        const lines = buffer.split('\n');
        buffer = lines.pop() || "";

        for (const line of lines) {
          if (line.startsWith("data: ")) {
            try {
              const data = JSON.parse(line.slice(6));
              
              if (data.type === "delta") {
                setMessages(prev => prev.map(msg => 
                  msg.id === assistantMsgId 
                    ? { ...msg, content: msg.content + data.text } 
                    : msg
                ));
              } else if (data.type === "citations") {
                setMessages(prev => prev.map(msg => 
                  msg.id === assistantMsgId 
                    ? { ...msg, citations: data.citations } 
                    : msg
                ));
              } else if (data.type === "done") {
                previousResponseId.current = data.responseId;
              } else if (data.type === "error") {
                setError(data.message || "An error occurred");
                setMessages(prev => {
                  const newMsgs = [...prev];
                  const last = newMsgs[newMsgs.length - 1];
                  if (last.id === assistantMsgId && !last.content) {
                     newMsgs.pop();
                  }
                  return newMsgs;
                });
              }
            } catch (e) {
              console.error("Error parsing SSE data", e);
            }
          }
        }
      }
    } catch (err) {
      console.error(err);
      setError(err instanceof Error ? err.message : "Network error");
      // Remove the empty assistant placeholder if it has no content yet
      setMessages(prev => {
        const last = prev[prev.length - 1];
        if (last?.id === assistantMsgId && !last.content) {
          return prev.slice(0, -1);
        }
        return prev;
      });
    } finally {
      setIsStreaming(false);
    }
  }, []);

  return {
    messages,
    sendMessage,
    isStreaming,
    error
  };
}
