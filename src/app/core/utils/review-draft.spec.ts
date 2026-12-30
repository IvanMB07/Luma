import { clearReviewDraft, hasMeaningfulReviewDraft, readReviewDraft, REVIEW_DRAFT_KEY } from './review-draft';

describe('review-draft', () => {
  beforeEach(() => localStorage.clear());

  it('reads only a same-day, meaningful draft', () => {
    localStorage.setItem(REVIEW_DRAFT_KEY, JSON.stringify({
      date: '2026-12-30',
      currentIndex: 0,
      answers: { 'day-rating': { value: null, detail: '' } }
    }));
    expect(hasMeaningfulReviewDraft(readReviewDraft('2026-12-30'))).toBe(false);
    expect(readReviewDraft('2026-12-29')).toBeNull();

    localStorage.setItem(REVIEW_DRAFT_KEY, JSON.stringify({
      date: '2026-12-30',
      currentIndex: 2,
      answers: { 'day-rating': { value: 7, detail: '' } }
    }));
    const draft = readReviewDraft('2026-12-30');
    expect(hasMeaningfulReviewDraft(draft)).toBe(true);
    expect(draft?.currentIndex).toBe(2);
    expect(draft?.answers['day-rating'].value).toBe(7);
  });

  it('clears broken storage and removes a draft explicitly', () => {
    localStorage.setItem(REVIEW_DRAFT_KEY, '{broken');
    expect(readReviewDraft('2026-12-30')).toBeNull();
    expect(localStorage.getItem(REVIEW_DRAFT_KEY)).toBeNull();

    localStorage.setItem(REVIEW_DRAFT_KEY, '{}');
    clearReviewDraft();
    expect(localStorage.getItem(REVIEW_DRAFT_KEY)).toBeNull();
  });
});
