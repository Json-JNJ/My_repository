/**
 * Pure note-model helpers. Persistent I/O lives in the plugin entry so these
 * rules can be tested without a running Harness.
 */

export const MAX_NOTES = 24
export const MAX_NOTE_TEXT = 600
export const MAX_SOURCE_TEXT = 240

const NOTE_ID = /^n(\d+)$/

export function cleanText(value) {
  return String(value)
    .replace(/[\u0000-\u001f\u007f]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
}

function invalid(message) {
  const error = new TypeError(message)
  error.name = 'NoteValidationError'
  error.code = 'INVALID_NOTE'
  return error
}

/** Coerce persisted or caller-supplied data into the canonical record shape. */
export function normalizeRecord(raw) {
  const input = raw && typeof raw === 'object' && !Array.isArray(raw) ? raw : {}
  const notes = []
  const ids = new Set()
  if (Array.isArray(input.notes)) {
    for (const item of input.notes.slice(-MAX_NOTES)) {
      if (!item || typeof item !== 'object' || typeof item.text !== 'string') continue
      const text = cleanText(item.text)
      if (!text) continue
      let id = typeof item.id === 'string' && NOTE_ID.test(item.id) ? item.id : undefined
      if (!id || ids.has(id)) {
        let next = 1
        while (ids.has(`n${next}`)) next += 1
        id = `n${next}`
      }
      ids.add(id)
      const note = { id, text: text.slice(0, MAX_NOTE_TEXT) }
      if (typeof item.source === 'string' && cleanText(item.source)) note.source = cleanText(item.source).slice(0, MAX_SOURCE_TEXT)
      if (typeof item.savedAt === 'string' && item.savedAt.length <= 40) note.savedAt = item.savedAt
      notes.push(note)
    }
  }
  let maxId = 0
  for (const id of ids) {
    const match = NOTE_ID.exec(id)
    if (match) maxId = Math.max(maxId, Number(match[1]))
  }
  const requestedNext = Number.isInteger(input.nextId) && input.nextId > 0 ? input.nextId : 1
  return { nextId: Math.max(requestedNext, maxId + 1), notes }
}

function validateInput(text, source) {
  const cleanNote = cleanText(text)
  if (!cleanNote) throw invalid('note text is required')
  if (cleanNote.length > MAX_NOTE_TEXT) throw invalid(`note text must be at most ${MAX_NOTE_TEXT} characters`)
  let cleanSource
  if (source !== undefined) {
    if (typeof source !== 'string') throw invalid('note source must be a string')
    cleanSource = cleanText(source)
    if (cleanSource.length > MAX_SOURCE_TEXT) throw invalid(`note source must be at most ${MAX_SOURCE_TEXT} characters`)
  }
  return { text: cleanNote, source: cleanSource || undefined }
}

/**
 * Add a note, or refresh an existing note with identical text. The oldest note
 * is evicted when the per-workspace limit is reached.
 */
export function addNote(raw, input, now = Date.now()) {
  const { text, source } = validateInput(input?.text, input?.source)
  const record = normalizeRecord(raw)
  const savedAt = new Date(now).toISOString()
  let note = record.notes.find(item => item.text === text)
  let deduplicated = false
  let evicted
  if (note) {
    deduplicated = true
    record.notes = record.notes.filter(item => item.id !== note.id)
    const mergedSource = source ?? note.source
    note = { id: note.id, text, ...(mergedSource ? { source: mergedSource } : {}), savedAt }
  } else {
    let idNumber = record.nextId
    while (record.notes.some(item => item.id === `n${idNumber}`)) idNumber += 1
    record.nextId = idNumber + 1
    note = { id: `n${idNumber}`, text, ...(source ? { source } : {}), savedAt }
  }
  record.notes.push(note)
  if (record.notes.length > MAX_NOTES) evicted = record.notes.shift()
  return { record, note, deduplicated, ...(evicted ? { evicted } : {}) }
}

/** Remove a note by id. `removed` is undefined when the id does not exist. */
export function removeNote(raw, id) {
  const record = normalizeRecord(raw)
  const wanted = typeof id === 'string' ? id.trim() : ''
  const index = record.notes.findIndex(item => item.id === wanted)
  if (index < 0) return { record, removed: undefined }
  const [removed] = record.notes.splice(index, 1)
  return { record, removed }
}
