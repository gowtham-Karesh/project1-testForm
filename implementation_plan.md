# AssessIQ Implementation Plan

AssessIQ is a full-stack platform for taking and creating online assessments.

## Proposed Changes

### Tech Stack
- **Frontend**: Next.js 14, App Router, React Server Components
- **Styling**: Tailwind CSS
- **Backend/Database**: Supabase (PostgreSQL, GoTrue Auth)
- **Deployment**: Vercel
- **Libraries**: `papaparse` (CSV parsing), `xlsx` (Excel parsing), `lucide-react` (Icons)

### Database Schema (Supabase)
1. **`profiles`**
   - `id` (uuid, primary key, references auth.users)
   - `email` (text)
   - `created_at` (timestamp)
2. **`tests`**
   - `id` (uuid, primary key)
   - `title` (text)
   - `time_limit_minutes` (integer)
   - `created_by` (uuid, references profiles.id)
   - `created_at` (timestamp)
   - `is_published` (boolean, default false) — prevents partially-created tests from appearing in "Available Tests"
3. **`questions`**
   - `id` (uuid, primary key)
   - `test_id` (uuid, references tests.id)
   - `question_text` (text)
   - `type` (question_type ENUM: 'radio' | 'checkbox') — enforced at DB level via Postgres ENUM
   - `position` (integer) — preserves question order across fetches
4. **`options`**
   - `id` (uuid, primary key)
   - `question_id` (uuid, references questions.id)
   - `label` (text: A, B, C, D)
   - `option_text` (text)
   - `is_correct` (boolean)
5. **`test_sessions`**
   - `id` (uuid, primary key)
   - `test_id` (uuid, references tests.id)
   - `user_id` (uuid, references profiles.id)
   - `started_at` (timestamp)
   - `finished_at` (timestamp, nullable)
   - `score` (integer, nullable)
   - `status` (session_status ENUM: 'in_progress' | 'submitted' | 'timed_out') — distinguishes deliberate submit vs. timer expiry
   - `question_ids` (uuid[]) — snapshot of the 8 randomly selected question IDs, so reloading mid-test always shows the same questions
6. **`session_answers`**
   - `id` (uuid, primary key)
   - `session_id` (uuid, references test_sessions.id)
   - `question_id` (uuid, references questions.id)
   - `selected_option_ids` (uuid[]) — stores option UUIDs, not labels, so answer records remain valid if option text is edited

### Row Level Security (RLS)
All tables must have RLS enabled. Key policies:
- `profiles`: users can read/update their own row only.
- `tests`: anyone authenticated can read published tests; only the creator can insert/update/delete.
- `questions` / `options`: readable by authenticated users; writable only by the test creator (join via `tests.created_by`).
- `test_sessions`: users can read/insert their own sessions only.
- `session_answers`: users can read/write rows where `session_id` belongs to them.

### Application Structure
All routes except `/`, `/login`, and `/signup` require authentication. Unauthenticated users are redirected to `/login` via Next.js middleware (`middleware.ts` using Supabase's `@supabase/ssr` helpers).

- `/` - Landing page
- `/login` & `/signup` - Auth pages
- `/dashboard` - Overview of "My Created Tests" (all statuses) and "Available Tests" (published only)
- `/create-test` - Form logic (Title, Timer, File Upload → parse → validate → insert to DB → set `is_published = true`)
  - CSV/Excel validation must surface clear errors for missing columns, invalid types, or malformed rows before any DB writes occur.
- `/take-test/[test_id]` - The test taking interface
  - On first load: select 8 questions randomly (`ORDER BY RANDOM() LIMIT 8`), persist `question_ids` in `test_sessions` immediately, set `status = 'in_progress'`.
  - On reload: resume from the saved `question_ids` — same 8 questions are always shown for a given session.
  - Timer expiry triggers auto-submit with `status = 'timed_out'`.
  - Manual submit sets `status = 'submitted'`.
- `/results/[session_id]` - Score breakdown, pass/fail status (70% threshold), per-question review

## User Review Required

> [!IMPORTANT]
> 1. Do users get points for partially correct multi-select questions, or must they get the exact combination? We will assume exact combination matches are required for full credit.
> 2. Is the "8 random questions" rule global, or can the creator customize this number? We will assume a strict 8 questions based on the prompt.
> 3. Does testing allow retakes of the same test by the same user? We will assume yes.

## Verification Plan

### Automated Tests
- Unit tests (Vitest or Jest) for:
  - Score calculation logic (exact-match for checkbox, single-select for radio)
  - CSV/Excel parsing and validation
- These cover the two highest-risk pure-logic areas with no UI dependency.

### Manual Verification
- We will manually test the entire creation flow, parsing flow, and test-taking flow in a local environment.
