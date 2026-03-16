import Papa from 'papaparse'
import * as XLSX from 'xlsx'

export interface ParsedQuestion {
  question_text: string
  type: 'radio' | 'checkbox'
  options: Array<{
    label: string       // A, B, C, D
    option_text: string
    is_correct: boolean
  }>
}

// Raw row shape coming from the parsed file
interface RawRow {
  question_text: string
  type: string
  label: string
  option_text: string
  is_correct: string
}

const REQUIRED_COLUMNS: Array<keyof RawRow> = [
  'question_text',
  'type',
  'label',
  'option_text',
  'is_correct',
]

function normalizeIsCorrect(value: string): boolean {
  return ['true', '1', 'yes'].includes(value.trim().toLowerCase())
}

function validateAndBuild(rows: RawRow[]): ParsedQuestion[] {
  if (rows.length === 0) {
    throw new Error('File is empty: no data rows found after the header.')
  }

  // Validate required columns using the first row
  const firstRow = rows[0]
  const presentKeys = Object.keys(firstRow)
  for (const col of REQUIRED_COLUMNS) {
    if (!presentKeys.includes(col)) {
      throw new Error(
        `Missing required column: "${col}". Required columns are: ${REQUIRED_COLUMNS.join(', ')}.`
      )
    }
  }

  // Group consecutive rows by question_text
  const groups: RawRow[][] = []
  let currentGroup: RawRow[] = []
  let currentText: string | null = null

  for (const row of rows) {
    const text = row.question_text?.trim()
    if (text !== currentText) {
      if (currentGroup.length > 0) {
        groups.push(currentGroup)
      }
      currentGroup = [row]
      currentText = text
    } else {
      currentGroup.push(row)
    }
  }
  if (currentGroup.length > 0) {
    groups.push(currentGroup)
  }

  const questions: ParsedQuestion[] = []

  for (const group of groups) {
    const firstOptionRow = group[0]
    const questionText = firstOptionRow.question_text?.trim()
    const rawType = firstOptionRow.type?.trim().toLowerCase()

    if (rawType !== 'radio' && rawType !== 'checkbox') {
      throw new Error(
        `Invalid type "${firstOptionRow.type}" for question "${questionText}". ` +
          `Allowed values are "radio" or "checkbox".`
      )
    }

    const type = rawType as 'radio' | 'checkbox'

    if (group.length < 2) {
      throw new Error(
        `Question "${questionText}" has fewer than 2 options (found ${group.length}).`
      )
    }

    const options = group.map((row) => ({
      label: row.label?.trim(),
      option_text: row.option_text?.trim(),
      is_correct: normalizeIsCorrect(row.is_correct ?? ''),
    }))

    const correctCount = options.filter((o) => o.is_correct).length

    if (type === 'radio' && correctCount > 1) {
      throw new Error(
        `Radio question "${questionText}" has ${correctCount} correct options. ` +
          `Radio questions must have exactly one correct option.`
      )
    }

    if (type === 'checkbox' && correctCount === 0) {
      throw new Error(
        `Checkbox question "${questionText}" has no correct options. ` +
          `Checkbox questions must have at least one correct option.`
      )
    }

    questions.push({ question_text: questionText, type, options })
  }

  return questions
}

/**
 * Parses a CSV or Excel file into an array of ParsedQuestion objects.
 *
 * Expected columns: question_text, type, label, option_text, is_correct
 * Each row represents one option; rows with the same consecutive question_text
 * are grouped into a single question.
 *
 * @throws Error with a descriptive message for any validation failure
 */
export async function parseQuestionFile(file: File): Promise<ParsedQuestion[]> {
  const extension = file.name.split('.').pop()?.toLowerCase()

  let rows: RawRow[]

  if (extension === 'csv') {
    const text = await file.text()
    const result = Papa.parse<RawRow>(text, {
      header: true,
      skipEmptyLines: true,
    })
    rows = result.data
  } else if (extension === 'xlsx' || extension === 'xls') {
    const arrayBuffer = await file.arrayBuffer()
    const workbook = XLSX.read(arrayBuffer, { type: 'array' })
    const firstSheetName = workbook.SheetNames[0]
    const worksheet = workbook.Sheets[firstSheetName]
    rows = XLSX.utils.sheet_to_json<RawRow>(worksheet, { defval: '' })
  } else {
    throw new Error(
      `Unsupported file type ".${extension}". Please upload a .csv, .xlsx, or .xls file.`
    )
  }

  return validateAndBuild(rows)
}
