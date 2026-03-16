// Enums
export type QuestionType = 'radio' | 'checkbox'
export type SessionStatus = 'in_progress' | 'submitted' | 'timed_out'

// Row types (what comes back from SELECT *)
export interface Profile {
  id: string
  email: string
  created_at: string
}

export interface Test {
  id: string
  title: string
  time_limit_minutes: number
  created_by: string
  created_at: string
  is_published: boolean
}

export interface Question {
  id: string
  test_id: string
  question_text: string
  type: QuestionType
  position: number
}

export interface Option {
  id: string
  question_id: string
  label: string        // A, B, C, D
  option_text: string
  is_correct: boolean
}

export interface TestSession {
  id: string
  test_id: string
  user_id: string
  started_at: string
  finished_at: string | null
  score: number | null
  status: SessionStatus
  question_ids: string[]
}

export interface SessionAnswer {
  id: string
  session_id: string
  question_id: string
  selected_option_ids: string[]
}

// Composite types used in the app
export interface QuestionWithOptions extends Question {
  options: Option[]
}

export interface TestWithQuestions extends Test {
  questions: QuestionWithOptions[]
}
