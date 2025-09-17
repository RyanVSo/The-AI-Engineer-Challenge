// Utility to call the FastAPI backend endpoints
// Handles streaming responses, file uploads, and errors

export interface ChatRequest {
  developer_message: string;
  user_message: string;
  model?: string;
  api_key: string;
}

export interface RAGChatRequest {
  user_message: string;
  model?: string;
  api_key: string;
  max_context_chunks?: number;
}

export interface UploadResponse {
  message: string;
  chunks_processed: number;
  document_ready: boolean;
}

export interface DocumentStatus {
  document_loaded: boolean;
  chunks_count: number;
}

// Use environment variable if available, otherwise detect from browser location, fallback to localhost
const getApiBaseUrl = () => {
  if (typeof window !== 'undefined') {
    // Client-side: use current origin for deployed environments, localhost for development
    return window.location.hostname === 'localhost' ? 'http://localhost:8000' : window.location.origin;
  }
  // Server-side: fallback to localhost
  return 'http://localhost:8000';
};

const API_BASE_URL = getApiBaseUrl();

// Original chat function for regular conversations
export async function streamChat(request: ChatRequest, onData: (chunk: string) => void): Promise<void> {
  const response = await fetch(`${API_BASE_URL}/api/chat`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(request),
  });

  if (!response.ok) {
    const errorData = await response.text();
    throw new Error(`Chat request failed: ${errorData}`);
  }

  if (!response.body) {
    throw new Error('No response body');
  }

  const reader = response.body.getReader();
  const decoder = new TextDecoder();
  let done = false;

  while (!done) {
    const { value, done: doneReading } = await reader.read();
    done = doneReading;
    if (value) {
      onData(decoder.decode(value));
    }
  }
}

// RAG chat function for document-based conversations
export async function streamRAGChat(request: RAGChatRequest, onData: (chunk: string) => void): Promise<void> {
  const response = await fetch(`${API_BASE_URL}/api/rag-chat`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(request),
  });

  if (!response.ok) {
    const errorData = await response.text();
    throw new Error(`RAG chat request failed: ${errorData}`);
  }

  if (!response.body) {
    throw new Error('No response body');
  }

  const reader = response.body.getReader();
  const decoder = new TextDecoder();
  let done = false;

  while (!done) {
    const { value, done: doneReading } = await reader.read();
    done = doneReading;
    if (value) {
      onData(decoder.decode(value));
    }
  }
}

// Upload PDF function
export async function uploadPDF(file: File, apiKey: string): Promise<UploadResponse> {
  const formData = new FormData();
  formData.append('file', file);
  formData.append('api_key', apiKey);

  const response = await fetch(`${API_BASE_URL}/api/upload-pdf`, {
    method: 'POST',
    body: formData,
  });

  if (!response.ok) {
    const errorData = await response.text();
    throw new Error(`PDF upload failed: ${errorData}`);
  }

  return response.json();
}

// Check document status
export async function getDocumentStatus(): Promise<DocumentStatus> {
  const response = await fetch(`${API_BASE_URL}/api/document-status`);
  
  if (!response.ok) {
    throw new Error('Failed to get document status');
  }

  return response.json();
} 