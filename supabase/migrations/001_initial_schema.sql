-- ============================================================
-- ENUMs
-- ============================================================
CREATE TYPE question_type AS ENUM ('radio', 'checkbox');
CREATE TYPE session_status AS ENUM ('in_progress', 'submitted', 'timed_out');

-- ============================================================
-- TABLES
-- ============================================================

-- Profiles (mirrors auth.users)
CREATE TABLE profiles (
  id         uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  email      text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);

-- Tests
CREATE TABLE tests (
  id                 uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  title              text NOT NULL,
  time_limit_minutes integer NOT NULL,
  created_by         uuid NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  created_at         timestamptz NOT NULL DEFAULT now(),
  is_published       boolean NOT NULL DEFAULT false
);

-- Questions
CREATE TABLE questions (
  id            uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  test_id       uuid NOT NULL REFERENCES tests(id) ON DELETE CASCADE,
  question_text text NOT NULL,
  type          question_type NOT NULL,
  position      integer NOT NULL
);

-- Options
CREATE TABLE options (
  id          uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  question_id uuid NOT NULL REFERENCES questions(id) ON DELETE CASCADE,
  label       text NOT NULL,         -- A, B, C, D
  option_text text NOT NULL,
  is_correct  boolean NOT NULL DEFAULT false
);

-- Test Sessions
CREATE TABLE test_sessions (
  id           uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  test_id      uuid NOT NULL REFERENCES tests(id) ON DELETE CASCADE,
  user_id      uuid NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  started_at   timestamptz NOT NULL DEFAULT now(),
  finished_at  timestamptz,
  score        integer,
  status       session_status NOT NULL DEFAULT 'in_progress',
  question_ids uuid[] NOT NULL DEFAULT '{}'
);

-- Session Answers
CREATE TABLE session_answers (
  id                  uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  session_id          uuid NOT NULL REFERENCES test_sessions(id) ON DELETE CASCADE,
  question_id         uuid NOT NULL REFERENCES questions(id) ON DELETE CASCADE,
  selected_option_ids uuid[] NOT NULL DEFAULT '{}'
);

-- ============================================================
-- INDEXES
-- ============================================================
CREATE INDEX idx_questions_test_id  ON questions(test_id);
CREATE INDEX idx_options_question_id ON options(question_id);
CREATE INDEX idx_test_sessions_user_id ON test_sessions(user_id);
CREATE INDEX idx_test_sessions_test_id ON test_sessions(test_id);
CREATE INDEX idx_session_answers_session_id ON session_answers(session_id);

-- ============================================================
-- ROW LEVEL SECURITY
-- ============================================================
ALTER TABLE profiles      ENABLE ROW LEVEL SECURITY;
ALTER TABLE tests         ENABLE ROW LEVEL SECURITY;
ALTER TABLE questions     ENABLE ROW LEVEL SECURITY;
ALTER TABLE options       ENABLE ROW LEVEL SECURITY;
ALTER TABLE test_sessions ENABLE ROW LEVEL SECURITY;
ALTER TABLE session_answers ENABLE ROW LEVEL SECURITY;

-- profiles
CREATE POLICY "profiles: own row only"
  ON profiles FOR ALL
  USING (auth.uid() = id)
  WITH CHECK (auth.uid() = id);

-- tests: read published, full control for creator
CREATE POLICY "tests: authenticated read published"
  ON tests FOR SELECT
  USING (auth.role() = 'authenticated' AND is_published = true);

CREATE POLICY "tests: creator full control"
  ON tests FOR ALL
  USING (auth.uid() = created_by)
  WITH CHECK (auth.uid() = created_by);

-- questions: read if test is published OR creator; write only creator
CREATE POLICY "questions: read if published or creator"
  ON questions FOR SELECT
  USING (
    EXISTS (
      SELECT 1 FROM tests
      WHERE tests.id = questions.test_id
        AND (tests.is_published = true OR tests.created_by = auth.uid())
    )
  );

CREATE POLICY "questions: write only creator"
  ON questions FOR INSERT
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM tests
      WHERE tests.id = questions.test_id
        AND tests.created_by = auth.uid()
    )
  );

CREATE POLICY "questions: update/delete only creator"
  ON questions FOR UPDATE
  USING (
    EXISTS (
      SELECT 1 FROM tests
      WHERE tests.id = questions.test_id
        AND tests.created_by = auth.uid()
    )
  );

CREATE POLICY "questions: delete only creator"
  ON questions FOR DELETE
  USING (
    EXISTS (
      SELECT 1 FROM tests
      WHERE tests.id = questions.test_id
        AND tests.created_by = auth.uid()
    )
  );

-- options: same rules as questions
CREATE POLICY "options: read if published or creator"
  ON options FOR SELECT
  USING (
    EXISTS (
      SELECT 1 FROM questions q
      JOIN tests t ON t.id = q.test_id
      WHERE q.id = options.question_id
        AND (t.is_published = true OR t.created_by = auth.uid())
    )
  );

CREATE POLICY "options: write only creator"
  ON options FOR INSERT
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM questions q
      JOIN tests t ON t.id = q.test_id
      WHERE q.id = options.question_id
        AND t.created_by = auth.uid()
    )
  );

CREATE POLICY "options: update only creator"
  ON options FOR UPDATE
  USING (
    EXISTS (
      SELECT 1 FROM questions q
      JOIN tests t ON t.id = q.test_id
      WHERE q.id = options.question_id
        AND t.created_by = auth.uid()
    )
  );

CREATE POLICY "options: delete only creator"
  ON options FOR DELETE
  USING (
    EXISTS (
      SELECT 1 FROM questions q
      JOIN tests t ON t.id = q.test_id
      WHERE q.id = options.question_id
        AND t.created_by = auth.uid()
    )
  );

-- test_sessions: own sessions only
CREATE POLICY "test_sessions: own sessions only"
  ON test_sessions FOR ALL
  USING (auth.uid() = user_id)
  WITH CHECK (auth.uid() = user_id);

-- session_answers: own session's answers only
CREATE POLICY "session_answers: own answers only"
  ON session_answers FOR ALL
  USING (
    EXISTS (
      SELECT 1 FROM test_sessions
      WHERE test_sessions.id = session_answers.session_id
        AND test_sessions.user_id = auth.uid()
    )
  )
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM test_sessions
      WHERE test_sessions.id = session_answers.session_id
        AND test_sessions.user_id = auth.uid()
    )
  );

-- ============================================================
-- AUTO-CREATE PROFILE ON SIGNUP
-- ============================================================
CREATE OR REPLACE FUNCTION handle_new_user()
RETURNS trigger AS $$
BEGIN
  INSERT INTO profiles (id, email)
  VALUES (NEW.id, NEW.email);
  RETURN NEW;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

CREATE TRIGGER on_auth_user_created
  AFTER INSERT ON auth.users
  FOR EACH ROW EXECUTE FUNCTION handle_new_user();
