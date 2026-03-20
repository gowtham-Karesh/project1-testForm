import { calculateScore, isPassing } from '@/lib/utils/score'
import type { Option, QuestionWithOptions } from '@/types/database'

// ──────────────────────────────────────────────────────────────────────────────
// Helpers
// ──────────────────────────────────────────────────────────────────────────────

let _optionCounter = 0
let _questionCounter = 0

function makeOption(
  overrides: Partial<Option> & Pick<Option, 'is_correct'>,
): Option {
  _optionCounter += 1
  return {
    id: `opt-${_optionCounter}`,
    question_id: 'placeholder',
    label: String.fromCharCode(64 + _optionCounter), // A, B, C …
    option_text: `Option ${_optionCounter}`,
    ...overrides,
  }
}

function makeQuestion(
  overrides: Partial<QuestionWithOptions> &
    Pick<QuestionWithOptions, 'type' | 'options'>,
): QuestionWithOptions {
  _questionCounter += 1
  const id = `q-${_questionCounter}`
  // Bind each option's question_id to this question
  const options = overrides.options.map((o) => ({ ...o, question_id: id }))
  return {
    id,
    test_id: 'test-1',
    question_text: `Question ${_questionCounter}`,
    position: _questionCounter,
    ...overrides,
    options,
  }
}

/** Convenience: build a Map<question_id, option_id[]> for a set of selections. */
function answersMap(
  entries: Array<[QuestionWithOptions, string[]]>,
): Map<string, string[]> {
  return new Map(entries.map(([q, ids]) => [q.id, ids]))
}

// Reset counters before each test so IDs are deterministic within each test
beforeEach(() => {
  _optionCounter = 0
  _questionCounter = 0
})

// ──────────────────────────────────────────────────────────────────────────────
// calculateScore
// ──────────────────────────────────────────────────────────────────────────────

describe('calculateScore', () => {
  // ── Radio questions ────────────────────────────────────────────────────────

  describe('radio questions', () => {
    it('scores 1 when the single correct option is selected', () => {
      const optA = makeOption({ is_correct: false })
      const optB = makeOption({ is_correct: true })
      const optC = makeOption({ is_correct: false })
      const q = makeQuestion({ type: 'radio', options: [optA, optB, optC] })

      const answers = answersMap([[q, [optB.id]]])
      expect(calculateScore([q], answers)).toBe(1)
    })

    it('scores 0 when a wrong option is selected', () => {
      const optA = makeOption({ is_correct: false })
      const optB = makeOption({ is_correct: true })
      const q = makeQuestion({ type: 'radio', options: [optA, optB] })

      const answers = answersMap([[q, [optA.id]]])
      expect(calculateScore([q], answers)).toBe(0)
    })

    it('scores 0 when no option is selected (empty answer)', () => {
      const optA = makeOption({ is_correct: false })
      const optB = makeOption({ is_correct: true })
      const q = makeQuestion({ type: 'radio', options: [optA, optB] })

      const answers = answersMap([[q, []]])
      expect(calculateScore([q], answers)).toBe(0)
    })
  })

  // ── Checkbox questions ─────────────────────────────────────────────────────

  describe('checkbox questions', () => {
    it('scores 1 when the exact correct set is selected', () => {
      const optA = makeOption({ is_correct: true })
      const optB = makeOption({ is_correct: false })
      const optC = makeOption({ is_correct: true })
      const optD = makeOption({ is_correct: false })
      const q = makeQuestion({ type: 'checkbox', options: [optA, optB, optC, optD] })

      const answers = answersMap([[q, [optA.id, optC.id]]])
      expect(calculateScore([q], answers)).toBe(1)
    })

    it('scores 0 for a partial correct selection (subset of correct options)', () => {
      const optA = makeOption({ is_correct: true })
      const optB = makeOption({ is_correct: false })
      const optC = makeOption({ is_correct: true })
      const q = makeQuestion({ type: 'checkbox', options: [optA, optB, optC] })

      // Only one of the two correct options selected
      const answers = answersMap([[q, [optA.id]]])
      expect(calculateScore([q], answers)).toBe(0)
    })

    it('scores 0 when correct options plus an extra wrong option are selected', () => {
      const optA = makeOption({ is_correct: true })
      const optB = makeOption({ is_correct: false })
      const optC = makeOption({ is_correct: true })
      const q = makeQuestion({ type: 'checkbox', options: [optA, optB, optC] })

      // Both correct + the wrong one
      const answers = answersMap([[q, [optA.id, optB.id, optC.id]]])
      expect(calculateScore([q], answers)).toBe(0)
    })

    it('scores 0 when no options are selected', () => {
      const optA = makeOption({ is_correct: true })
      const optB = makeOption({ is_correct: false })
      const optC = makeOption({ is_correct: true })
      const q = makeQuestion({ type: 'checkbox', options: [optA, optB, optC] })

      const answers = answersMap([[q, []]])
      expect(calculateScore([q], answers)).toBe(0)
    })
  })

  // ── Mixed question sets ────────────────────────────────────────────────────

  describe('mixed question sets', () => {
    it('scores 2 out of 3 radio questions when 2 are correct and 1 is wrong', () => {
      const [oA1, oB1] = [makeOption({ is_correct: false }), makeOption({ is_correct: true })]
      const q1 = makeQuestion({ type: 'radio', options: [oA1, oB1] }) // will answer correctly

      const [oA2, oB2] = [makeOption({ is_correct: true }), makeOption({ is_correct: false })]
      const q2 = makeQuestion({ type: 'radio', options: [oA2, oB2] }) // will answer correctly

      const [oA3, oB3] = [makeOption({ is_correct: false }), makeOption({ is_correct: true })]
      const q3 = makeQuestion({ type: 'radio', options: [oA3, oB3] }) // will answer wrongly

      const answers = answersMap([
        [q1, [oB1.id]], // correct
        [q2, [oA2.id]], // correct
        [q3, [oA3.id]], // wrong (oA3 is not correct)
      ])

      expect(calculateScore([q1, q2, q3], answers)).toBe(2)
    })

    it('correctly tallies 8 mixed questions with various correct/incorrect answers', () => {
      // Build 5 radio + 3 checkbox questions; answer 5 correctly

      // Radio q1 — correct
      const [r1a, r1b] = [makeOption({ is_correct: false }), makeOption({ is_correct: true })]
      const rq1 = makeQuestion({ type: 'radio', options: [r1a, r1b] })

      // Radio q2 — correct
      const [r2a, r2b] = [makeOption({ is_correct: true }), makeOption({ is_correct: false })]
      const rq2 = makeQuestion({ type: 'radio', options: [r2a, r2b] })

      // Radio q3 — wrong (no answer)
      const [r3a, r3b] = [makeOption({ is_correct: false }), makeOption({ is_correct: true })]
      const rq3 = makeQuestion({ type: 'radio', options: [r3a, r3b] })

      // Radio q4 — wrong (wrong option)
      const [r4a, r4b] = [makeOption({ is_correct: false }), makeOption({ is_correct: true })]
      const rq4 = makeQuestion({ type: 'radio', options: [r4a, r4b] })

      // Radio q5 — correct
      const [r5a, r5b, r5c] = [
        makeOption({ is_correct: false }),
        makeOption({ is_correct: false }),
        makeOption({ is_correct: true }),
      ]
      const rq5 = makeQuestion({ type: 'radio', options: [r5a, r5b, r5c] })

      // Checkbox q6 — correct (exact match)
      const [c6a, c6b, c6c, c6d] = [
        makeOption({ is_correct: true }),
        makeOption({ is_correct: false }),
        makeOption({ is_correct: true }),
        makeOption({ is_correct: false }),
      ]
      const cq6 = makeQuestion({ type: 'checkbox', options: [c6a, c6b, c6c, c6d] })

      // Checkbox q7 — correct (exact match, single correct option)
      const [c7a, c7b, c7c] = [
        makeOption({ is_correct: false }),
        makeOption({ is_correct: true }),
        makeOption({ is_correct: false }),
      ]
      const cq7 = makeQuestion({ type: 'checkbox', options: [c7a, c7b, c7c] })

      // Checkbox q8 — wrong (partial selection)
      const [c8a, c8b, c8c] = [
        makeOption({ is_correct: true }),
        makeOption({ is_correct: true }),
        makeOption({ is_correct: false }),
      ]
      const cq8 = makeQuestion({ type: 'checkbox', options: [c8a, c8b, c8c] })

      const answers = answersMap([
        [rq1, [r1b.id]],          // correct
        [rq2, [r2a.id]],          // correct
        [rq3, []],                 // wrong — no answer
        [rq4, [r4a.id]],          // wrong — wrong option
        [rq5, [r5c.id]],          // correct
        [cq6, [c6a.id, c6c.id]], // correct — exact set
        [cq7, [c7b.id]],          // correct — exact set
        [cq8, [c8a.id]],          // wrong — partial
      ])

      const allQuestions = [rq1, rq2, rq3, rq4, rq5, cq6, cq7, cq8]
      // Correct: rq1, rq2, rq5, cq6, cq7 = 5; Wrong: rq3 (no answer), rq4 (wrong option), cq8 (partial)
      expect(calculateScore(allQuestions, answers)).toBe(5)
    })

    it('treats a missing answer (question_id not in map) as 0 score', () => {
      const [oA, oB] = [makeOption({ is_correct: false }), makeOption({ is_correct: true })]
      const q = makeQuestion({ type: 'radio', options: [oA, oB] })

      // Empty answers map — question has no entry at all
      expect(calculateScore([q], new Map())).toBe(0)
    })
  })
})

// ──────────────────────────────────────────────────────────────────────────────
// isPassing
// ──────────────────────────────────────────────────────────────────────────────

describe('isPassing', () => {
  it('returns true for 6/8 (75%, above 70% threshold)', () => {
    expect(isPassing(6, 8)).toBe(true)
  })

  it('returns false for 5/8 (62.5%, below 70% threshold)', () => {
    expect(isPassing(5, 8)).toBe(false)
  })

  it('returns true for 8/8 (100%)', () => {
    expect(isPassing(8, 8)).toBe(true)
  })

  it('returns false for 0/8 (0%)', () => {
    expect(isPassing(0, 8)).toBe(false)
  })

  it('returns false for 0/0 (guards against division by zero)', () => {
    expect(isPassing(0, 0)).toBe(false)
  })

  it('returns true exactly at the 70% boundary (7/10)', () => {
    expect(isPassing(7, 10)).toBe(true)
  })

  it('returns false just below the 70% boundary (6/10 = 60%)', () => {
    expect(isPassing(6, 10)).toBe(false)
  })
})
