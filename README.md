# Study Chat: Agentic RAG over your own documents

Upload PDFs, Word documents (DOCX), PowerPoint slides (PPTX), plain text (TXT),
and images, or query the preloaded shared knowledge base without uploading
anything. Text is extracted by page, slide, or section (with OCR for images,
scanned PDF pages, and images embedded inside DOCX/PPTX), and every answer
cites the file and page, slide, or section it came from. Private uploads stay
private to each user; shared knowledge base documents are visible to everyone
and managed by admins.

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

## Shared Knowledge Base (`npm run ingest`)

Place shared study materials (PDF, DOCX, PPTX, TXT, PNG, JPG/JPEG) inside
`server/knowledge-base/` (subfolders supported). Then run:

```bash
cd server
npm run ingest
```

- **No page or file size limit** for `npm run ingest` (supports large textbooks).
- **Idempotent**: already-ingested files are skipped automatically.
- **Transactional & resilient**: each file is saved in a single database
  transaction (with an audit log entry); if one file fails, no partial data is
  left behind, ingestion continues, and a summary of added, skipped, and
  failed files is printed.
- **Docker**: mount your local knowledge base folder into the container and run
  the ingest script against the same database:

```bash
# Using a built image / running container:
docker run --rm --network host --env-file server/.env \
  -v "$(pwd)/server/knowledge-base:/app/knowledge-base" \
  <image-name> node dist/database/ingest.js

# Or inside an already running app container:
docker exec -it <container-name> node dist/database/ingest.js
```

## Demo accounts

| Role | Username | Password |
|------|----------|----------|
| Admin | `admin` | `Admin1234` |
| User | `student` | `Student1234` |

Local demos only. With `NODE_ENV=production` the seed script requires
`SEED_ADMIN_PASSWORD` and `SEED_USER_PASSWORD`. In development (`vite`), the
login page also includes **Demo Student** and **Demo Admin** quick-login buttons.

## UI Highlights

- **Chat management**: `⋮` menu on each chat with Rename, Pin/Unpin (persisted in PostgreSQL), and Delete with confirmation, plus a sidebar search modal (`Ctrl+K` / `Cmd+K`) showing recent chats with dates and live filtering.
- **Modern RAG chat**: document scoping (`Sources` filter), live agentic step indicators (`rewriting` → `routing` → `retrieving` → `reranking` → `grading` → `generating`), **Stop** streaming, inline clickable `[N]` citations, follow-up question suggestion chips, **Thumbs Up / Thumbs Down** message feedback, **Regenerate**, and **Export .md**.
- **Citation jump-to-source**: clicking **Open document** from a citation scrolls to the exact page, slide, or section and highlights the cited text.
- **Admin sidebar**: **Users** (role management) and **Audit Log** appear in the sidebar for admin accounts.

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

**Browser tests** (Playwright) run against the built app:

```bash
cd frontend && npm run build && cp -r dist ../server/public
cd ../server && npm run build && npm start        # with the database migrated and seeded
cd ../frontend && E2E_CHANNEL=chrome npm run e2e  # in a second terminal; uses your Chrome
```

Delete `server/public` afterwards. Without `E2E_CHANNEL`, run `npx playwright install chromium` once.

## Study features

- **Flashcards**: generate them from a document or write your own. Grading a card Again, Hard, Good or Easy decides when it returns.
- **Study guides**: key terms, main ideas and likely exam questions for a document.
- **Tutor mode**: a toggle above the chat. You get a hint and a question first, then feedback and the full cited answer.

- **Exam planner**: add an exam date and a course, and its documents are spread over the days left, with the last day kept for revision.
- **Progress**: study streak, the last 14 days, quiz scores and documents you recall below 70%.
- **Notifications**: due flashcards, plan tasks and exams within a week. They are in-app only.

## Classrooms and sharing

- **Roles:** Student, Teacher and Admin. An admin gives someone the Teacher role on the Users screen.
- **Classrooms:** a teacher creates a class and gives students its join code. Documents added to the class can be read, searched and asked about by its members, but only their owner can change them.
- **Assignments:** a teacher sets one of their quizzes for the class. Answers stay hidden until a student submits, each student submits once, and the teacher sees the scores.
- **Shared chats:** a chat's owner can create a read-only link and switch it off later. The reader must be signed in, and sees the messages with file names and page numbers, not the source passages.

## Listening, mind maps and installing

- **Audio overview and mind map:** on a document's page. Both are made once per document and saved.
- **Voice:** "Speak" dictates a question and "Read aloud" reads an answer, using the browser's own speech features (nothing extra to pay for). Where a browser has no speech recognition the button is hidden. Chrome sends dictated audio to Google to transcribe it.
- **Install:** the built app can be installed from the browser's address bar. Only the app itself is cached offline, never your data.
- **Usage analytics:** the admin dashboard shows daily active users, questions, uploads and sign-ups.

## Email and Google sign-in (optional)

Both are hidden until configured in `server/.env` (see `server/.env.example`).

- **Email verification and password reset** need `SMTP_URL`, `MAIL_FROM` and `APP_URL` (the address people use to open the app). Add an email in Settings, confirm it, then "Forgot your password?" appears on the sign-in page. Only a confirmed address can receive a reset link.
- **Google sign-in** needs `GOOGLE_CLIENT_ID`: in Google Cloud Console create an OAuth client of type *Web application* and list the app's address under *Authorised JavaScript origins*. No client secret is used.

## How a question is answered

1. **Rewrite** the message into a standalone question using the chat history.
2. **Route**: small talk is answered directly; anything factual searches your
   private documents and the shared knowledge base.
3. **Retrieve** by meaning (pgvector) and by keyword (PostgreSQL full-text search),
   then merge the two rankings with Reciprocal Rank Fusion.
4. **Grade** the passages. If they are not enough, improve the query and search
   again, up to `MAX_RETRIES` times.
5. **Answer** from the passages, streamed to the browser with citations showing
   the file name and page, slide, or section.

## API

With the server running, `/api/docs` is a browsable reference where you can try each request.

All routes are under `/api`. Everything except signup, login and health needs
`Authorization: Bearer <token>`.

| Route | Purpose |
|-------|---------|
| `POST /auth/signup`, `POST /auth/login`, `GET /auth/me`, `GET /auth/activity`, `PATCH /auth/username`, `PATCH /auth/password`, `DELETE /auth/account` | Accounts & profile activity |
| `GET, POST /documents`, `GET, PATCH, DELETE /documents/:id` | Documents (`?search=`, `?type=pdf\|docx\|pptx\|txt\|image`, `shared=true` for Admin) |
| `GET, POST /conversations`, `PATCH, DELETE /conversations/:id` | Chats |
| `GET /conversations/:id/messages` | Chat history |
| `GET, POST /courses`, `GET, PATCH, DELETE /courses/:id`, `PUT /courses/:id/documents` | Courses (group documents; a chat in a course searches only those) |
| `POST /chat/stream` | Ask a question (server-sent events) |
| `GET, POST /study/flashcards`, `POST /study/flashcards/generate`, `PATCH, DELETE /study/flashcards/:id`, `POST /study/flashcards/:id/review` | Flashcards with spaced repetition |
| `GET /documents/:id/file` | Original upload |
| `GET, POST /documents/jobs` | Background uploads |
| `POST /documents/import/url`, `POST /documents/import/text` | Import a web page or pasted text |
| `GET, POST /notes`, `PATCH, DELETE /notes/:id` | Highlights and notes |
| `POST /study/documents/:id/guide` | Study guide |
| `POST /study/documents/:id/mindmap`, `POST /study/documents/:id/audio` | Mind map, audio overview script |
| `GET /auth/options`, `PUT /auth/email`, `POST /auth/email/verify` | Email address |
| `POST /auth/password/forgot`, `POST /auth/password/reset`, `POST /auth/google` | Password reset, Google sign-in |
| `GET /admin/analytics` | Usage over 7, 30 or 90 days (admin) |
| `GET/POST /classrooms`, `GET/DELETE /classrooms/:id` | Classrooms (create and delete: Teacher or Admin) |
| `POST /classrooms/join`, `DELETE /classrooms/:id/members/:userId` | Join with a code, leave or remove a member |
| `PUT /classrooms/:id/documents` | Set the class material |
| `POST /classrooms/:id/assignments`, `GET /assignments/:id`, `POST /assignments/:id/submit` | Assignments |
| `POST/DELETE /conversations/:id/share`, `GET /conversations/shared/:token` | Shared chat links |
| `GET, POST /planner/exams`, `GET, DELETE /planner/exams/:id`, `POST /planner/exams/:id/replan`, `PATCH /planner/tasks/:id` | Exam planner |
| `GET /progress`, `GET /notifications` (`?tz=Asia/Karachi`) | Progress dashboard and reminders |
| `POST, GET /study/quizzes`, `POST /study/quizzes/:id/submit`, `POST /study/documents/:id/summary`, `GET, POST, DELETE /study/bookmarks` | Study tools (quizzes, summaries, bookmarks) |
| `GET, POST /admin/users`, `PATCH /admin/users/:id/role`, `PATCH /admin/users/:id/block`, `DELETE /admin/users/:id`, `GET /admin/stats`, `GET /admin/feedback`, `GET /admin/audit-logs` | Admin only |

## Request limits

Held in memory per server. Set the variable to change a limit, or to `0` to switch it off.

| Action | Default | Variable |
|--------|---------|----------|
| Sign in (per address and username) | 10 a minute | `RATE_LIMIT_LOGIN` |
| Sign up (per address) | 60 an hour | `RATE_LIMIT_SIGNUP` |
| Join a classroom (per user) | 10 a minute | `RATE_LIMIT_JOIN` |
| Mind map, audio overview (per user) | 10 a minute each | `RATE_LIMIT_MINDMAP`, `RATE_LIMIT_AUDIO` |
| Change email; ask for a reset link | 5 an hour each | `RATE_LIMIT_EMAIL`, `RATE_LIMIT_FORGOT` |
| Chat questions (per user) | 30 a minute | `RATE_LIMIT_CHAT` |
| Quizzes, summaries, study guides, flashcard generation (per user) | 10 a minute each | `RATE_LIMIT_QUIZ`, `RATE_LIMIT_SUMMARY`, `RATE_LIMIT_GUIDE`, `RATE_LIMIT_FLASHCARDS` |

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

- Browser uploads: PDF, DOCX, PPTX, TXT, PNG and JPEG files, up to 20 MB and 100 PDF pages.
- CLI `npm run ingest`: no page or file size limit.
- OCR reads English by default (Urdu optional), and runs on images, PDF pages with almost no selectable text, and images embedded in DOCX/PPTX files.
- Uploaded files are kept in PostgreSQL (up to 20 MB each), so the database grows with them. Documents added before this have no original to show.
- Web import reads public pages only, up to 5 MB; pages that build their text with JavaScript may come out empty.
- There is no automatic YouTube import; paste the video's transcript instead.
- Urdu can be chosen for scans and pictures. Search by meaning is tuned for English, so Urdu answers are weaker.
