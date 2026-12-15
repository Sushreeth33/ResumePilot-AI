# ResumePilot AI

ResumePilot AI is a full-stack resume analysis platform that extracts text from PDF resumes, converts them into reusable structured JSON using Google Gemini, evaluates ATS readiness with a deterministic scoring rubric, compares resumes against target job descriptions, and generates grounded improvement suggestions.

## Core Workflow

1. **Authentication:** Register or log in with JWT-backed sessions (`bcryptjs` + `jsonwebtoken`).
2. **PDF Upload & Validation:** Upload a PDF resume (max 5 MB) validated by MIME type, `.pdf` extension, and `%PDF-` magic bytes.
3. **Text Extraction:** Extract text per page via `pdf-parse` and reject empty or scanned/image-only PDFs (`PARSE_FAILED`).
4. **Structured Resume JSON:** Convert raw extracted text once into a Zod-validated `structuredResume` object using `gemini-3.8-flash` (`PARSED → STRUCTURING → STRUCTURED`).
5. **ATS & Job Description Analysis:** Run either a **General ATS Check** (`ATS_ONLY`) or **Job Description Match** (`JD_MATCH`), persisting results in `ResumeAnalysis`.
6. **Analysis Dashboard:** Inspect overall score, category-wise breakdowns, matched/missing JD skills, grounded suggestions with example rewrites, and past analysis history.

---

## Architecture & Key Engineering Decisions

### 1. Parse-Once Pipeline
```text
PDF Upload ─▶ Magic-Byte Check ─▶ pdf-parse (per-page text) ─▶ Gemini + Zod ─▶ structuredResume (MongoDB)
                                                                                     │
                                                                 ┌───────────────────┴───────────────────┐
                                                                 ▼                                       ▼
                                                       Deterministic ATS Engine                JD Skill Overlap +
                                                         (30 / 30 / 20 / 20)                  Gemini Semantic Fit
```
The PDF is parsed and structured once at upload time (with `POST /api/resumes/:id/structure` available for retries), so every subsequent ATS check or JD comparison reuses `structuredResume` without re-parsing the PDF.

### 2. Hybrid, Explainable Scoring
Instead of asking an LLM to invent an arbitrary score out of 100, ResumePilot AI separates deterministic measurement from semantic evaluation:

- **General ATS Baseline (0–100):**
  - **Section Completeness (0–30):** Contact details, skills, experience/projects, and education presence.
  - **Quantified Impact (0–30):** Ratio of experience/project bullets containing measurable metrics (%, currency, multipliers, counts), excluding standalone calendar years.
  - **Action Verbs & Clarity (0–20):** Bullets starting with strong action verbs and staying within a concise length (6–35 words).
  - **Keyword & Tech Density (0–20):** Skills listed in `skills[]` and `techStack[]` that are actually evidenced inside experience/project bullets.
- **Job Description Match (0–100):**
  - **JD Skill Overlap (0–40):** Deterministic matching (with alias normalization such as `Node.js`/`nodejs`, `C++`/`cpp`) of Gemini-extracted JD skills against the candidate's skills, tech stacks, and bullets.
  - **ATS Baseline Scaled (0–30):** `atsBaselineScore` scaled to 30 points.
  - **Semantic Role Fit (0–30):** Gemini evaluation of how well existing experience and projects align with the role responsibilities.

### 3. Security & Anti-Hallucination Safeguards
- **File Upload Security:** `%PDF-` magic-byte verification, 5 MB file limit, UUID filenames, orphan file cleanup on DB errors, and exclusion of internal disk paths (`storagePath`, `storedFileName`) from all API responses.
- **Strict User Isolation:** Every resume and analysis query is scoped by `req.user.id`. Deleting a resume cascades to delete its `ResumeAnalysis` documents and the PDF file on disk.
- **AI Guardrails:** `GEMINI_API_KEY` stays strictly on the backend, all Gemini outputs are enforced with `responseSchema` and validated with Zod before persistence, and prompts explicitly prohibit inventing skills, roles, or metrics.

---

## Tech Stack

- **Frontend:** React 18, TypeScript, Vite, Tailwind CSS, React Router v6, Axios, `react-dropzone`
- **Backend:** Node.js, Express 4, TypeScript (`NodeNext`), Mongoose 8, Zod, Multer, `pdf-parse`, `bcryptjs`, `jsonwebtoken`, `helmet`, `cors`
- **Database:** MongoDB Atlas (`resumepilot_ai`)
- **AI:** `@google/genai` (`gemini-3.8-flash`)

---

## API Reference

| Method | Endpoint | Auth | Description |
| :--- | :--- | :--- | :--- |
| `POST` | `/api/auth/register` | Public | Register a new user and return JWT |
| `POST` | `/api/auth/login` | Public | Authenticate user and return JWT |
| `POST` | `/api/resumes/upload` | JWT | Upload PDF, validate magic bytes, parse text, and structure via Gemini |
| `GET` | `/api/resumes` | JWT | List user's resumes (excludes `parsedText` and `structuredResume`) |
| `GET` | `/api/resumes/:id` | JWT | Get single resume with `parsedText` and `structuredResume` |
| `POST` | `/api/resumes/:id/structure` | JWT | Retry or re-run Gemini structuring on a parsed resume |
| `DELETE` | `/api/resumes/:id` | JWT | Delete resume, cascade-delete its analyses, and remove PDF from disk |
| `POST` | `/api/analyses` | JWT | Run `ATS_ONLY` or `JD_MATCH` analysis (`{ resumeId, jobTitle?, jobDescription? }`) |
| `GET` | `/api/analyses?resumeId=:id` | JWT | List user's analyses (optionally filtered by `resumeId`) |
| `GET` | `/api/analyses/:id` | JWT | Get full analysis details, score breakdown, JD comparison, and suggestions |
| `DELETE` | `/api/analyses/:id` | JWT | Delete an individual analysis owned by the authenticated user |

---

## Local Setup

### Prerequisites
- Node.js 20+ and npm
- MongoDB Atlas connection string
- Google Gemini API key

### 1. Install Dependencies
```bash
npm install
```

### 2. Configure Environment Variables
Create `backend/.env` from `backend/.env.example`:
```env
NODE_ENV=development
PORT=5001
MONGODB_URI=your_mongodb_atlas_uri
FRONTEND_URL=http://localhost:5173
FRONTEND_ORIGINS=http://localhost:5173,http://127.0.0.1:5173
JWT_SECRET=your_secure_jwt_secret
JWT_EXPIRES_IN=1d
GEMINI_API_KEY=your_gemini_api_key
GEMINI_MODEL=gemini-3.8-flash
```

Create `frontend/.env` from `frontend/.env.example`:
```env
VITE_API_BASE_URL=http://localhost:5001/api
```

### 3. Run Development Servers
```bash
# Run both frontend (5173) and backend (5001)
npm run dev
```

### 4. Verify (Lint, Typecheck, Build & Unit Tests)
```bash
npm run lint --workspaces
npx --workspace=backend tsc --noEmit
npx --workspace=frontend tsc -b --noEmit
npm run build --workspace=frontend
npm test --workspace=backend
```
