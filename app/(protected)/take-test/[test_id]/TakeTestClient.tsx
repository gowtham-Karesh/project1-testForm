'use client'

import { useState, useEffect, useRef, useCallback } from 'react'
import { createClient } from '@/lib/supabase/client'
import { calculateScore } from '@/lib/utils/score'
import type { TestSession, QuestionWithOptions, SessionAnswer } from '@/types/database'

interface Props {
  session: TestSession
  questions: QuestionWithOptions[]
  timeLimitMinutes: number
}

function formatTime(seconds: number): string {
  const m = Math.floor(seconds / 60)
  const s = seconds % 60
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`
}

export default function TakeTestClient({ session, questions, timeLimitMinutes }: Props) {
  const totalSeconds = timeLimitMinutes * 60

  const computeInitialTimeLeft = () => {
    const elapsed = Math.floor((Date.now() - new Date(session.started_at).getTime()) / 1000)
    return Math.max(0, totalSeconds - elapsed)
  }

  const [answers, setAnswers] = useState<Map<string, string[]>>(new Map())
  const [timeLeft, setTimeLeft] = useState<number>(computeInitialTimeLeft)
  const [isSubmitting, setIsSubmitting] = useState(false)
  const [submitted, setSubmitted] = useState(false)
  const [currentQuestion, setCurrentQuestion] = useState(0)

  const intervalRef = useRef<ReturnType<typeof setInterval> | null>(null)
  const hasAutoSubmitted = useRef(false)

  const handleSubmit = useCallback(
    async (status: 'submitted' | 'timed_out') => {
      if (isSubmitting || submitted) return

      // Clear interval
      if (intervalRef.current) {
        clearInterval(intervalRef.current)
        intervalRef.current = null
      }

      setIsSubmitting(true)

      const supabase = createClient()

      // Build answers to insert
      const answersToInsert: Omit<SessionAnswer, 'id'>[] = questions.map((q) => ({
        session_id: session.id,
        question_id: q.id,
        selected_option_ids: answers.get(q.id) ?? [],
      }))

      // Insert session_answers in bulk
      await supabase.from('session_answers').insert(answersToInsert)

      // Calculate score
      const sessionAnswers: SessionAnswer[] = answersToInsert.map((a, i) => ({
        ...a,
        id: String(i), // placeholder id for scoring
      }))
      const score = calculateScore(questions, sessionAnswers)

      // Update test_session
      await supabase
        .from('test_sessions')
        .update({
          status,
          score,
          finished_at: new Date().toISOString(),
        })
        .eq('id', session.id)

      setSubmitted(true)

      // Redirect to results page
      window.location.href = `/results/${session.id}`
    },
    [answers, isSubmitting, submitted, questions, session]
  )

  // Timer effect
  useEffect(() => {
    if (timeLeft <= 0) {
      if (!hasAutoSubmitted.current) {
        hasAutoSubmitted.current = true
        handleSubmit('timed_out')
      }
      return
    }

    intervalRef.current = setInterval(() => {
      setTimeLeft((prev) => {
        const next = prev - 1
        if (next <= 0 && !hasAutoSubmitted.current) {
          hasAutoSubmitted.current = true
          // Will trigger auto-submit via the next render's useEffect
        }
        return next
      })
    }, 1000)

    return () => {
      if (intervalRef.current) clearInterval(intervalRef.current)
    }
  }, []) // eslint-disable-line react-hooks/exhaustive-deps

  // Watch for timeLeft hitting 0 after interval ticks
  useEffect(() => {
    if (timeLeft <= 0 && !hasAutoSubmitted.current && !isSubmitting && !submitted) {
      hasAutoSubmitted.current = true
      handleSubmit('timed_out')
    }
  }, [timeLeft, handleSubmit, isSubmitting, submitted])

  // Answer selection
  const handleOptionClick = (questionId: string, optionId: string, type: 'radio' | 'checkbox') => {
    setAnswers((prev) => {
      const next = new Map(prev)
      if (type === 'radio') {
        next.set(questionId, [optionId])
      } else {
        const current = next.get(questionId) ?? []
        if (current.includes(optionId)) {
          next.set(questionId, current.filter((id) => id !== optionId))
        } else {
          next.set(questionId, [...current, optionId])
        }
      }
      return next
    })
  }

  // Timer color thresholds
  const timeRatio = timeLeft / totalSeconds
  const timerColorClass =
    timeRatio > 0.5
      ? 'text-green-600'
      : timeRatio > 0.2
      ? 'text-yellow-500'
      : 'text-red-600'
  const barColorClass =
    timeRatio > 0.5
      ? 'bg-green-500'
      : timeRatio > 0.2
      ? 'bg-yellow-400'
      : 'bg-red-500'

  const question = questions[currentQuestion]
  const selectedOptions = answers.get(question?.id ?? '') ?? []
  const barWidth = `${Math.max(0, (timeLeft / totalSeconds) * 100)}%`

  return (
    <div className="min-h-screen bg-gray-50">
      {/* Header */}
      <div className="bg-white border-b border-gray-200 px-6 py-4 flex items-center justify-between">
        <h1 className="text-lg font-semibold text-gray-800">AssessIQ — Take Test</h1>

        {/* Timer */}
        <div className="flex flex-col items-end gap-1">
          <span className={`text-2xl font-mono font-bold ${timerColorClass}`}>
            {formatTime(timeLeft)}
          </span>
          <div className="w-40 h-2 bg-gray-200 rounded-full overflow-hidden">
            <div
              className={`h-2 rounded-full transition-all duration-500 ${barColorClass}`}
              style={{ width: barWidth }}
            />
          </div>
        </div>
      </div>

      {/* Body */}
      <div className="max-w-2xl mx-auto px-4 py-8">
        {/* Question counter */}
        <p className="text-sm text-gray-500 mb-2">
          Question {currentQuestion + 1} of {questions.length}
        </p>

        {/* Question text */}
        <h2 className="text-xl font-semibold text-gray-900 mb-6">{question?.question_text}</h2>

        {/* Options */}
        <div className="flex flex-col gap-3 mb-8">
          {question?.options.map((option) => {
            const isSelected = selectedOptions.includes(option.id)
            return (
              <div
                key={option.id}
                onClick={() => handleOptionClick(question.id, option.id, question.type)}
                className={
                  isSelected
                    ? 'border-2 border-blue-500 bg-blue-50 rounded-lg p-3 cursor-pointer'
                    : 'border border-gray-200 rounded-lg p-3 cursor-pointer hover:bg-gray-50'
                }
              >
                <span className="font-medium text-gray-700 mr-2">{option.label}.</span>
                <span className="text-gray-800">{option.option_text}</span>
              </div>
            )
          })}
        </div>

        {/* Navigation */}
        <div className="flex justify-between items-center mb-8">
          <button
            onClick={() => setCurrentQuestion((prev) => Math.max(0, prev - 1))}
            disabled={currentQuestion === 0}
            className="px-4 py-2 text-sm font-medium text-gray-600 border border-gray-300 rounded-lg disabled:opacity-40 hover:bg-gray-100 disabled:cursor-not-allowed"
          >
            Previous
          </button>

          {currentQuestion < questions.length - 1 ? (
            <button
              onClick={() => setCurrentQuestion((prev) => prev + 1)}
              className="px-4 py-2 text-sm font-medium text-white bg-blue-600 rounded-lg hover:bg-blue-700"
            >
              Next
            </button>
          ) : null}
        </div>

        {/* Submit button */}
        <button
          onClick={() => handleSubmit('submitted')}
          disabled={isSubmitting}
          className="w-full py-3 text-base font-semibold text-white bg-blue-600 rounded-lg hover:bg-blue-700 disabled:opacity-60 disabled:cursor-not-allowed transition-colors"
        >
          {isSubmitting ? 'Submitting…' : 'Submit Test'}
        </button>
      </div>
    </div>
  )
}
