import type { QuestionWithOptions, SessionAnswer } from '@/types/database'

/**
 * Calculates the number of correctly answered questions.
 *
 * - radio: correct when exactly one option is selected and that option's is_correct is true
 * - checkbox: correct when the set of selected_option_ids exactly matches the set of correct option IDs
 *
 * @returns count of correct answers (integer)
 */
export function calculateScore(
  questions: QuestionWithOptions[],
  answers: SessionAnswer[]
): number {
  let score = 0

  for (const question of questions) {
    const answer = answers.find((a) => a.question_id === question.id)

    // No answer submitted for this question — count as wrong
    if (!answer) {
      continue
    }

    const selected = answer.selected_option_ids

    if (question.type === 'radio') {
      // Exactly one option selected and it must be correct
      if (selected.length === 1) {
        const selectedOption = question.options.find((o) => o.id === selected[0])
        if (selectedOption?.is_correct) {
          score++
        }
      }
    } else {
      // checkbox: exact match between selected IDs and correct IDs
      const correctIds = question.options
        .filter((o) => o.is_correct)
        .map((o) => o.id)

      const selectedSet = new Set(selected)
      const correctSet = new Set(correctIds)

      const isExactMatch =
        selectedSet.size === correctSet.size &&
        [...correctSet].every((id) => selectedSet.has(id))

      if (isExactMatch) {
        score++
      }
    }
  }

  return score
}

/**
 * Returns true if score / totalQuestions >= 0.7 (70% passing threshold).
 */
export function isPassing(score: number, totalQuestions: number): boolean {
  if (totalQuestions === 0) return false
  return score / totalQuestions >= 0.7
}
