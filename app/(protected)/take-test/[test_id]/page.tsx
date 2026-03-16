import { redirect } from 'next/navigation'
import { createClient } from '@/lib/supabase/server'
import type { QuestionWithOptions, TestSession, Option } from '@/types/database'
import TakeTestClient from './TakeTestClient'

interface PageProps {
  params: Promise<{ test_id: string }>
}

export default async function TakeTestPage({ params }: PageProps) {
  const { test_id } = await params
  const supabase = await createClient()

  // 1. Auth check
  const {
    data: { user },
  } = await supabase.auth.getUser()

  if (!user) {
    redirect('/login')
  }

  // 2. Check for an existing in_progress session
  const { data: existingSession } = await supabase
    .from('test_sessions')
    .select('*')
    .eq('test_id', test_id)
    .eq('user_id', user.id)
    .eq('status', 'in_progress')
    .limit(1)
    .maybeSingle()

  let session: TestSession

  if (!existingSession) {
    // 3a. Fetch 8 random questions
    const { data: randomQuestions, error: questionsError } = await supabase
      .from('questions')
      .select('id')
      .eq('test_id', test_id)
      .order('random()')
      .limit(8)

    if (questionsError || !randomQuestions || randomQuestions.length === 0) {
      throw new Error('Failed to fetch questions for this test.')
    }

    const questionIds = randomQuestions.map((q) => q.id)

    // 3b. Insert new test_session
    const { data: newSession, error: sessionError } = await supabase
      .from('test_sessions')
      .insert({
        test_id,
        user_id: user.id,
        status: 'in_progress',
        question_ids: questionIds,
        started_at: new Date().toISOString(),
      })
      .select('*')
      .single()

    if (sessionError || !newSession) {
      throw new Error('Failed to create test session.')
    }

    session = newSession as TestSession
  } else {
    // 4. Resume existing session
    session = existingSession as TestSession
  }

  const questionIds = session.question_ids

  // 5. Fetch full question data
  const { data: questionsRaw, error: qError } = await supabase
    .from('questions')
    .select('*')
    .in('id', questionIds)
    .order('position')

  if (qError || !questionsRaw) {
    throw new Error('Failed to fetch question details.')
  }

  const { data: optionsRaw, error: oError } = await supabase
    .from('options')
    .select('*')
    .in('question_id', questionIds)

  if (oError || !optionsRaw) {
    throw new Error('Failed to fetch question options.')
  }

  // Merge questions with their options, preserving session question order
  const optionsByQuestion = (optionsRaw as Option[]).reduce<Record<string, Option[]>>(
    (acc, option) => {
      if (!acc[option.question_id]) acc[option.question_id] = []
      acc[option.question_id].push(option)
      return acc
    },
    {}
  )

  // Sort by position, then re-order to match session.question_ids order
  const questionsMap = new Map(
    questionsRaw.map((q) => [
      q.id,
      { ...q, options: optionsByQuestion[q.id] ?? [] } as QuestionWithOptions,
    ])
  )

  const questionsWithOptions: QuestionWithOptions[] = questionIds
    .map((id) => questionsMap.get(id))
    .filter((q): q is QuestionWithOptions => q !== undefined)

  // 6. Fetch the test for time_limit_minutes
  const { data: test, error: testError } = await supabase
    .from('tests')
    .select('time_limit_minutes, title')
    .eq('id', test_id)
    .single()

  if (testError || !test) {
    throw new Error('Failed to fetch test details.')
  }

  // 7. Render client component
  return (
    <TakeTestClient
      session={session}
      questions={questionsWithOptions}
      timeLimitMinutes={test.time_limit_minutes}
    />
  )
}
