import { useState, useRef, useEffect } from "react";
import { useGetConfig } from "@workspace/api-client-react";
import { useChat } from "@/hooks/use-chat";
import { useUpload, UploadedFile } from "@/hooks/use-upload";
import ReactMarkdown from "react-markdown";
import { Paperclip, ArrowUp, FileText, ChevronRight, ChevronDown, X, Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";

export default function Home() {
  const { data: config, isLoading: isConfigLoading } = useGetConfig();
  const { messages, sendMessage, isStreaming, error } = useChat();
  const { uploadFile, isUploading } = useUpload();
  
  const [inputValue, setInputValue] = useState("");
  const [attachedFiles, setAttachedFiles] = useState<UploadedFile[]>([]);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const messagesEndRef = useRef<HTMLDivElement>(null);

  const scrollToBottom = () => {
    messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
  };

  useEffect(() => {
    scrollToBottom();
  }, [messages, isStreaming]);

  const handleSubmit = async () => {
    if (!inputValue.trim() && attachedFiles.length === 0) return;
    
    const content = inputValue;
    const fileIds = attachedFiles.map(f => f.fileId);
    
    setInputValue("");
    setAttachedFiles([]);
    
    await sendMessage(content, fileIds);
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      handleSubmit();
    }
  };

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = e.target.files;
    if (!files || files.length === 0) return;
    
    for (let i = 0; i < files.length; i++) {
      const file = files[i];
      const uploaded = await uploadFile(file);
      if (uploaded) {
        setAttachedFiles(prev => [...prev, uploaded]);
      }
    }
    
    if (fileInputRef.current) {
      fileInputRef.current.value = "";
    }
  };

  const removeFile = (fileId: string) => {
    setAttachedFiles(prev => prev.filter(f => f.fileId !== fileId));
  };

  const handleSuggestedPrompt = (prompt: string) => {
    sendMessage(prompt, []);
  };

  if (isConfigLoading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-background">
        <Loader2 className="h-8 w-8 animate-spin text-primary" />
      </div>
    );
  }

  const name = config?.assistantName || "Steve";
  const welcomeMessage = config?.welcomeMessage || "One day or Day one?";
  const prompts = config?.suggestedPrompts || [];

  return (
    <div className="flex flex-col min-h-screen bg-background text-foreground font-sans">
      {/* Hero Section */}
      <header className="pt-16 pb-8 px-6 md:px-12 flex flex-col items-center text-center shrink-0 border-b border-border/40 bg-background/95 backdrop-blur supports-[backdrop-filter]:bg-background/60 sticky top-0 z-10">
        <h1 className="text-3xl font-serif tracking-tight text-primary font-bold mb-2">{name}</h1>
        <p className="text-sm text-muted-foreground tracking-wide uppercase">Strategic Counsel & Advisory</p>
      </header>

      {/* Main Chat Area */}
      <main className="flex-1 w-full max-w-4xl mx-auto p-6 md:p-8 flex flex-col gap-8 pb-32">
        {messages.length === 0 ? (
          <div className="flex-1 flex flex-col justify-center max-w-2xl mx-auto w-full mt-12">
            <h2 className="text-4xl md:text-5xl font-serif text-center text-foreground mb-12 font-medium tracking-tight">
              {welcomeMessage}
            </h2>
            
            {prompts.length > 0 && (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {prompts.map((prompt, i) => (
                  <button
                    key={i}
                    onClick={() => handleSuggestedPrompt(prompt)}
                    className="text-left p-5 rounded-lg border border-border bg-card hover:bg-accent/50 hover:border-primary/30 transition-all duration-200 group flex flex-col gap-2"
                    data-testid={`prompt-card-${i}`}
                  >
                    <span className="text-sm font-medium text-foreground line-clamp-2">{prompt}</span>
                    <span className="text-xs text-muted-foreground flex items-center gap-1 group-hover:text-primary transition-colors">
                      Ask {name} <ChevronRight className="w-3 h-3" />
                    </span>
                  </button>
                ))}
              </div>
            )}
          </div>
        ) : (
          <div className="flex flex-col gap-8">
            {messages.map((msg) => (
              <div 
                key={msg.id} 
                className={`flex w-full ${msg.role === "user" ? "justify-end" : "justify-start"}`}
              >
                <div 
                  className={`max-w-[85%] rounded-2xl px-6 py-5 ${
                    msg.role === "user" 
                      ? "bg-primary text-primary-foreground rounded-tr-sm" 
                      : "bg-card border border-border shadow-sm rounded-tl-sm"
                  }`}
                >
                  {msg.role === "user" ? (
                    <div className="flex flex-col gap-3">
                      <div className="text-base whitespace-pre-wrap leading-relaxed">{msg.content}</div>
                      {msg.fileIds && msg.fileIds.length > 0 && (
                        <div className="flex flex-wrap gap-2 pt-2 border-t border-primary-foreground/20">
                          {msg.fileIds.map(fid => (
                            <div key={fid} className="flex items-center gap-1.5 text-xs bg-primary-foreground/10 px-2 py-1 rounded-md">
                              <FileText className="w-3.5 h-3.5" />
                              <span>Document attached</span>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  ) : (
                    <div className="flex flex-col gap-4">
                      <div className="prose prose-sm md:prose-base dark:prose-invert prose-p:leading-relaxed prose-headings:font-serif prose-a:text-primary max-w-none text-foreground">
                        {msg.content ? (
                          <ReactMarkdown>{msg.content}</ReactMarkdown>
                        ) : (
                          <span className="flex items-center gap-2 text-muted-foreground italic h-6">
                            Thinking <Loader2 className="w-3 h-3 animate-spin" />
                          </span>
                        )}
                      </div>
                      
                      {msg.citations && msg.citations.length > 0 && (
                        <CitationBlock citations={msg.citations} />
                      )}
                    </div>
                  )}
                </div>
              </div>
            ))}
            
            {error && (
              <div className="flex justify-center">
                <div className="bg-destructive/10 text-destructive px-4 py-2 rounded-md text-sm border border-destructive/20">
                  {error}
                </div>
              </div>
            )}
            <div ref={messagesEndRef} />
          </div>
        )}
      </main>

      {/* Input Area */}
      <div className="fixed bottom-0 left-0 right-0 bg-gradient-to-t from-background via-background to-transparent pt-12 pb-6 px-4 md:px-8">
        <div className="max-w-3xl mx-auto w-full">
          {attachedFiles.length > 0 && (
            <div className="flex flex-wrap gap-2 mb-3">
              {attachedFiles.map(file => (
                <div key={file.fileId} className="flex items-center gap-2 bg-secondary text-secondary-foreground text-xs px-3 py-1.5 rounded-full border border-border shadow-sm">
                  <FileText className="w-3.5 h-3.5" />
                  <span className="truncate max-w-[150px] font-medium">{file.filename}</span>
                  <button 
                    onClick={() => removeFile(file.fileId)}
                    className="hover:bg-muted p-0.5 rounded-full text-muted-foreground hover:text-foreground transition-colors"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                </div>
              ))}
            </div>
          )}
          
          <div className="relative flex items-end gap-2 bg-card border border-border shadow-md rounded-2xl p-2 transition-all focus-within:ring-1 focus-within:ring-primary/20 focus-within:border-primary/50">
            <input
              type="file"
              ref={fileInputRef}
              onChange={handleFileChange}
              className="hidden"
              multiple
              accept=".pdf,.txt,.docx,.md"
            />
            
            <button
              onClick={() => fileInputRef.current?.click()}
              disabled={isStreaming || isUploading}
              className="p-3 text-muted-foreground hover:text-foreground hover:bg-secondary rounded-xl transition-colors disabled:opacity-50 shrink-0"
              title="Attach files"
              data-testid="button-attach"
            >
              {isUploading ? <Loader2 className="w-5 h-5 animate-spin" /> : <Paperclip className="w-5 h-5" />}
            </button>
            
            <Textarea
              value={inputValue}
              onChange={(e) => setInputValue(e.target.value)}
              onKeyDown={handleKeyDown}
              placeholder={`Consult with ${name}...`}
              className="min-h-[56px] max-h-64 resize-none border-0 shadow-none focus-visible:ring-0 px-2 py-4 text-base bg-transparent"
              disabled={isStreaming}
              data-testid="input-message"
            />
            
            <Button
              onClick={handleSubmit}
              disabled={(!inputValue.trim() && attachedFiles.length === 0) || isStreaming || isUploading}
              className="h-12 px-6 rounded-xl font-medium tracking-wide shrink-0 transition-all active:scale-95"
              data-testid="button-submit"
            >
              Ask {name}
            </Button>
          </div>
          
          <div className="text-center mt-3">
            <span className="text-xs text-muted-foreground">
              {name} provides general strategic advice, not legal or financial counsel.
            </span>
          </div>
        </div>
      </div>
    </div>
  );
}

function CitationBlock({ citations }: { citations: { filename: string; index: number }[] }) {
  const [isOpen, setIsOpen] = useState(false);
  
  return (
    <div className="mt-4 pt-4 border-t border-border/60">
      <button 
        onClick={() => setIsOpen(!isOpen)}
        className="flex items-center gap-1.5 text-xs font-medium text-muted-foreground hover:text-foreground transition-colors"
      >
        {isOpen ? <ChevronDown className="w-3.5 h-3.5" /> : <ChevronRight className="w-3.5 h-3.5" />}
        Show Sources ({citations.length})
      </button>
      
      {isOpen && (
        <div className="mt-3 flex flex-col gap-2">
          {citations.map((cit, idx) => (
            <div key={idx} className="flex items-start gap-2 text-sm bg-secondary/50 p-2.5 rounded-md border border-border/50">
              <span className="text-xs font-mono text-muted-foreground bg-background px-1.5 py-0.5 rounded border border-border shrink-0 mt-0.5">
                [{cit.index}]
              </span>
              <span className="text-muted-foreground break-all">{cit.filename}</span>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
