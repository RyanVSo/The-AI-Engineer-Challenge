"use client";
import React, { useState, useEffect, useRef } from "react";
import { streamChat, streamRAGChat, uploadPDF, getDocumentStatus, DocumentStatus } from "../utils/api";

type ChatMode = "regular" | "rag";

export default function ChatPage() {
  // Common state
  const [apiKey, setApiKey] = useState("");
  const [userMessage, setUserMessage] = useState("");
  const [response, setResponse] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [chatMode, setChatMode] = useState<ChatMode>("regular");
  
  // Regular chat state
  const [developerMessage, setDeveloperMessage] = useState("");
  
  // RAG specific state
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [uploadLoading, setUploadLoading] = useState(false);
  const [documentStatus, setDocumentStatus] = useState<DocumentStatus>({ document_loaded: false, chunks_count: 0 });
  
  // File input ref
  const fileInputRef = useRef<HTMLInputElement>(null);

  // Check document status on component mount
  useEffect(() => {
    checkDocumentStatus();
  }, []);

  const checkDocumentStatus = async () => {
    try {
      const status = await getDocumentStatus();
      setDocumentStatus(status);
    } catch (error) {
      console.error("Failed to check document status:", error);
    }
  };

  const handleFileSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    
    if (file.type !== "application/pdf") {
      setError("Please select a valid PDF file");
      return;
    }
    
    // Check file size (Vercel limit: ~5MB for safety margin)
    const maxSize = 5 * 1024 * 1024; // 5MB in bytes
    if (file.size > maxSize) {
      setError(`PDF file is too large (${(file.size / 1024 / 1024).toFixed(1)}MB). Please use a PDF smaller than 5MB due to serverless function limits.`);
      return;
    }
    
    setSelectedFile(file);
    setError(null);
  };

  const handleFileUpload = async () => {
    if (!selectedFile || !apiKey) {
      setError("Please select a PDF file and provide an API key");
      return;
    }

    setUploadLoading(true);
    setError(null);

    try {
      const result = await uploadPDF(selectedFile, apiKey);
      setSelectedFile(null);
      if (fileInputRef.current) {
        fileInputRef.current.value = "";
      }
      await checkDocumentStatus();
      setResponse(`✅ ${result.message} (${result.chunks_processed} chunks processed)`);
    } catch (err) {
      if (err instanceof Error) {
        setError(err.message);
      } else {
        setError("Failed to upload PDF");
      }
    } finally {
      setUploadLoading(false);
    }
  };

  const handleChatSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setResponse("");
    setError(null);
    setLoading(true);

    try {
      if (chatMode === "regular") {
        await streamChat(
          {
            developer_message: developerMessage,
            user_message: userMessage,
            api_key: apiKey,
          },
          (chunk) => setResponse((prev) => prev + chunk)
        );
      } else {
        // RAG mode
        if (!documentStatus.document_loaded) {
          setError("Please upload a PDF document first to use RAG mode");
          setLoading(false);
          return;
        }
        
        await streamRAGChat(
          {
            user_message: userMessage,
            api_key: apiKey,
            max_context_chunks: 3,
          },
          (chunk) => setResponse((prev) => prev + chunk)
        );
      }
    } catch (err) {
      if (err instanceof Error) {
        setError(err.message);
      } else {
        setError("Unknown error");
      }
    } finally {
      setLoading(false);
    }
  };

  return (
    <main style={{ minHeight: "100vh", display: "flex", justifyContent: "center", alignItems: "center", background: "#f5f6fa", padding: "20px" }}>
      <div style={{ background: "#fff", padding: 32, borderRadius: 12, boxShadow: "0 2px 8px rgba(0,0,0,0.08)", minWidth: 400, maxWidth: 600, width: "100%" }}>
        <h2 style={{ marginBottom: 24, color: "#222", textAlign: "center" }}>AI RAG Chat Interface</h2>
        
        {/* API Key Input */}
        <label style={{ display: "block", marginBottom: 8, color: "#333" }}>
          OpenAI API Key
          <input
            type="password"
            value={apiKey}
            onChange={(e) => setApiKey(e.target.value)}
            required
            style={{ width: "100%", padding: 8, marginTop: 4, marginBottom: 16, borderRadius: 6, border: "1px solid #ccc" }}
            placeholder="sk-..."
          />
        </label>

        {/* Chat Mode Toggle */}
        <div style={{ marginBottom: 20 }}>
          <label style={{ color: "#333", marginBottom: 8, display: "block" }}>Chat Mode</label>
          <div style={{ display: "flex", gap: "10px" }}>
            <button
              type="button"
              onClick={() => setChatMode("regular")}
              style={{
                padding: "8px 16px",
                borderRadius: 6,
                border: "1px solid #ddd",
                background: chatMode === "regular" ? "#4f8cff" : "#fff",
                color: chatMode === "regular" ? "#fff" : "#333",
                cursor: "pointer",
                fontWeight: chatMode === "regular" ? "600" : "normal"
              }}
            >
              Regular Chat
            </button>
            <button
              type="button"
              onClick={() => setChatMode("rag")}
              style={{
                padding: "8px 16px",
                borderRadius: 6,
                border: "1px solid #ddd",
                background: chatMode === "rag" ? "#4f8cff" : "#fff",
                color: chatMode === "rag" ? "#fff" : "#333",
                cursor: "pointer",
                fontWeight: chatMode === "rag" ? "600" : "normal"
              }}
            >
              RAG Chat (PDF)
            </button>
          </div>
        </div>

        {/* PDF Upload Section (only shown in RAG mode) */}
        {chatMode === "rag" && (
          <div style={{ marginBottom: 20, padding: 16, background: "#f8f9ff", borderRadius: 8, border: "1px solid #e1e5f5" }}>
            <h3 style={{ margin: "0 0 12px 0", color: "#333", fontSize: "16px" }}>PDF Document Upload</h3>
            
            {documentStatus.document_loaded ? (
              <div style={{ color: "#28a745", marginBottom: 12 }}>
                ✅ Document loaded ({documentStatus.chunks_count} chunks processed)
              </div>
            ) : (
              <div style={{ color: "#dc3545", marginBottom: 12 }}>
                ❌ No document uploaded
              </div>
            )}

            <div style={{ marginBottom: 8, fontSize: "12px", color: "#666" }}>
              📄 Select a PDF file (max 5MB due to serverless function limits)
            </div>
            
            <div style={{ display: "flex", gap: "10px", alignItems: "center", marginBottom: 8 }}>
              <input
                ref={fileInputRef}
                type="file"
                accept=".pdf"
                onChange={handleFileSelect}
                style={{ flex: 1 }}
              />
              <button
                type="button"
                onClick={handleFileUpload}
                disabled={!selectedFile || !apiKey || uploadLoading}
                style={{
                  padding: "8px 16px",
                  borderRadius: 6,
                  background: uploadLoading ? "#ccc" : "#28a745",
                  color: "#fff",
                  border: "none",
                  cursor: (!selectedFile || !apiKey || uploadLoading) ? "not-allowed" : "pointer",
                  fontWeight: 600
                }}
              >
                {uploadLoading ? "Processing..." : "Upload"}
              </button>
            </div>
            
            {selectedFile && (
              <div style={{ fontSize: "12px", color: "#555", marginBottom: 8 }}>
                📁 Selected: {selectedFile.name} ({(selectedFile.size / 1024 / 1024).toFixed(2)}MB)
              </div>
            )}
          </div>
        )}

        {/* Chat Form */}
        <form onSubmit={handleChatSubmit}>
          {/* Developer Message (only for regular chat) */}
          {chatMode === "regular" && (
            <label style={{ display: "block", marginBottom: 8, color: "#333" }}>
              Developer Message (System Prompt)
              <input
                type="text"
                value={developerMessage}
                onChange={(e) => setDeveloperMessage(e.target.value)}
                required
                style={{ width: "100%", padding: 8, marginTop: 4, marginBottom: 16, borderRadius: 6, border: "1px solid #ccc" }}
                placeholder="System prompt or context"
              />
            </label>
          )}

          {/* User Message */}
          <label style={{ display: "block", marginBottom: 8, color: "#333" }}>
            {chatMode === "rag" ? "Ask about your document" : "User Message"}
            <input
              type="text"
              value={userMessage}
              onChange={(e) => setUserMessage(e.target.value)}
              required
              style={{ width: "100%", padding: 8, marginTop: 4, marginBottom: 16, borderRadius: 6, border: "1px solid #ccc" }}
              placeholder={chatMode === "rag" ? "What would you like to know about the document?" : "Your message to the AI"}
            />
          </label>

          <button 
            type="submit" 
            disabled={loading || (chatMode === "rag" && !documentStatus.document_loaded)} 
            style={{ 
              width: "100%", 
              padding: 12, 
              borderRadius: 6, 
              background: (loading || (chatMode === "rag" && !documentStatus.document_loaded)) ? "#ccc" : "#4f8cff", 
              color: "#fff", 
              border: "none", 
              fontWeight: 600, 
              cursor: (loading || (chatMode === "rag" && !documentStatus.document_loaded)) ? "not-allowed" : "pointer" 
            }}
          >
            {loading ? "Sending..." : chatMode === "rag" ? "Ask Document" : "Send"}
          </button>
        </form>

        {/* Error Display */}
        {error && (
          <div style={{ color: "#d32f2f", marginTop: 12, padding: 12, background: "#ffeaea", borderRadius: 6, border: "1px solid #ffcdd2" }}>
            {error}
          </div>
        )}

        {/* Response Display */}
        <div style={{ 
          marginTop: 24, 
          background: "#f0f4fa", 
          borderRadius: 8, 
          padding: 16, 
          minHeight: 100, 
          color: "#222", 
          wordBreak: "break-word",
          whiteSpace: "pre-wrap",
          maxHeight: "300px",
          overflowY: "auto"
        }}>
          {response || (loading ? "Waiting for response..." : 
            chatMode === "rag" ? 
              (documentStatus.document_loaded ? "Upload a PDF and ask questions about it!" : "Please upload a PDF document first.") : 
              "Response will appear here."
          )}
        </div>
      </div>
    </main>
  );
} 