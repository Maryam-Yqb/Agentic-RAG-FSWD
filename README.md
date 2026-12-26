# Study Chat: Agentic RAG over your own documents

Upload PDFs and images, then ask questions about them. Text is extracted page by
page (with OCR for images and scanned pages), and every answer cites the file and
page it came from. Each user has private documents and chat history.

- `server/`: NestJS, PostgreSQL + pgvector, LangGraph.js, Groq
- `frontend/`: React (Vite)
- `postman/`: API tests and their latest results
- `docs/`: project report, proposal and screenshots

## Requirements

Node.js 22.12 or newer, Docker, and a [Groq API key](https://console.groq.com).

## Run it

```bash
# 1. Backend
cd server
npm install
cp .env.example .env        # set GROQ_API_KEY and JWT_SECRET
docker compose up -d        # PostgreSQL with pgvector on port 5433
npm run db:migrate
npm run seed                # demo accounts and sample data
npm run dev                 # http://localhost:8000

# 2. Frontend (new terminal)
cd frontend
npm install
npm run dev                 # http://localhost:5173
```

The first upload downloads the embedding model, so it takes longer than later ones.

If port 8000 is taken, set `PORT` in `server/.env` and start the frontend with
`API_URL=http://localhost:<port> npm run dev`.

## Demo accounts

| Role | Username | Password |
|------|----------|----------|
| Admin | `admin` | `Admin1234` |
| User | `student` | `Student1234` |

Local demos only. With `NODE_ENV=production` the seed script requires
`SEED_ADMIN_PASSWORD` and `SEED_USER_PASSWORD`.

## Tests

```bash
cd server
docker compose up -d
npm test
```

The tests use the real database, OCR and embeddings, and a scripted stand-in for
the language model, so they need no API key.

**Postman:** with the server running and seeded, import
`postman/StudyChat.postman_collection.json` and run the whole collection. Reselect
`server/sample-data/biology-notes.pdf` in the upload request, and set `jwtSecret`
to your `JWT_SECRET`. From the command line:

```bash
npx newman@6 run postman/StudyChat.postman_collection.json --working-dir .
```

## How a question is answered

1. **Rewrite** the message into a standalone question using the chat history.
2. **Route**: small talk is answered directly; anything factual searches your documents.
3. **Retrieve** by meaning (pgvector) and by keyword (PostgreSQL full-text search),
   then merge the two rankings with Reciprocal Rank Fusion.
4. **Grade** the passages. If they are not enough, improve the query and search
   again, up to `MAX_RETRIES` times.
5. **Answer** from the passages, streamed to the browser with citations.

## API

All routes are under `/api`. Everything except signup, login and health needs
`Authorization: Bearer <token>`.

| Route | Purpose |
|-------|---------|
| `POST /auth/signup`, `POST /auth/login`, `GET /auth/me` | Accounts |
| `GET, POST /documents`, `GET, PATCH, DELETE /documents/:id` | Documents (`?search=`, `?type=pdf\|image`) |
| `GET, POST /conversations`, `PATCH, DELETE /conversations/:id` | Chats |
| `GET /conversations/:id/messages` | Chat history |
| `POST /chat/stream` | Ask a question (server-sent events) |
| `GET /admin/users`, `PATCH /admin/users/:id/role`, `GET /admin/audit-logs` | Admin only |

## Deploy

The `Dockerfile` builds one image that serves the API and the React app.
On Railway:

1. Add a PostgreSQL database **with pgvector** (the pgvector template).
2. Add a service from this GitHub repository; `railway.json` selects the Dockerfile.
3. Set `DATABASE_URL` (reference the database), `JWT_SECRET`, `GROQ_API_KEY`,
   `SEED_ADMIN_PASSWORD` and `SEED_USER_PASSWORD`.
4. Generate a public domain for the service.

The embedding model and OCR run in the server process, so give it at least 1 GB
of memory.

## Limits

- PDF, PNG and JPEG files, up to 20 MB and 100 pages.
- OCR reads English only, and only runs on PDF pages with almost no selectable text.
- Uploaded files are not stored, only their extracted text.
