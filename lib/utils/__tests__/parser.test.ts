import { parseQuestionFile } from '@/lib/utils/parser'
import type { ParsedQuestion } from '@/types/database'

// ──────────────────────────────────────────────────────────────────────────────
// Helper
// ──────────────────────────────────────────────────────────────────────────────

function makeCSVFile(content: string, name = 'test.csv'): File {
  return new File([content], name, { type: 'text/csv' })
}

// ──────────────────────────────────────────────────────────────────────────────
// Shared valid CSV fixture
// ──────────────────────────────────────────────────────────────────────────────

const VALID_CSV = `question_text,type,label,option_text,is_correct
What is 2+2?,radio,A,3,false
What is 2+2?,radio,B,4,true
What is 2+2?,radio,C,5,false
What is 2+2?,radio,D,6,false
Which are even?,checkbox,A,2,true
Which are even?,checkbox,B,3,false
Which are even?,checkbox,C,4,true
Which are even?,checkbox,D,5,false`

// ──────────────────────────────────────────────────────────────────────────────
// Valid CSV
// ──────────────────────────────────────────────────────────────────────────────

describe('parseQuestionFile — valid CSV', () => {
  let questions: ParsedQuestion[]

  beforeEach(async () => {
    questions = await parseQuestionFile(makeCSVFile(VALID_CSV))
  })

  it('returns exactly 2 ParsedQuestion objects', () => {
    expect(questions).toHaveLength(2)
  })

  describe('first question (radio)', () => {
    it('has type "radio"', () => {
      expect(questions[0].type).toBe('radio')
    })

    it('has 4 options', () => {
      expect(questions[0].options).toHaveLength(4)
    })

    it('has exactly 1 correct option', () => {
      const correct = questions[0].options.filter((o) => o.is_correct)
      expect(correct).toHaveLength(1)
    })

    it('correct option is B (option_text "4")', () => {
      const correct = questions[0].options.find((o) => o.is_correct)
      expect(correct?.label).toBe('B')
      expect(correct?.option_text).toBe('4')
    })
  })

  describe('second question (checkbox)', () => {
    it('has type "checkbox"', () => {
      expect(questions[1].type).toBe('checkbox')
    })

    it('has 4 options', () => {
      expect(questions[1].options).toHaveLength(4)
    })

    it('has exactly 2 correct options', () => {
      const correct = questions[1].options.filter((o) => o.is_correct)
      expect(correct).toHaveLength(2)
    })

    it('correct options are A and C', () => {
      const correctLabels = questions[1].options
        .filter((o) => o.is_correct)
        .map((o) => o.label)
        .sort()
      expect(correctLabels).toEqual(['A', 'C'])
    })
  })
})

// ──────────────────────────────────────────────────────────────────────────────
// is_correct value variants
// ──────────────────────────────────────────────────────────────────────────────

describe('parseQuestionFile — is_correct value normalisation', () => {
  const TRUTHY_VALUES = ['yes', 'YES', '1', 'true', 'TRUE']
  const FALSY_VALUES = ['false', '0', 'no', '']

  /**
   * Build a minimal 2-option radio CSV where option A has the given
   * is_correct value and option B is always false.
   */
  function csvWithIsCorrect(value: string): string {
    return [
      'question_text,type,label,option_text,is_correct',
      `Q1?,radio,A,OptionA,${value}`,
      `Q1?,radio,B,OptionB,false`,
    ].join('\n')
  }

  it.each(TRUTHY_VALUES)(
    'treats "%s" as true',
    async (value) => {
      const questions = await parseQuestionFile(makeCSVFile(csvWithIsCorrect(value)))
      const optA = questions[0].options.find((o) => o.label === 'A')
      expect(optA?.is_correct).toBe(true)
    },
  )

  it.each(FALSY_VALUES)(
    'treats "%s" as false',
    async (value) => {
      // For this CSV option B is the correct one so validation passes
      const csv = [
        'question_text,type,label,option_text,is_correct',
        `Q1?,radio,A,OptionA,${value}`,
        `Q1?,radio,B,OptionB,true`,
      ].join('\n')
      const questions = await parseQuestionFile(makeCSVFile(csv))
      const optA = questions[0].options.find((o) => o.label === 'A')
      expect(optA?.is_correct).toBe(false)
    },
  )
})

// ──────────────────────────────────────────────────────────────────────────────
// Error cases
// ──────────────────────────────────────────────────────────────────────────────

describe('parseQuestionFile — error cases', () => {
  it('throws on an empty file (header only, no data rows)', async () => {
    const csv = 'question_text,type,label,option_text,is_correct\n'
    await expect(parseQuestionFile(makeCSVFile(csv))).rejects.toThrow(
      /no data rows/i,
    )
  })

  it('throws on a missing required column (is_correct absent)', async () => {
    const csv = [
      'question_text,type,label,option_text',
      'What is 2+2?,radio,A,3',
      'What is 2+2?,radio,B,4',
    ].join('\n')
    await expect(parseQuestionFile(makeCSVFile(csv))).rejects.toThrow(
      /missing required column/i,
    )
  })

  it('throws when is_correct column is missing — error mentions the column name', async () => {
    const csv = [
      'question_text,type,label,option_text',
      'What is 2+2?,radio,A,3',
      'What is 2+2?,radio,B,4',
    ].join('\n')
    await expect(parseQuestionFile(makeCSVFile(csv))).rejects.toThrow(
      /is_correct/,
    )
  })

  it('throws on an invalid question type ("shortanswer")', async () => {
    const csv = [
      'question_text,type,label,option_text,is_correct',
      'What colour is the sky?,shortanswer,A,Blue,true',
      'What colour is the sky?,shortanswer,B,Green,false',
    ].join('\n')
    await expect(parseQuestionFile(makeCSVFile(csv))).rejects.toThrow(
      /invalid type/i,
    )
  })

  it('throws when a radio question has 2 correct options', async () => {
    const csv = [
      'question_text,type,label,option_text,is_correct',
      'Pick one?,radio,A,Apple,true',
      'Pick one?,radio,B,Banana,true',
      'Pick one?,radio,C,Cherry,false',
    ].join('\n')
    await expect(parseQuestionFile(makeCSVFile(csv))).rejects.toThrow(
      /exactly 1 correct/i,
    )
  })

  it('throws when a checkbox question has 0 correct options', async () => {
    const csv = [
      'question_text,type,label,option_text,is_correct',
      'Pick any?,checkbox,A,Apple,false',
      'Pick any?,checkbox,B,Banana,false',
      'Pick any?,checkbox,C,Cherry,false',
    ].join('\n')
    await expect(parseQuestionFile(makeCSVFile(csv))).rejects.toThrow(
      /at least 1 correct/i,
    )
  })

  it('throws when a question has only 1 option', async () => {
    const csv = [
      'question_text,type,label,option_text,is_correct',
      'Lonely question?,radio,A,OnlyOption,true',
    ].join('\n')
    await expect(parseQuestionFile(makeCSVFile(csv))).rejects.toThrow(
      /at least 2/i,
    )
  })
})
