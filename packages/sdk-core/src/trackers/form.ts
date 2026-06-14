import type { FormEvent } from '../types'

const SENSITIVE_TYPES = new Set(['password', 'credit-card', 'ssn', 'creditcard'])
const SENSITIVE_NAMES = /password|passwd|secret|token|ssn|cvv|cvc|card/i

function isSensitiveField(input: HTMLInputElement): boolean {
  return (
    SENSITIVE_TYPES.has(input.type) ||
    SENSITIVE_NAMES.test(input.name) ||
    SENSITIVE_NAMES.test(input.id)
  )
}

function getFormId(form: HTMLFormElement): string {
  return form.id || form.getAttribute('name') || form.action?.split('/').pop() || 'unknown'
}

export function createFormTracker(
  sessionId: string,
  websiteId: string,
  onEvent: (event: FormEvent) => void
): () => void {
  const startedForms = new Set<HTMLFormElement>()
  const formStartTimes = new WeakMap<HTMLFormElement, number>()

  const onFocus = (e: FocusEvent): void => {
    const input = e.target as HTMLInputElement
    if (!input || !('form' in input) || !input.form) return
    const form = input.form

    if (!startedForms.has(form)) {
      startedForms.add(form)
      formStartTimes.set(form, Date.now())

      onEvent({
        type: 'form_start',
        sessionId,
        websiteId,
        timestamp: Date.now(),
        url: window.location.href,
        referrer: document.referrer,
        properties: {
          formId: getFormId(form),
          totalFields: form.querySelectorAll('input, textarea, select').length,
        },
      })
    }
  }

  const onBlur = (e: FocusEvent): void => {
    const input = e.target as HTMLInputElement
    if (!input || !('form' in input) || !input.form || isSensitiveField(input)) return

    const fields = Array.from(input.form.querySelectorAll('input, textarea, select'))
    const fieldIndex = fields.indexOf(input)

    onEvent({
      type: 'form_field_blur',
      sessionId,
      websiteId,
      timestamp: Date.now(),
      url: window.location.href,
      referrer: document.referrer,
      properties: {
        formId: getFormId(input.form),
        fieldName: input.name || input.id || `field_${fieldIndex}`,
        fieldIndex,
        totalFields: fields.length,
      },
    })
  }

  const onSubmit = (e: SubmitEvent): void => {
    const form = e.target as HTMLFormElement
    if (!form) return
    const startTime = formStartTimes.get(form) ?? Date.now()
    const fields = form.querySelectorAll('input, textarea, select')

    onEvent({
      type: 'form_submit',
      sessionId,
      websiteId,
      timestamp: Date.now(),
      url: window.location.href,
      referrer: document.referrer,
      properties: {
        formId: getFormId(form),
        totalFields: fields.length,
        timeSpentMs: Date.now() - startTime,
      },
    })

    startedForms.delete(form)
    formStartTimes.delete(form)
  }

  document.addEventListener('focusin', onFocus, { passive: true })
  document.addEventListener('focusout', onBlur, { passive: true })
  document.addEventListener('submit', onSubmit, { passive: true })

  return () => {
    document.removeEventListener('focusin', onFocus)
    document.removeEventListener('focusout', onBlur)
    document.removeEventListener('submit', onSubmit)
  }
}
