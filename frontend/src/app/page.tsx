"use client";
import React, { useState, useEffect, useRef } from "react";
import { streamRAGChat, uploadPDF, getDocumentStatus, DocumentStatus } from "../utils/api";

export default function LazyScientistPage() {
  // State management
  const [apiKey, setApiKey] = useState("");
  const [userMessage, setUserMessage] = useState("");
  const [response, setResponse] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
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
      if (!documentStatus.document_loaded) {
        setError("Please upload a PDF document first");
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
    <main style={{ 
      minHeight: "100vh", 
      background: "linear-gradient(135deg, #667eea 0%, #764ba2 100%)", 
      padding: "20px",
      fontFamily: "var(--font-geist-sans), system-ui, sans-serif"
    }}>
      <div style={{ 
        maxWidth: "800px", 
        margin: "0 auto", 
        paddingTop: "40px"
      }}>
        {/* Header Section */}
        <div style={{ 
          background: "rgba(255, 255, 255, 0.95)", 
          padding: "40px 32px", 
          borderRadius: "20px", 
          boxShadow: "0 20px 40px rgba(0,0,0,0.1)",
          marginBottom: "24px",
          textAlign: "center",
          backdropFilter: "blur(10px)"
        }}>
          <div style={{ fontSize: "48px", marginBottom: "16px" }}>🧬</div>
          <h1 style={{ 
            fontSize: "32px", 
            fontWeight: "700", 
            color: "#2d3748", 
            marginBottom: "12px",
            background: "linear-gradient(135deg, #667eea 0%, #764ba2 100%)",
            WebkitBackgroundClip: "text",
            WebkitTextFillColor: "transparent",
            backgroundClip: "text"
          }}>
            The Lazy Scientist
          </h1>
          <p style={{ 
            fontSize: "18px", 
            color: "#4a5568", 
            marginBottom: "20px", 
            lineHeight: "1.6"
          }}>
            Work smart, not hard. Get instant insights from the <strong>first page</strong> of any scientific paper.
          </p>
          <div style={{ 
            background: "linear-gradient(90deg, #ffd89b 0%, #19547b 100%)", 
            padding: "12px 24px", 
            borderRadius: "25px", 
            color: "white", 
            fontSize: "14px", 
            fontWeight: "600",
            display: "inline-block"
          }}>
            ⚡ One question. One answer. Maximum efficiency.
          </div>
        </div>

        {/* Main Interface */}
        <div style={{ 
          background: "rgba(255, 255, 255, 0.95)", 
          padding: "32px", 
          borderRadius: "20px", 
          boxShadow: "0 20px 40px rgba(0,0,0,0.1)",
          backdropFilter: "blur(10px)"
        }}>
          
          {/* API Key Input */}
          <div style={{ marginBottom: "24px" }}>
            <label style={{ display: "block", marginBottom: "8px", color: "#2d3748", fontWeight: "600" }}>
              🔑 OpenAI API Key
            </label>
            <input
              type="password"
              value={apiKey}
              onChange={(e) => setApiKey(e.target.value)}
              required
              style={{ 
                width: "100%", 
                padding: "14px 18px", 
                borderRadius: "12px", 
                border: "2px solid #e2e8f0", 
                fontSize: "16px",
                transition: "all 0.2s ease",
                outline: "none"
              }}
              placeholder="sk-proj-..."
              onFocus={(e) => e.target.style.borderColor = "#667eea"}
              onBlur={(e) => e.target.style.borderColor = "#e2e8f0"}
            />
          </div>

          {/* PDF Upload Section */}
          <div style={{ 
            marginBottom: "24px", 
            padding: "24px", 
            background: "linear-gradient(135deg, #f093fb 0%, #f5576c 100%)", 
            borderRadius: "16px", 
            color: "white"
          }}>
            <div style={{ display: "flex", alignItems: "center", marginBottom: "16px" }}>
              <span style={{ fontSize: "24px", marginRight: "12px" }}>📄</span>
              <h3 style={{ margin: 0, fontSize: "20px", fontWeight: "700" }}>
                Upload Your Scientific Paper
              </h3>
            </div>
            
            {documentStatus.document_loaded ? (
              <div style={{ 
                background: "rgba(255, 255, 255, 0.2)", 
                padding: "12px 16px", 
                borderRadius: "10px", 
                marginBottom: "16px",
                display: "flex",
                alignItems: "center"
              }}>
                <span style={{ fontSize: "20px", marginRight: "8px" }}>✅</span>
                <span style={{ fontWeight: "600" }}>
                  Paper ready! ({documentStatus.chunks_count} sections processed)
                </span>
              </div>
            ) : (
              <div style={{ 
                background: "rgba(255, 255, 255, 0.2)", 
                padding: "12px 16px", 
                borderRadius: "10px", 
                marginBottom: "16px",
                display: "flex",
                alignItems: "center"
              }}>
                <span style={{ fontSize: "20px", marginRight: "8px" }}>⏳</span>
                <span style={{ fontWeight: "600" }}>No paper uploaded yet</span>
              </div>
            )}

            <div style={{ 
              background: "rgba(255, 255, 255, 0.15)", 
              padding: "16px", 
              borderRadius: "12px", 
              marginBottom: "16px"
            }}>
              <p style={{ margin: "0 0 12px 0", fontSize: "14px", fontWeight: "600" }}>
                🎯 Pro Tips for Maximum Laziness:
              </p>
              <ul style={{ margin: 0, paddingLeft: "20px", fontSize: "14px", lineHeight: "1.5" }}>
                <li>Extract just the <strong>first page</strong> of your paper (saves time & space)</li>
                <li>Keep it under <strong>5MB</strong> - work smart, not hard!</li>
                <li>Focus on abstracts, introductions, or key figures</li>
                <li>Perfect for quick literature reviews 📚</li>
              </ul>
            </div>
            
            <div style={{ display: "flex", gap: "12px", alignItems: "center" }}>
              <div style={{ flex: 1 }}>
                <input
                  ref={fileInputRef}
                  type="file"
                  accept=".pdf"
                  onChange={handleFileSelect}
                  style={{ 
                    width: "100%",
                    padding: "12px",
                    borderRadius: "8px",
                    border: "2px solid rgba(255, 255, 255, 0.3)",
                    background: "rgba(255, 255, 255, 0.9)",
                    color: "#2d3748",
                    fontWeight: "600"
                  }}
                />
              </div>
              <button
                type="button"
                onClick={handleFileUpload}
                disabled={!selectedFile || !apiKey || uploadLoading}
                style={{
                  padding: "12px 24px",
                  borderRadius: "10px",
                  background: (!selectedFile || !apiKey || uploadLoading) ? "rgba(255, 255, 255, 0.3)" : "rgba(255, 255, 255, 0.9)",
                  color: (!selectedFile || !apiKey || uploadLoading) ? "rgba(255, 255, 255, 0.7)" : "#2d3748",
                  border: "none",
                  cursor: (!selectedFile || !apiKey || uploadLoading) ? "not-allowed" : "pointer",
                  fontWeight: "700",
                  fontSize: "14px",
                  transition: "all 0.2s ease",
                  minWidth: "100px"
                }}
              >
                {uploadLoading ? "📤" : "🚀 Upload"}
              </button>
            </div>
            
            {selectedFile && (
              <div style={{ 
                marginTop: "12px", 
                fontSize: "13px", 
                background: "rgba(255, 255, 255, 0.2)", 
                padding: "8px 12px", 
                borderRadius: "8px" 
              }}>
                📁 {selectedFile.name} ({(selectedFile.size / 1024 / 1024).toFixed(2)}MB)
              </div>
            )}
          </div>

          {/* Question Form */}
          <form onSubmit={handleChatSubmit}>
            <div style={{ marginBottom: "20px" }}>
              <label style={{ display: "block", marginBottom: "8px", color: "#2d3748", fontWeight: "600" }}>
                🤔 What&apos;s your burning question about this paper?
              </label>
              <input
                type="text"
                value={userMessage}
                onChange={(e) => setUserMessage(e.target.value)}
                required
                style={{ 
                  width: "100%", 
                  padding: "16px 20px", 
                  borderRadius: "12px", 
                  border: "2px solid #e2e8f0", 
                  fontSize: "16px",
                  transition: "all 0.2s ease",
                  outline: "none"
                }}
                placeholder="e.g., What&apos;s the main hypothesis? What methodology do they use? What are the key findings?"
                onFocus={(e) => e.target.style.borderColor = "#667eea"}
                onBlur={(e) => e.target.style.borderColor = "#e2e8f0"}
              />
            </div>

            <button 
              type="submit" 
              disabled={loading || !documentStatus.document_loaded} 
              style={{ 
                width: "100%", 
                padding: "18px", 
                borderRadius: "12px", 
                background: (loading || !documentStatus.document_loaded) 
                  ? "#a0aec0" 
                  : "linear-gradient(135deg, #667eea 0%, #764ba2 100%)", 
                color: "#fff", 
                border: "none", 
                fontWeight: "700", 
                fontSize: "18px",
                cursor: (loading || !documentStatus.document_loaded) ? "not-allowed" : "pointer",
                transition: "all 0.2s ease",
                boxShadow: (loading || !documentStatus.document_loaded) ? "none" : "0 4px 15px rgba(102, 126, 234, 0.4)"
              }}
            >
              {loading ? "🧠 AI is thinking..." : "🔍 Get My Answer"}
            </button>
          </form>

          {/* Error Display */}
          {error && (
            <div style={{ 
              color: "#e53e3e", 
              marginTop: "16px", 
              padding: "16px", 
              background: "linear-gradient(135deg, #fed7d7 0%, #feb2b2 100%)", 
              borderRadius: "12px", 
              border: "1px solid #fc8181",
              fontWeight: "600"
            }}>
              ⚠️ {error}
            </div>
          )}

          {/* Response Display */}
          <div style={{ 
            marginTop: "24px", 
            background: "linear-gradient(135deg, #e0f7ff 0%, #f0f9ff 100%)", 
            borderRadius: "16px", 
            padding: "24px", 
            minHeight: "120px", 
            color: "#2d3748", 
            wordBreak: "break-word",
            whiteSpace: "pre-wrap",
            maxHeight: "400px",
            overflowY: "auto",
            border: "2px solid #bee3f8"
          }}>
            <div style={{ 
              display: "flex", 
              alignItems: "center", 
              marginBottom: response ? "16px" : "8px",
              color: "#4299e1",
              fontWeight: "700"
            }}>
              <span style={{ fontSize: "20px", marginRight: "8px" }}>💡</span>
              Your Lazy Science Insight
            </div>
            <div style={{ fontSize: "16px", lineHeight: "1.6" }}>
              {response || (loading ? "🤖 Analyzing your paper... this is where the magic happens!" : 
                (documentStatus.document_loaded ? 
                  "Ready to answer your question! Just type it above and hit the button. 🚀" : 
                  "Upload a PDF first, then ask away! Remember: work smart, not hard. 😎"
                )
              )}
            </div>
          </div>
        </div>

        {/* Footer */}
        <div style={{ 
          textAlign: "center", 
          marginTop: "24px", 
          color: "rgba(255, 255, 255, 0.8)", 
          fontSize: "14px" 
        }}>
          Built for scientists who value their time ⏰ | Powered by AI & laziness 🛋️
        </div>
      </div>
    </main>
  );
} 