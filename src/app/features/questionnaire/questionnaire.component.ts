import { Component, computed, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { DailyAnswer } from '../../core/models/answer.model';
import { QuestionDefinition } from '../../core/models/question.model';
import { COMPLEMENTARY_QUESTIONS, DAILY_QUESTIONS } from './data/questionnaire.config';

type Screen = 'welcome' | 'questions' | 'review' | 'closing' | 'analysis';

interface AnswerDraft {
  value: string | number | null;
  detail: string;
}

@Component({
  selector: 'app-questionnaire',
  standalone: true,
  imports: [FormsModule],
  templateUrl: './questionnaire.component.html',
  styleUrl: './questionnaire.component.scss'
})
export class QuestionnaireComponent {
  readonly Math = Math;
  readonly greeting = (() => {
    const hour = new Date().getHours();
    return hour < 12 ? 'Buenos días' : hour < 20 ? 'Buenas tardes' : 'Buenas noches';
  })();
  readonly todayLabel = new Intl.DateTimeFormat('es-ES', {
    day: 'numeric',
    month: 'long',
    year: 'numeric'
  }).format(new Date());
  readonly screen = signal<Screen>('welcome');
  readonly isTransitioning = signal(false);
  readonly questionTransition = signal(true);
  private questionTransitionTimer?: ReturnType<typeof setTimeout>;
  private transitionTimer?: ReturnType<typeof setTimeout>;
  readonly includeComplementary = signal(false);
  readonly questions = computed(() => [
    ...DAILY_QUESTIONS,
    ...(this.includeComplementary() ? COMPLEMENTARY_QUESTIONS : [])
  ]);
  readonly currentIndex = signal(0);
  readonly editingFromReview = signal(false);
  readonly answers = signal<Record<string, AnswerDraft>>({});
  readonly customEmotions = signal<string[]>([]);
  readonly currentQuestion = computed(() => this.questions()[this.currentIndex()]);
  readonly progress = computed(() => ((this.currentIndex() + 1) / this.questions().length) * 100);
  readonly completedCount = computed(() =>
    this.questions().filter(question => this.hasAnswer(question)).length
  );
  readonly unansweredCount = computed(() => this.questions().length - this.completedCount());
  readonly reviewProgress = computed(() => this.questions().length
    ? (this.completedCount() / this.questions().length) * 100
    : 0
  );
  readonly customEmotion = computed(() => this.answers()['main-emotion']?.detail ?? '');

  constructor() {
    this.restoreCustomEmotions();
    this.restoreDraft();
  }

  start(): void {
    if (this.isTransitioning()) return;
    this.isTransitioning.set(true);
    this.transitionTimer = setTimeout(() => {
      this.screen.set('questions');
      this.isTransitioning.set(false);
    }, 1450);
  }

  openClosing(): void {
    this.screen.set('closing');
  }

  toggleComplementary(value: boolean): void {
    this.includeComplementary.set(value);
  }

  ticks(scale: { min: number; max: number }): number[] {
    return Array.from({ length: scale.max - scale.min + 1 }, (_, index) => scale.min + index);
  }

  optionsFor(question: QuestionDefinition) {
    const defaults = question.options ?? [];
    if (question.id !== 'main-emotion') return defaults;
    return [
      ...defaults,
      ...this.customEmotions().map(emotion => ({ value: `custom:${emotion}`, label: emotion }))
    ];
  }

  answerValue(questionId: string): string | number | null {
    return this.answers()[questionId]?.value ?? null;
  }

  answerDetail(questionId: string): string {
    return this.answers()[questionId]?.detail ?? '';
  }

  setValue(question: QuestionDefinition, value: string | number): void {
    const detail = question.id === 'main-emotion' && value !== 'otra' ? '' : this.answerDetail(question.id);
    this.updateAnswer(question.id, { value, detail });
  }

  setDetail(question: QuestionDefinition, detail: string): void {
    this.updateAnswer(question.id, { value: this.answerValue(question.id), detail });
  }

  isFollowUpVisible(question: QuestionDefinition): boolean {
    if (!question.followUp) return false;
    const value = this.answerValue(question.id);
    return String(value ?? '').toLowerCase() === String(question.followUp.when).toLowerCase()
      || (question.id === 'physical-activity' && (value === 'si' || value === 'algo'));
  }

  next(): void {
    if (this.editingFromReview()) {
      this.returnToReview();
      return;
    }
    this.saveCustomEmotionIfNeeded();
    if (this.currentIndex() < this.questions().length - 1) {
      this.animateQuestionChange(() => {
        this.currentIndex.update(index => index + 1);
        this.saveDraft();
      });
    } else {
      this.screen.set('review');
      this.saveDraft();
    }
  }

  previous(): void {
    if (this.editingFromReview()) {
      this.returnToReview();
      return;
    }
    if (this.currentIndex() > 0) {
      this.animateQuestionChange(() => {
        this.currentIndex.update(index => index - 1);
        this.saveDraft();
      });
    } else {
      this.screen.set('welcome');
    }
  }

  private animateQuestionChange(change: () => void): void {
    if (this.questionTransitionTimer) clearTimeout(this.questionTransitionTimer);

    // Finish the outgoing fade before swapping the question content.
    this.questionTransition.set(false);
    this.questionTransitionTimer = setTimeout(() => {
      change();
      // Let Angular render the new content before starting its slow opacity fade.
      this.questionTransitionTimer = setTimeout(() => {
        this.questionTransition.set(true);
      }, 50);
    }, 520);
  }

  skip(): void {
    this.next();
  }

  editAnswer(index: number): void {
    this.editingFromReview.set(true);
    this.currentIndex.set(index);
    this.questionTransition.set(false);
    this.screen.set('questions');
    this.questionTransitionTimer = setTimeout(() => this.questionTransition.set(true), 40);
  }

  returnToReview(): void {
    this.editingFromReview.set(false);
    this.questionTransition.set(true);
    this.screen.set('review');
    this.saveDraft();
  }

  goToClosing(): void {
    this.screen.set('closing');
  }

  finish(): void {
    if (this.isTransitioning()) return;
    this.isTransitioning.set(true);
    this.transitionTimer = setTimeout(() => {
      const completedAt = new Date().toISOString();
      const answers: DailyAnswer[] = this.questions().map(question => {
        const draft = this.answers()[question.id];
        return {
          questionId: question.id,
          questionVersion: question.version,
          questionText: question.text,
          value: draft?.value ?? null,
          ...(draft?.detail.trim() ? { detail: draft.detail.trim() } : {})
        };
      });
      const review = {
        id: this.getTodayKey(),
        date: this.getTodayKey(),
        status: 'completed',
        answers,
        createdAt: completedAt,
        completedAt
      };
      try {
        localStorage.setItem('luma:last-completed-review', JSON.stringify(review));
        localStorage.removeItem('luma:questionnaire-draft');
      } catch {
        // The completed state remains available in memory if browser storage is unavailable.
      }
      this.screen.set('analysis');
      this.isTransitioning.set(false);
    }, 1450);
  }

  startAnotherReview(): void {
    if (this.transitionTimer) clearTimeout(this.transitionTimer);
    this.isTransitioning.set(false);
    this.answers.set({});
    this.currentIndex.set(0);
    this.includeComplementary.set(false);
    this.editingFromReview.set(false);
    this.screen.set('welcome');
  }

  displayValue(question: QuestionDefinition): string {
    const value = this.answerValue(question.id);
    if (value === null || value === '') return this.answerDetail(question.id).trim() || 'Sin respuesta';
    const option = this.optionsFor(question).find(item => item.value === value);
    const shownValue = option?.label ?? String(value);
    const detail = this.answerDetail(question.id);
    if (question.id === 'main-emotion' && value === 'otra' && detail) return detail;
    return detail ? `${shownValue} · ${detail}` : shownValue;
  }

  hasAnswer(question: QuestionDefinition): boolean {
    const answer = this.answers()[question.id];
    return answer !== undefined && (answer.value !== null && answer.value !== '' || answer.detail.trim().length > 0);
  }

  private updateAnswer(questionId: string, answer: AnswerDraft): void {
    this.answers.update(current => ({ ...current, [questionId]: answer }));
    this.saveDraft();
  }

  private saveDraft(): void {
    try {
      localStorage.setItem('luma:questionnaire-draft', JSON.stringify({
        date: this.getTodayKey(),
        currentIndex: this.currentIndex(),
        includeComplementary: this.includeComplementary(),
        answers: this.answers()
      }));
    } catch {
      // Draft autosave is best-effort until a backend is connected.
    }
  }

  private saveCustomEmotionIfNeeded(): void {
    if (this.currentQuestion()?.id !== 'main-emotion' || this.answerValue('main-emotion') !== 'otra') return;
    const emotion = this.answerDetail('main-emotion').trim();
    if (!emotion || this.customEmotions().some(item => item.toLocaleLowerCase() === emotion.toLocaleLowerCase())) return;
    this.customEmotions.update(items => [...items, emotion]);
    try {
      localStorage.setItem('luma:custom-emotions', JSON.stringify(this.customEmotions()));
    } catch {
      // Custom options remain available for the current session.
    }
  }

  private restoreCustomEmotions(): void {
    try {
      const stored = localStorage.getItem('luma:custom-emotions');
      if (stored) this.customEmotions.set(JSON.parse(stored) as string[]);
    } catch {
      this.customEmotions.set([]);
    }
  }

  private restoreDraft(): void {
    try {
      const raw = localStorage.getItem('luma:questionnaire-draft');
      if (!raw) return;
      const draft = JSON.parse(raw) as {
        date: string;
        currentIndex: number;
        includeComplementary: boolean;
        answers: Record<string, AnswerDraft>;
      };
      if (draft.date !== this.getTodayKey()) return;
      this.includeComplementary.set(draft.includeComplementary);
      this.answers.set(draft.answers ?? {});
      this.currentIndex.set(Math.min(Math.max(draft.currentIndex ?? 0, 0), this.questions().length - 1));
    } catch {
      localStorage.removeItem('luma:questionnaire-draft');
    }
  }

  private getTodayKey(): string {
    const now = new Date();
    const localDate = new Date(now.getTime() - now.getTimezoneOffset() * 60000);
    return localDate.toISOString().slice(0, 10);
  }
}
