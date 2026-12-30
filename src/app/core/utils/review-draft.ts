export const REVIEW_DRAFT_KEY = 'luma:questionnaire-draft';

export interface ReviewDraftAnswer {
  value: string | number | null;
  detail: string;
}

export interface ReviewDraft {
  date: string;
  currentIndex: number;
  answers: Record<string, ReviewDraftAnswer>;
}

export function readReviewDraft(date: string): ReviewDraft | null {
  try {
    const raw = localStorage.getItem(REVIEW_DRAFT_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<ReviewDraft> | null;
    if (!parsed || typeof parsed !== 'object') return null;
    if (parsed.date !== date) return null;
    const answers = parsed.answers && typeof parsed.answers === 'object'
      ? parsed.answers as Record<string, ReviewDraftAnswer>
      : {};
    const currentIndex = typeof parsed.currentIndex === 'number' && Number.isFinite(parsed.currentIndex)
      ? Math.max(0, Math.floor(parsed.currentIndex))
      : 0;
    return { date, currentIndex, answers };
  } catch {
    try { localStorage.removeItem(REVIEW_DRAFT_KEY); } catch { /* Storage unavailable. */ }
    return null;
  }
}

export function hasMeaningfulReviewDraft(draft: ReviewDraft | null): draft is ReviewDraft {
  if (!draft) return false;
  if (draft.currentIndex > 0) return true;
  return Object.values(draft.answers ?? {}).some(answer => {
    if (!answer || typeof answer !== 'object') return false;
    const value = answer.value;
    return (value !== null && value !== undefined && String(value).trim().length > 0)
      || (typeof answer.detail === 'string' && answer.detail.trim().length > 0);
  });
}

export function clearReviewDraft(): void {
  try { localStorage.removeItem(REVIEW_DRAFT_KEY); } catch { /* Storage unavailable. */ }
}
