# Import required FastAPI components for building the API
from fastapi import FastAPI, HTTPException, UploadFile, File, Form
from fastapi.responses import StreamingResponse
from fastapi.middleware.cors import CORSMiddleware
# Import Pydantic for data validation and settings management
from pydantic import BaseModel
# Import OpenAI client for interacting with OpenAI's API
from openai import OpenAI
import os
import asyncio
import tempfile
from typing import Optional, List
# Import aimakerspace components for RAG functionality
import sys
sys.path.append(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
from aimakerspace.text_utils import PDFLoader, CharacterTextSplitter
from aimakerspace.vectordatabase import VectorDatabase
from aimakerspace.openai_utils.chatmodel import ChatOpenAI
from aimakerspace.openai_utils.prompts import SystemRolePrompt, UserRolePrompt

# Initialize FastAPI application with a title
app = FastAPI(title="OpenAI RAG Chat API")

# Global variable to store the vector database in memory (for simplicity in this demo)
# In production, this would be persisted to a database
vector_db: Optional[VectorDatabase] = None
document_chunks: List[str] = []

# Configure CORS (Cross-Origin Resource Sharing) middleware
# This allows the API to be accessed from different domains/origins
app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=False,
    allow_methods=["*"],
    allow_headers=["*"],
)

# Define the data model for chat requests using Pydantic
# This ensures incoming request data is properly validated
class ChatRequest(BaseModel):
    developer_message: str  # Message from the developer/system
    user_message: str      # Message from the user
    model: Optional[str] = "gpt-4.1-mini"  # Optional model selection with default
    api_key: str          # OpenAI API key for authentication

# Define the data model for RAG chat requests
class RAGChatRequest(BaseModel):
    user_message: str      # User's question about the document
    model: Optional[str] = "gpt-4o-mini"  # Optional model selection with default
    api_key: str          # OpenAI API key for authentication
    max_context_chunks: Optional[int] = 3  # Number of relevant chunks to include

# Response model for upload confirmation
class UploadResponse(BaseModel):
    message: str
    chunks_processed: int
    document_ready: bool

# Define the main chat endpoint that handles POST requests
@app.post("/api/chat")
async def chat(request: ChatRequest):
    try:
        # Initialize OpenAI client with the provided API key
        client = OpenAI(api_key=request.api_key)
        
        # Create an async generator function for streaming responses
        async def generate():
            # Create a streaming chat completion request
            stream = client.chat.completions.create(
                model=request.model,
                messages=[
                    {"role": "developer", "content": request.developer_message},
                    {"role": "user", "content": request.user_message}
                ],
                stream=True  # Enable streaming response
            )
            
            # Yield each chunk of the response as it becomes available
            for chunk in stream:
                if chunk.choices[0].delta.content is not None:
                    yield chunk.choices[0].delta.content

        # Return a streaming response to the client
        return StreamingResponse(generate(), media_type="text/plain")
    
    except Exception as e:
        # Handle any errors that occur during processing
        raise HTTPException(status_code=500, detail=str(e))

# PDF Upload endpoint for RAG functionality
@app.post("/api/upload-pdf", response_model=UploadResponse)
async def upload_pdf(file: UploadFile = File(...), api_key: str = Form("")):
    """
    Upload and process a PDF file for RAG functionality.
    Creates embeddings and stores them in the vector database.
    """
    global vector_db, document_chunks
    
    try:
        # Validate file type
        if not file.filename.lower().endswith('.pdf'):
            raise HTTPException(status_code=400, detail="Only PDF files are allowed")
        
        # Check file size (Vercel serverless function limit: ~6MB, use 5MB for safety)
        content = await file.read()
        max_size = 5 * 1024 * 1024  # 5MB in bytes
        if len(content) > max_size:
            raise HTTPException(
                status_code=413, 
                detail=f"PDF file is too large ({len(content) / 1024 / 1024:.1f}MB). Maximum allowed size is 5MB due to serverless function limits."
            )
        
        # Set OpenAI API key for embeddings
        if not api_key:
            raise HTTPException(status_code=400, detail="API key is required")
        
        os.environ["OPENAI_API_KEY"] = api_key
        
        # Save uploaded file temporarily
        with tempfile.NamedTemporaryFile(delete=False, suffix='.pdf') as temp_file:
            temp_file.write(content)  # content already read above for size check
            temp_file_path = temp_file.name
        
        try:
            # Load and process the PDF
            pdf_loader = PDFLoader(temp_file_path)
            pdf_loader.load_file()
            
            # Split the document into chunks
            text_splitter = CharacterTextSplitter(chunk_size=1000, chunk_overlap=200)
            chunks = text_splitter.split_texts(pdf_loader.documents)
            
            # Create vector database and build embeddings
            vector_db = VectorDatabase()
            vector_db = await vector_db.abuild_from_list(chunks)
            
            # Store chunks for context retrieval
            document_chunks = chunks
            
            return UploadResponse(
                message=f"PDF '{file.filename}' processed successfully!",
                chunks_processed=len(chunks),
                document_ready=True
            )
            
        finally:
            # Clean up temporary file
            os.unlink(temp_file_path)
            
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Error processing PDF: {str(e)}")

# RAG Chat endpoint that answers questions based on uploaded PDF content
@app.post("/api/rag-chat")
async def rag_chat(request: RAGChatRequest):
    """
    Chat with the uploaded PDF using RAG (Retrieval Augmented Generation).
    The AI will only answer questions based on the content of the uploaded PDF.
    """
    global vector_db, document_chunks
    
    try:
        # Check if a PDF has been uploaded and processed
        if not vector_db or not document_chunks:
            raise HTTPException(
                status_code=400, 
                detail="No PDF has been uploaded yet. Please upload a PDF first."
            )
        
        # Set OpenAI API key
        os.environ["OPENAI_API_KEY"] = request.api_key
        
        # Retrieve relevant context from the vector database
        relevant_chunks = vector_db.search_by_text(
            request.user_message, 
            k=request.max_context_chunks,
            return_as_text=True
        )
        
        # Combine relevant chunks into context
        context = "\n\n".join(relevant_chunks)
        
        # Create RAG prompts that constrain the model to only use the provided context
        system_prompt = SystemRolePrompt(
            "You are a helpful AI assistant that answers questions ONLY based on the provided document context. "
            "If the answer cannot be found in the context, clearly state that the information is not available "
            "in the provided document. Do not use any knowledge outside of the given context.\n\n"
            f"DOCUMENT CONTEXT:\n{context}"
        )
        
        user_prompt = UserRolePrompt(
            f"Based ONLY on the document context provided above, please answer this question: {request.user_message}"
        )
        
        # Initialize ChatOpenAI with the provided API key
        chat_model = ChatOpenAI(model_name=request.model)
        
        # Create message list
        messages = [
            system_prompt.create_message(),
            user_prompt.create_message()
        ]
        
        # Create an async generator for streaming responses
        async def generate():
            async for chunk in chat_model.astream(messages):
                yield chunk

        # Return streaming response
        return StreamingResponse(generate(), media_type="text/plain")
    
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Error in RAG chat: {str(e)}")

# Endpoint to check if a document is loaded
@app.get("/api/document-status")
async def document_status():
    """Check if a PDF document has been uploaded and is ready for RAG chat."""
    global vector_db, document_chunks
    
    return {
        "document_loaded": vector_db is not None and len(document_chunks) > 0,
        "chunks_count": len(document_chunks) if document_chunks else 0
    }

# Define a health check endpoint to verify API status
@app.get("/api/health")
async def health_check():
    return {"status": "ok"}

# Entry point for running the application directly
if __name__ == "__main__":
    import uvicorn
    # Start the server on all network interfaces (0.0.0.0) on port 8000
    uvicorn.run(app, host="0.0.0.0", port=8000)
