# RAG Chatbot Architecture & Data Flow

## 🏗️ System Architecture

```
┌─────────────────────────────────────────────────────────────────┐
│                         FRONTEND (React)                         │
├─────────────────────────────────────────────────────────────────┤
│  ChatPage.jsx                                                    │
│  ├─ Sidebar.jsx          (Conversation list)                   │
│  └─ ChatWindow.jsx       (Main chat interface)                 │
│     ├─ MessageBubble.jsx (Individual messages)                 │
│     │  └─ Citations.jsx  (Source citations + modal) ← NEW!     │
│     └─ Input field + Send button                               │
└─────────────────────────────────────────────────────────────────┘
                              ↕ HTTP/SSE
┌─────────────────────────────────────────────────────────────────┐
│                      BACKEND (FastAPI)                           │
├─────────────────────────────────────────────────────────────────┤
│  API Routes                                                      │
│  ├─ /api/auth/*         (Login, signup)                        │
│  ├─ /api/conversations/* (List, create, delete)                │
│  └─ /api/chat/stream    (Main RAG endpoint) ← Enhanced!        │
│                                                                  │
│  RAG Pipeline (LangGraph)                                       │
│  ├─ Query Rewriter      (Reformulate user query)               │
│  ├─ Retriever           (Hybrid: Vector + BM25)                │
│  ├─ Reranker            (Score relevance)                      │
│  ├─ Evaluator           (Check if sufficient)                  │
│  └─ Generator           (Create answer) ← Modified!             │
│                         └─ build_citations() now includes text  │
└─────────────────────────────────────────────────────────────────┘
                              ↕
┌─────────────────────────────────────────────────────────────────┐
│                    DATA LAYER                                    │
├─────────────────────────────────────────────────────────────────┤
│  ChromaDB              (Vector search - 1618 docs)              │
│  BM25 Index            (Keyword search - 1618 docs)             │
│  SQLite                (User accounts + conversations)          │
│  Groq API              (LLM for generation)                     │
└─────────────────────────────────────────────────────────────────┘
```

---

## 🔄 Citation Data Flow (NEW!)

### Before This Update
```
Backend: build_citations()
↓
{index: 1, source: "World War II.docx", doc_type: "docx"}
↓
Frontend: Citations.jsx
↓
Display as: [1] World War II.docx (static text)
```

### After This Update
```
Backend: build_citations()
↓
{
  index: 1,
  source: "World War II.docx",
  doc_type: "docx",
  text: "World War II was a global conflict..." ← NEW!
}
↓
Frontend: Citations.jsx
↓
Clickable button: [1] World War II.docx
↓
User clicks
↓
Modal displays:
- Source: World War II.docx
- Type: docx
- Text excerpt (500 chars)
```

---

## 📊 Message Flow with New Features

### 1. User Sends Message
```
User types: "Tell me about World War II"
↓
Input field disabled ← NEW! (clear visual feedback)
Send button shows "..." ← NEW!
↓
POST /api/chat/stream
```

### 2. Backend Processing
```
RAG Pipeline starts
↓
Status: "Rewriting query..." → Frontend shows bouncing dots ← NEW!
↓
Retrieves documents from ChromaDB + BM25
↓
Status: "Searching knowledge base..." → Dots continue ← NEW!
↓
Reranks and evaluates results
↓
Generator creates answer WITH citations (including text) ← MODIFIED!
```

### 3. Streaming Response
```
Backend streams tokens via SSE
↓
Frontend updates message in real-time
↓
User sees: "World War II was a global conflict th..."
         "World War II was a global conflict that last..."
         "World War II was a global conflict that lasted from..."
↓
Status dots keep bouncing until done ← NEW!
```

### 4. Response Complete
```
Backend sends "done" event with citations array
↓
Frontend receives citations with text excerpts ← NEW!
↓
Citations.jsx renders clickable badges ← NEW!
↓
Input field re-enabled ← Fixed in earlier update
Send button back to "Send" ← NEW!
↓
Copy button appears below message ← NEW!
```

### 5. User Interaction
```
User clicks citation badge [1]
↓
Modal opens with source details + text ← NEW!
↓
User reads excerpt
↓
User closes modal
↓
OR
↓
User clicks "📋 Copy"
↓
Response copied to clipboard ← NEW!
↓
Button shows "✓ Copied!" for 2s ← NEW!
```

---

## 🎨 UI Component Hierarchy

```
App.jsx
└─ AuthContext (Login state)
   ├─ Login.jsx (Auth pages)
   ├─ Signup.jsx
   └─ ChatPage.jsx
      ├─ Sidebar.jsx
      │  ├─ New Chat button
      │  ├─ Conversation list
      │  └─ User menu + Logout
      └─ ChatWindow.jsx
         ├─ Messages container
         │  ├─ Empty state ← Enhanced!
         │  │  ├─ 💬 Emoji
         │  │  ├─ "Ask me anything"
         │  │  └─ Description
         │  └─ Message list
         │     └─ MessageBubble.jsx (for each message)
         │        ├─ Markdown content
         │        ├─ Copy button ← NEW!
         │        └─ Citations.jsx ← Modified!
         │           ├─ Citation badges (clickable) ← NEW!
         │           └─ Citation modal ← NEW!
         ├─ Status indicator
         │  ├─ Bouncing dots animation ← NEW!
         │  └─ Status text
         └─ Input area
            ├─ Text input (with border & focus state) ← Enhanced!
            ├─ Send button (shows "...") ← Enhanced!
            └─ Helper text ← NEW!
```

---

## 🔐 State Management

### Global State (AuthContext)
```javascript
{
  isAuthenticated: boolean,
  username: string,
  token: string,
  login: (token, username) => void,
  logout: () => void
}
```

### ChatPage State
```javascript
{
  conversations: Array<Conversation>,
  activeId: number | null
}
```

### ChatWindow State (Enhanced!)
```javascript
{
  messages: Array<Message>,
  input: string,
  status: string | null,         // "Rewriting query...", etc.
  streaming: boolean,             // Controls disabled states
  abortController: AbortController // For cancellation
}
```

### MessageBubble State (NEW!)
```javascript
{
  copied: boolean  // For "✓ Copied!" feedback
}
```

### Citations State (NEW!)
```javascript
{
  selectedCitation: Citation | null  // For modal display
}
```

---

## 🎯 Event Flow Diagram

```
User Action              Frontend State           Backend Processing
──────────              ──────────────           ──────────────────

Type message
    ↓
Click "Send"
    ↓
                        streaming = true
                        status = "Thinking..."
                        input disabled ← NEW!
                                            ↓
                                        Receive message
                                            ↓
                                        Start RAG pipeline
                                            ↓
                        status updates      Query rewriting
                        (bouncing dots) ←   Retrieval
                                            Reranking
                                            Evaluation
                                            ↓
                        Tokens arrive       Generation starts
                        Message builds      (streaming)
                        (real-time)         ↓
                                            ↓
                        Citations arrive    Generation complete
                        (with text!)        build_citations()
                        ↓
                        streaming = false
                        status = null
                        input enabled ← Fixed!
                        Copy button shows ← NEW!

Click citation
    ↓
                        selectedCitation = citation
                        Modal opens ← NEW!

Click outside
    ↓
                        selectedCitation = null
                        Modal closes

Click "Copy"
    ↓
                        copied = true
                        Clipboard write
                        ↓
                        setTimeout(2000ms)
                        ↓
                        copied = false
```

---

## 📦 Data Structures

### Message Object
```javascript
{
  id: number,
  role: "user" | "assistant",
  content: string,
  citations: Citation[] | null,
  timestamp: string,
  conversation_id: number
}
```

### Citation Object (UPDATED!)
```javascript
{
  index: number,           // e.g., 1, 2, 3
  source: string,          // e.g., "World War II.docx"
  doc_type: string,        // e.g., "docx", "pdf", "txt"
  text: string            // ← NEW! First 500 chars of source
}
```

### Conversation Object
```javascript
{
  id: number,
  title: string,
  created_at: string,
  updated_at: string,
  user_id: number
}
```

---

## 🔄 SSE (Server-Sent Events) Protocol

### Event Types

#### 1. status
```json
{
  "event": "status",
  "data": {
    "step": "rewriting_query" | "generating" | "generating_grounded"
  }
}
```
**Frontend**: Shows bouncing dots + status text

#### 2. token
```json
{
  "event": "token",
  "data": {
    "text": "World"
  }
}
```
**Frontend**: Appends to current message

#### 3. done (MODIFIED!)
```json
{
  "event": "done",
  "data": {
    "conversation_id": 123,
    "citations": [
      {
        "index": 1,
        "source": "World War II.docx",
        "doc_type": "docx",
        "text": "World War II was a global conflict..." ← NEW!
      }
    ]
  }
}
```
**Frontend**: Adds citations, re-enables input, shows copy button

---

## 🎨 Styling System

### Tailwind Utility Classes Used

#### Spacing
- `p-{n}`: Padding
- `m-{n}`: Margin
- `gap-{n}`: Grid/Flex gap
- `space-y-{n}`: Vertical spacing

#### Layout
- `flex`, `flex-col`, `flex-1`
- `grid`, `grid-cols-{n}`
- `justify-{value}`, `items-{value}`

#### Colors (Our Palette)
- `bg-neutral-950`: Dark background
- `bg-neutral-900`: Lighter surface
- `bg-neutral-800`: Input fields
- `bg-indigo-600`: Primary button
- `text-neutral-100`: Main text
- `border-neutral-700`: Borders

#### Border Radius (UPDATED!)
- `rounded-lg`: 8px (main UI) ← Changed from rounded-xl
- `rounded-md`: 6px (small elements) ← Changed from rounded-full
- `rounded`: 4px (minimal rounding)

#### Interactive States
- `hover:bg-{color}`: Hover effects
- `focus:border-{color}`: Focus rings
- `disabled:opacity-50`: Disabled state
- `transition-{property}`: Smooth transitions

#### Animations (NEW!)
- `animate-bounce`: Bouncing dots
- Custom delays: `animationDelay: "150ms"`

---

## 🧩 Key Integration Points

### 1. Citation Modal ← NEW!
```
User clicks → setState(citation) → Conditional render → Modal displays
```

### 2. Copy to Clipboard ← NEW!
```
User clicks → navigator.clipboard.writeText() → State update → UI feedback
```

### 3. Typing Indicator ← NEW!
```
Status changes → {status && <Animation />} → Three dots bounce
```

### 4. Empty State ← NEW!
```
{messages.length === 0 && <WelcomeScreen />}
```

### 5. Input States ← ENHANCED!
```
disabled={streaming} → Grays out input + shows cursor-not-allowed
```

---

## 🚀 Performance Optimizations

### Frontend
- Conditional rendering (modals, empty states)
- CSS animations (GPU-accelerated)
- No unnecessary re-renders
- Debounced input (could add)

### Backend
- Streaming responses (better UX)
- Hybrid retrieval (Vector + BM25)
- Batch processing for embeddings
- Connection pooling for database

### Data
- Indexed searches (ChromaDB, BM25)
- Cached embeddings
- Optimized SQL queries
- Limited text excerpts (500 chars)

---

## 📈 Monitoring Points

### User Actions (Track These)
1. Citation clicks → How often users explore sources
2. Copy button usage → How often responses are saved
3. Message send frequency → Engagement level
4. Session duration → Stickiness
5. Conversation count → Usage patterns

### Performance Metrics
1. Time to first token → Response speed
2. Total generation time → Full response time
3. Modal open latency → UI responsiveness
4. Animation frame rate → Smoothness
5. Error rate → Stability

### System Health
1. Backend uptime → Availability
2. Database response time → Query performance
3. API rate limits → Throttling status
4. Memory usage → Resource consumption
5. Concurrent users → Scalability

---

## 🔧 Configuration Files

### Frontend
```
vite.config.js       → Build configuration
tailwind.config.js   → Styling configuration
package.json         → Dependencies
```

### Backend
```
.env                 → Environment variables
requirements.txt     → Python dependencies
app/config.py        → Application settings
```

### Data
```
data/chroma_db/      → Vector database
data/bm25_index.pkl  → Keyword index
data/app.db          → SQLite database
```

---

## 🎯 Critical Paths

### Happy Path (Everything Works)
```
User login → New chat → Ask question → See bouncing dots →
Get response → Click citation → Read source → Copy response →
Ask follow-up → Continue conversation
```

### Error Handling Paths
```
1. Network error → Show ⚠️ message → Re-enable input
2. No results found → Safe response → Suggest rephrasing
3. Streaming interrupted → Abort cleanly → Re-enable input
4. Database error → Log but don't crash → Still send "done" event
```

---

## 📚 Code Organization

```
frontend/src/
├── components/         UI components
│   ├── Citations.jsx  ← Modified (modal + click)
│   ├── MessageBubble.jsx ← Modified (copy button)
│   └── ChatWindow.jsx ← Modified (UX improvements)
├── context/           Global state
├── api/               API client
├── pages/             Route pages
└── index.css          ← Modified (border-radius)

backend/app/
├── routers/           API endpoints
├── rag/               RAG pipeline
│   └── generator.py   ← Modified (citations with text)
├── models.py          Database models
└── config.py          Settings
```

---

This architecture supports all the new features while maintaining clean separation of concerns and good performance! 🚀
