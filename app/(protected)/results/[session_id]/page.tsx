import { redirect } from 'next/navigation'
import Link from 'next/link'
import { CheckCircle, XCircle } from 'lucide-react'

import { createClient } from '@/lib/supabase/server'
import { isPassing } from '@/lib/utils/score'
import type {
  TestSession,
  Test,
  Question,
  Option,
  QuestionWithOptions,
  SessionAnswer,
} from '@/types/database'

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

function isQuestionCorrect(
  question: QuestionWithOptions,
  answer: SessionAnswer | undefined
): boolean {
  if (!answer) return false
  const selected = answer.selected_option_ids

  if (question.type === 'radio') {
    if (selected.length !== 1) return false
    const selectedOption = question.options.find((o) => o.id === selected[0])
    return selectedOption?.is_correct ?? false
  }

  // checkbox: exact match
  const correctIds = question.options.filter((o) => o.is_correct).map((o) => o.id)
  const selectedSet = new Set(selected)
  const correctSet = new Set(correctIds)
  return (
    selectedSet.size === correctSet.size &&
    [...correctSet].every((id) => selectedSet.has(id))
  )
}

// ---------------------------------------------------------------------------
// Page
// ---------------------------------------------------------------------------

export default async function ResultsPage({
  params,
}: {
  params: Promise<{ session_id: string }>
}) {
  const { session_id } = await params
  const supabase = await createClient()

  // 1. Auth guard
  const {
    data: { user },
  } = await supabase.auth.getUser()

  if (!user) {
    redirect('/login')
  }

  // 2. Fetch session
  const { data: session } = await supabase
    .from('test_sessions')
    .select('*')
    .eq('id', session_id)
    .eq('user_id', user.id)
    .limit(1)
    .maybeSingle()

  if (!session) {
    return (
      <div className="max-w-3xl mx-auto px-4 py-12">
        <div className="bg-white rounded-2xl border border-gray-200 p-6 text-center">
          <h1 className="text-xl font-semibold text-gray-800 mb-2">Session not found</h1>
          <p className="text-gray-500 mb-4">
            This session does not exist or does not belong to your account.
          </p>
          <Link href="/dashboard" className="text-blue-600 hover:underline text-sm">
            Back to Dashboard
          </Link>
        </div>
      </div>
    )
  }

  const typedSession = session as TestSession

  // 3. Fetch test
  const { data: test } = await supabase
    .from('tests')
    .select('*')
    .eq('id', typedSession.test_id)
    .limit(1)
    .maybeSingle()

  const typedTest = test as Test | null

  // 4. Fetch questions and options
  const questionIds: string[] = typedSession.question_ids ?? []

  const [{ data: rawQuestions }, { data: rawOptions }] = await Promise.all([
    supabase
      .from('questions')
      .select('*')
      .in('id', questionIds)
      .order('position', { ascending: true }),
    supabase.from('options').select('*').in('question_id', questionIds),
  ])

  const questions: QuestionWithOptions[] = ((rawQuestions as Question[]) ?? []).map(
    (q) => ({
      ...q,
      options: ((rawOptions as Option[]) ?? []).filter((o) => o.question_id === q.id),
    })
  )

  // 5. Fetch answers
  const { data: rawAnswers } = await supabase
    .from('session_answers')
    .select('*')
    .eq('session_id', typedSession.id)

  const answers: SessionAnswer[] = (rawAnswers as SessionAnswer[]) ?? []

  // Score computations
  const score = typedSession.score ?? 0
  const total = questions.length
  const passing = isPassing(score, total)
  const percentage = total > 0 ? Math.round((score / total) * 100) : 0

  return (
    <div className="max-w-3xl mx-auto px-4 py-8">
      {/* ------------------------------------------------------------------ */}
      {/* Header card                                                          */}
      {/* ------------------------------------------------------------------ */}
      <div className="bg-white rounded-2xl border border-gray-200 p-6 mb-6">
        <h1 className="text-2xl font-bold text-gray-900 mb-3">
          {typedTest?.title ?? 'Assessment Results'}
        </h1>

        <div className="flex flex-wrap items-center gap-3 mb-4">
          {/* Pass / Fail badge */}
          {passing ? (
            <span className="bg-green-100 text-green-800 font-bold px-3 py-1 rounded-full text-sm">
              PASS
            </span>
          ) : (
            <span className="bg-red-100 text-red-800 font-bold px-3 py-1 rounded-full text-sm">
              FAIL
            </span>
          )}

          {/* Session status badge */}
          {typedSession.status === 'timed_out' ? (
            <span className="bg-yellow-100 text-yellow-800 font-medium px-3 py-1 rounded-full text-sm">
              Timed Out
            </span>
          ) : (
            <span className="bg-blue-100 text-blue-800 font-medium px-3 py-1 rounded-full text-sm">
              Submitted
            </span>
          )}
        </div>

        {/* Score */}
        <p className="text-3xl font-bold text-gray-900">
          {score} / {total}{' '}
          <span className="text-lg font-medium text-gray-500">({percentage}%)</span>
        </p>

        <div className="mt-4">
          <Link href="/dashboard" className="text-blue-600 hover:underline text-sm">
            ← Back to Dashboard
          </Link>
        </div>
      </div>

      {/* ------------------------------------------------------------------ */}
      {/* Per-question breakdown                                               */}
      {/* ------------------------------------------------------------------ */}
      {questions.map((question, idx) => {
        const answer = answers.find((a) => a.question_id === question.id)
        const correct = isQuestionCorrect(question, answer)
        const selectedIds = new Set(answer?.selected_option_ids ?? [])

        return (
          <div
            key={question.id}
            className="bg-white rounded-xl border border-gray-200 p-5 mb-4"
          >
            {/* Question header */}
            <p
              className={`font-semibold mb-3 ${
                correct ? 'text-green-700' : 'text-red-700'
              }`}
            >
              Question {idx + 1}: {question.question_text}
            </p>

            {/* Correct / Incorrect inline badge */}
            <div className="mb-3">
              {correct ? (
                <span className="inline-flex items-center gap-1 text-xs font-medium bg-green-100 text-green-700 px-2 py-0.5 rounded-full">
                  <CheckCircle size={12} />
                  Correct
                </span>
              ) : (
                <span className="inline-flex items-center gap-1 text-xs font-medium bg-red-100 text-red-700 px-2 py-0.5 rounded-full">
                  <XCircle size={12} />
                  Incorrect
                </span>
              )}
            </div>

            {/* Options */}
            <ul className="space-y-1">
              {question.options.map((option) => {
                const wasSelected = selectedIds.has(option.id)
                const isCorrect = option.is_correct
                const isMissed = !wasSelected && isCorrect

                return (
                  <li
                    key={option.id}
                    className={`flex items-center gap-2 py-1 text-sm rounded px-2 ${
                      isMissed ? 'outline outline-1 outline-green-300 bg-green-50' : ''
                    }`}
                  >
                    {/* Icon slot */}
                    {wasSelected && isCorrect && (
                      <CheckCircle size={16} className="text-green-600 shrink-0" />
                    )}
                    {wasSelected && !isCorrect && (
                      <XCircle size={16} className="text-red-500 shrink-0" />
                    )}
                    {!wasSelected && isCorrect && (
                      <CheckCircle size={16} className="text-green-400 shrink-0" />
                    )}
                    {!wasSelected && !isCorrect && (
                      <span className="w-4 shrink-0" />
                    )}

                    {/* Option label + text */}
                    <span
                      className={
                        wasSelected && isCorrect
                          ? 'text-green-700'
                          : wasSelected && !isCorrect
                          ? 'text-red-600 line-through'
                          : isMissed
                          ? 'text-green-700'
                          : 'text-gray-700'
                      }
                    >
                      <span className="font-medium">{option.label}.</span>{' '}
                      {option.option_text}
                    </span>
                  </li>
                )
              })}
            </ul>
          </div>
        )
      })}
    </div>
  )
}
