'use client'

import { useState } from 'react'
import Link from 'next/link'
import { createClient } from '@/lib/supabase/client'
import { parseQuestionFile } from '@/lib/utils/parser'
import AlertBox from '@/components/ui/AlertBox'

export default function CreateTestPage() {
  const [title, setTitle] = useState('')
  const [timeLimitMinutes, setTimeLimitMinutes] = useState<number>(1)
  const [file, setFile] = useState<File | null>(null)
  const [isSubmitting, setIsSubmitting] = useState(false)
  const [parseError, setParseError] = useState<string | null>(null)
  const [submitError, setSubmitError] = useState<string | null>(null)
  const [success, setSuccess] = useState(false)

  async function handleSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault()
    setParseError(null)
    setSubmitError(null)

    // 1. Validate title and timeLimitMinutes
    if (!title.trim()) {
      setParseError('Test title is required.')
      return
    }
    if (!timeLimitMinutes || timeLimitMinutes < 1) {
      setParseError('Time limit must be at least 1 minute.')
      return
    }

    // 2. Validate file selected
    if (!file) {
      setParseError('Please select a question file.')
      return
    }

    setIsSubmitting(true)

    // 3. Parse the file
    let parsedQuestions
    try {
      parsedQuestions = await parseQuestionFile(file)
    } catch (err) {
      setParseError(err instanceof Error ? err.message : 'Failed to parse file.')
      setIsSubmitting(false)
      return
    }

    // 5. Validate at least 8 questions
    if (parsedQuestions.length < 8) {
      setParseError('File must contain at least 8 questions.')
      setIsSubmitting(false)
      return
    }

    const supabase = createClient()

    // 7. Get current user
    const { data: userData, error: userError } = await supabase.auth.getUser()
    if (userError || !userData.user) {
      setSubmitError('Could not retrieve the current user. Please sign in again.')
      setIsSubmitting(false)
      return
    }

    // 8. Insert into tests
    const { data: testData, error: testError } = await supabase
      .from('tests')
      .insert({
        title: title.trim(),
        time_limit_minutes: timeLimitMinutes,
        created_by: userData.user.id,
        is_published: false,
      })
      .select('id')
      .single()

    if (testError || !testData) {
      setSubmitError(testError?.message ?? 'Failed to create the test.')
      setIsSubmitting(false)
      return
    }

    const testId = testData.id

    // 10. Insert questions and options
    for (let index = 0; index < parsedQuestions.length; index++) {
      const q = parsedQuestions[index]

      const { data: questionData, error: questionError } = await supabase
        .from('questions')
        .insert({
          test_id: testId,
          question_text: q.question_text,
          type: q.type,
          position: index,
        })
        .select('id')
        .single()

      if (questionError || !questionData) {
        setSubmitError(questionError?.message ?? `Failed to insert question at position ${index}.`)
        setIsSubmitting(false)
        return
      }

      const questionId = questionData.id

      // 12. Insert options for this question
      const { error: optionsError } = await supabase.from('options').insert(
        q.options.map((opt) => ({
          question_id: questionId,
          label: opt.label,
          option_text: opt.option_text,
          is_correct: opt.is_correct,
        }))
      )

      if (optionsError) {
        setSubmitError(optionsError.message ?? `Failed to insert options for question at position ${index}.`)
        setIsSubmitting(false)
        return
      }
    }

    // 13. Publish the test
    const { error: publishError } = await supabase
      .from('tests')
      .update({ is_published: true })
      .eq('id', testId)

    if (publishError) {
      setSubmitError(publishError.message ?? 'Failed to publish the test.')
      setIsSubmitting(false)
      return
    }

    // 14. Success
    setSuccess(true)
    setIsSubmitting(false)
  }

  if (success) {
    return (
      <div className="max-w-xl mx-auto mt-12">
        <div className="bg-green-50 border border-green-200 text-green-800 rounded-xl p-6 text-center">
          <svg
            className="mx-auto mb-3 h-12 w-12 text-green-500"
            fill="none"
            viewBox="0 0 24 24"
            stroke="currentColor"
            strokeWidth={2}
          >
            <path strokeLinecap="round" strokeLinejoin="round" d="M5 13l4 4L19 7" />
          </svg>
          <p className="text-lg font-semibold mb-3">Test created successfully!</p>
          <Link
            href="/dashboard"
            className="text-green-700 underline font-medium hover:text-green-900"
          >
            Go to Dashboard
          </Link>
        </div>
      </div>
    )
  }

  return (
    <div className="max-w-xl mx-auto mt-12 px-4">
      <h1 className="text-2xl font-bold text-gray-900 mb-6">Create Test</h1>

      {parseError && <AlertBox type="error" message={parseError} />}
      {submitError && <AlertBox type="error" message={submitError} />}

      <form onSubmit={handleSubmit} noValidate className="space-y-5">
        {/* Test Title */}
        <div>
          <label htmlFor="title" className="block text-sm font-medium text-gray-700 mb-1">
            Test Title
          </label>
          <input
            id="title"
            type="text"
            required
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
            placeholder="e.g. JavaScript Fundamentals"
          />
        </div>

        {/* Time Limit */}
        <div>
          <label htmlFor="timeLimit" className="block text-sm font-medium text-gray-700 mb-1">
            Time Limit (minutes)
          </label>
          <input
            id="timeLimit"
            type="number"
            required
            min={1}
            value={timeLimitMinutes}
            onChange={(e) => setTimeLimitMinutes(Number(e.target.value))}
            className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
            placeholder="e.g. 30"
          />
        </div>

        {/* Question File */}
        <div>
          <label htmlFor="questionFile" className="block text-sm font-medium text-gray-700 mb-1">
            Question File
          </label>
          <div className="border-2 border-dashed border-gray-300 rounded-lg px-4 py-6 text-center bg-gray-50 hover:bg-gray-100 transition-colors">
            <p className="text-sm text-gray-500 mb-2">
              Drag &amp; drop or click to upload a <span className="font-medium">.csv</span>,{' '}
              <span className="font-medium">.xlsx</span>, or{' '}
              <span className="font-medium">.xls</span> file
            </p>
            <input
              id="questionFile"
              type="file"
              accept=".csv,.xlsx,.xls"
              onChange={(e) => setFile(e.target.files?.[0] ?? null)}
              className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500 bg-white"
            />
            {file && (
              <p className="mt-2 text-xs text-gray-600">
                Selected: <span className="font-medium">{file.name}</span>
              </p>
            )}
          </div>
        </div>

        {/* Submit */}
        <button
          type="submit"
          disabled={isSubmitting}
          className="w-full bg-blue-600 hover:bg-blue-700 text-white font-semibold py-2 px-4 rounded-lg transition-colors disabled:opacity-50"
        >
          {isSubmitting ? 'Creating Test…' : 'Create Test'}
        </button>
      </form>
    </div>
  )
}
