import { Component, DestroyRef, ElementRef, HostListener, computed, inject, signal } from '@angular/core';
import { ActivatedRoute, Router } from '@angular/router';
import { FormsModule } from '@angular/forms';
import { DailyAnswer } from '../../core/models/answer.model';
import { getActiveReviewDateKey } from '../../core/utils/review-date';
import { getGreeting } from '../../core/utils/greeting';
import { REVIEW_DRAFT_KEY, clearReviewDraft, hasMeaningfulReviewDraft, readReviewDraft } from '../../core/utils/review-draft';
import {
  DailyReviewApiService,
  AnalysisContent,
  AnalysisStatus,
  ExistingDailyReview
} from '../../core/services/daily-review-api.service';
import { QuestionDefinition, ReviewScreenDefinition } from '../../core/models/question.model';
import { DAILY_QUESTIONS, DAILY_SCREENS } from './data/questionnaire.config';
import { AutoResizeDirective } from './auto-resize.directive';

type Screen = 'checking' | 'welcome' | 'questions' | 'review' | 'closing' | 'analysis';

interface ScreenView extends ReviewScreenDefinition {
  questions: QuestionDefinition[];
}

interface AnswerDraft {
  value: string | number | null;
  detail: string;
}

@Component({
  selector: 'app-questionnaire',
  standalone: true,
  imports: [FormsModule, AutoResizeDirective],
  templateUrl: './questionnaire.component.html',
  styleUrl: './questionnaire.component.scss'
})
export class QuestionnaireComponent {
  readonly Math = Math;
  readonly greeting = getGreeting();
  get todayLabel(): string {
    return new Intl.DateTimeFormat('es-ES', {
      day: 'numeric',
      month: 'long',
      year: 'numeric',
      timeZone: 'Europe/Madrid'
    }).format(new Date(`${getActiveReviewDateKey()}T12:00:00+01:00`));
  }
  readonly screen = signal<Screen>('checking');
  readonly resumedDraft = signal(false);
  readonly isTransitioning = signal(false);
  readonly isWelcomeAnimating = signal(false);
  readonly questionTransition = signal(true);
  private questionTransitionTimer?: ReturnType<typeof setTimeout>;
  private transitionTimer?: ReturnType<typeof setTimeout>;
  readonly questions = computed(() => DAILY_QUESTIONS);
  readonly screens = computed<ScreenView[]>(() => DAILY_SCREENS.map(screen => ({
    ...screen,
    questions: screen.questionIds
      .map(id => DAILY_QUESTIONS.find(question => question.id === id))
      .filter((question): question is QuestionDefinition => !!question)
  })));
  readonly currentIndex = signal(0);
  readonly editingFromReview = signal(false);
  readonly answers = signal<Record<string, AnswerDraft>>({});
  readonly customEmotions = signal<string[]>([]);
  readonly currentScreen = computed(() => this.screens()[this.currentIndex()]);
  readonly currentQuestion = computed(() => this.currentScreen()?.questions[0]);
  private static readonly TRANSITION_MS = 640;
  readonly progress = computed(() => ((this.currentIndex() + 1) / Math.max(this.screens().length, 1)) * 100);
  readonly progressLabel = computed(() => `${this.currentIndex() + 1} de ${this.screens().length}`);
  readonly completedCount = computed(() =>
    this.questions().filter(question => this.hasAnswer(question)).length
  );
  readonly unansweredCount = computed(() => this.questions().length - this.completedCount());
  readonly reviewProgress = computed(() => this.questions().length
    ? (this.completedCount() / this.questions().length) * 100
    : 0
  );
  readonly customEmotion = computed(() => this.answers()['main-emotion']?.detail ?? '');
  readonly maxEmotions = 3;
  readonly selectedEmotions = computed(() => this.parseEmotionValues(this.answers()['main-emotion']?.value));
  readonly analysisStatus = signal<AnalysisStatus | 'idle' | 'saving'>('idle');
  readonly analysisContent = signal<AnalysisContent | null>(null);
  readonly analysisMessage = signal('');
  readonly existingReviewNotice = signal(false);
  readonly historicalAnalysisId = signal<string | null>(null);
  readonly isRegeneratingAnalysis = signal(false);
  private activeReviewDate: string | null = null;
  private draftRestored = false;
  private checkFailed = false;
  private readonly initialCheck: Promise<ExistingDailyReview | null>;
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);
  private readonly destroyRef = inject(DestroyRef);

  constructor(private readonly reviewApi: DailyReviewApiService, private readonly router: Router, private readonly route: ActivatedRoute) {
    void this.loadCustomEmotions();
    this.restoreDraft();
    const analysisId = this.route.snapshot.queryParamMap.get('analysisId');
    if (analysisId) {
      this.initialCheck = Promise.resolve(null);
      void this.openHistoricalAnalysis(analysisId);
    } else {
      this.initialCheck = this.initializeReview();
    }
    this.syncMobileViewport();
  }

  private async initializeReview(): Promise<ExistingDailyReview | null> {
    try {
      const existing = await this.reviewApi.getTodayReview(getActiveReviewDateKey());
      if (existing) {
        this.showExistingReview(existing);
        return existing;
      }
      if (this.draftRestored) {
        this.resumedDraft.set(true);
        this.screen.set('questions');
      } else {
        this.screen.set('welcome');
      }
      return null;
    } catch {
      this.checkFailed = true;
      this.isTransitioning.set(false);
      this.analysisStatus.set('error');
      this.analysisMessage.set('No hemos podido comprobar si ya existe una revisión de hoy. Comprueba tu conexión e inténtalo de nuevo.');
      this.screen.set('analysis');
      return null;
    }
  }

  private showExistingReview(existing: ExistingDailyReview): void {
    this.activeReviewDate = getActiveReviewDateKey();
    clearReviewDraft();
    this.existingReviewNotice.set(true);
    this.analysisStatus.set('pending');
    this.analysisContent.set(null);
    this.analysisMessage.set('');
    this.screen.set('analysis');
    void this.waitForAnalysis(existing.analysisId);
  }

  private syncMobileViewport(): void {
    if (typeof window === 'undefined' || !window.visualViewport) return;
    const viewport = window.visualViewport;
    const host = this.host.nativeElement;
    const sync = () => {
      host.style.setProperty('--luma-viewport-height', `${Math.round(viewport.height)}px`);
      host.style.setProperty('--luma-viewport-offset', `${Math.round(viewport.offsetTop)}px`);
    };
    sync();
    viewport.addEventListener('resize', sync);
    viewport.addEventListener('scroll', sync);
    this.destroyRef.onDestroy(() => {
      viewport.removeEventListener('resize', sync);
      viewport.removeEventListener('scroll', sync);
      host.style.removeProperty('--luma-viewport-height');
      host.style.removeProperty('--luma-viewport-offset');
    });
  }

  private async openHistoricalAnalysis(analysisId: string): Promise<void> {
    this.historicalAnalysisId.set(analysisId);
    this.screen.set('analysis');
    this.analysisStatus.set('saving');
    this.analysisMessage.set('Cargando tu reflexión…');
    try {
      const analysis = await this.reviewApi.getAnalysis(analysisId);
      this.analysisStatus.set(analysis.status);
      this.analysisContent.set(analysis.content);
      if (analysis.status === 'insufficient_data') this.analysisMessage.set('Ese día no había suficientes respuestas para elaborar una reflexión.');
      else if (analysis.status === 'error') this.analysisMessage.set('No se pudo generar la reflexión de ese día.');
    } catch {
      this.analysisStatus.set('error');
      this.analysisMessage.set('No hemos podido cargar esa reflexión. Comprueba tu conexión e inténtalo de nuevo.');
    }
  }

  async regenerateHistoricalAnalysis(): Promise<void> {
    const analysisId = this.historicalAnalysisId();
    if (!analysisId || this.isRegeneratingAnalysis()) return;

    this.isRegeneratingAnalysis.set(true);
    this.analysisStatus.set('pending');
    this.analysisContent.set(null);
    this.analysisMessage.set('Estamos preparando una nueva reflexión a partir de las respuestas que guardaste.');
    try {
      await this.reviewApi.regenerateAnalysis(analysisId);
      await this.waitForAnalysis(analysisId);
    } catch (error) {
      this.analysisStatus.set('error');
      this.analysisMessage.set(
        error instanceof Error
          ? 'No se ha podido iniciar la regeneración. Inténtalo de nuevo dentro de un momento.'
          : 'No se ha podido iniciar la regeneración. Comprueba tu conexión e inténtalo de nuevo.'
      );
    } finally {
      this.isRegeneratingAnalysis.set(false);
    }
  }

  private async ensureOrbReady(): Promise<void> {
    const image = new Image();
    image.src = '/assets/brand/luma-orb.webp';

    if (typeof image.decode !== 'function') {
      return;
    }

    try {
      await image.decode();
    } catch {
      // If decoding fails, continue with the image already rendered by the browser.
    }
  }

  async start(): Promise<void> {
    if (this.isTransitioning()) return;
    this.isTransitioning.set(true);

    try {
      // Keep the review date stable for the whole questionnaire, even if it crosses 06:00.
      if (!this.activeReviewDate) this.activeReviewDate = getActiveReviewDateKey();
      const existing = await this.initialCheck;
      if (this.checkFailed) {
        this.isTransitioning.set(false);
        return;
      }
      if (existing) {
        this.isTransitioning.set(false);
        return;
      }
      this.analysisMessage.set('');
      this.existingReviewNotice.set(false);

      // Wait until the orb image is ready before starting the visual zoom.
      await this.ensureOrbReady();

      this.isWelcomeAnimating.set(true);
      this.transitionTimer = setTimeout(() => {
        this.screen.set('questions');
        this.isWelcomeAnimating.set(false);
        this.isTransitioning.set(false);
      }, QuestionnaireComponent.TRANSITION_MS);
    } catch {
      this.isWelcomeAnimating.set(false);
      this.isTransitioning.set(false);
      this.checkFailed = true;
      this.analysisStatus.set('error');
      this.analysisMessage.set('No hemos podido comprobar si ya existe una revisión de hoy. Comprueba tu conexión e inténtalo de nuevo.');
      this.screen.set('analysis');
    }
  }

  openClosing(): void {
    this.screen.set('closing');
  }

  ticks(scale: { min: number; max: number }): number[] {
    return Array.from({ length: scale.max - scale.min + 1 }, (_, index) => scale.min + index);
  }

  /** Obtiene si la pregunta actual tiene un valor seleccionado */
  hasValue(questionId: string): boolean {
    return this.answerValue(questionId) !== null;
  }

  optionsFor(question: QuestionDefinition) {
    const defaults = question.options ?? [];
    if (question.id !== 'main-emotion') return defaults;
    const otherOption = defaults.find(option => option.value === 'otra');
    const emotionOptions = defaults.filter(option => option.value !== 'otra');
    return [
      ...emotionOptions,
      ...this.customEmotions().map(emotion => ({ value: `custom:${emotion}`, label: emotion })),
      ...(otherOption ? [otherOption] : [])
    ];
  }

  answerValue(questionId: string): string | number | null {
    return this.answers()[questionId]?.value ?? null;
  }

  answerDetail(questionId: string): string {
    return this.answers()[questionId]?.detail ?? '';
  }

  setValue(question: QuestionDefinition, value: string | number): void {
    if (question.id === 'main-emotion') {
      const emotion = String(value ?? '');
      this.updateAnswer(question.id, {
        value: emotion || null,
        detail: emotion === 'otra' ? this.answerDetail(question.id) : ''
      });
      return;
    }
    const detail = this.answerDetail(question.id);
    this.updateAnswer(question.id, { value, detail });
  }

  toggleEmotion(question: QuestionDefinition, value: string): void {
    const current = this.emotionValues();
    let next: string[];
    if (current.includes(value)) {
      next = current.filter(item => item !== value);
    } else {
      if (current.length >= this.maxEmotions) return;
      next = [...current, value];
    }
    this.updateAnswer(question.id, {
      value: next.length ? next.join(', ') : null,
      detail: next.includes('otra') ? this.answerDetail(question.id) : ''
    });
  }

  isEmotionSelected(value: string): boolean {
    return this.emotionValues().includes(value);
  }

  isEmotionDisabled(value: string): boolean {
    return !this.isEmotionSelected(value) && this.emotionValues().length >= this.maxEmotions;
  }

  private parseEmotionValues(value: string | number | null | undefined): string[] {
    // shortcut: emotions stay a comma-separated string for backend/AI compatibility; switch to an array if custom names may contain commas.
    if (typeof value !== 'string' || !value.trim()) return [];
    return value.split(',').map(item => item.trim()).filter(Boolean);
  }

  private emotionValues(): string[] {
    return this.parseEmotionValues(this.answerValue('main-emotion'));
  }

  setDetail(question: QuestionDefinition, detail: string): void {
    this.updateAnswer(question.id, { value: this.answerValue(question.id), detail });
  }

  isFollowUpVisible(question: QuestionDefinition): boolean {
    if (!question.followUp) return false;
    if (question.id === 'main-emotion') {
      return this.emotionValues().includes('otra');
    }
    const value = this.answerValue(question.id);
    return String(value ?? '').toLowerCase() === String(question.followUp.when).toLowerCase()
      || (question.id === 'physical-activity' && (value === 'si' || value === 'algo'));
  }

  next(): void {
    if (this.editingFromReview()) {
      this.returnToReview();
      return;
    }
    this.resumedDraft.set(false);
    void this.saveCustomEmotionIfNeeded();
    if (this.currentIndex() < this.screens().length - 1) {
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
    this.resumedDraft.set(false);
    if (this.currentIndex() > 0) {
      this.animateQuestionChange(() => {
        this.currentIndex.update(index => index - 1);
        this.saveDraft();
      });
    } else {
      this.exit();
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
    }, 420);
  }

  skip(): void {
    this.next();
  }

  exit(): void {
    if (this.screen() === 'questions' || this.screen() === 'review' || this.screen() === 'closing') {
      this.saveDraft();
    }
    void this.router.navigateByUrl('/');
  }

  @HostListener('document:keydown', ['$event'])
  onDocumentKeydown(event: KeyboardEvent): void {
    if (event.key !== 'Escape') return;
    event.preventDefault();
    this.exit();
  }

  editAnswer(index: number): void {
    this.editingFromReview.set(true);
    this.currentIndex.set(Math.min(Math.max(index, 0), this.screens().length - 1));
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
    this.analysisStatus.set('saving');
    this.existingReviewNotice.set(false);
    this.analysisContent.set(null);
    this.analysisMessage.set('');
    this.transitionTimer = setTimeout(async () => {
      const completedAt = new Date().toISOString();
      const reviewDate = this.activeReviewDate ?? getActiveReviewDateKey();
      const questions = this.questions();
      const answers: DailyAnswer[] = questions.map(question => {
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
        id: reviewDate,
        date: reviewDate,
        status: 'completed',
        answers,
        createdAt: completedAt,
        completedAt
      };
      this.screen.set('analysis');
      try {
        const saved = await this.reviewApi.completeReview(
          reviewDate,
          answers.map((answer, index) => ({
            ...answer,
            questionType: questions[index].type,
            section: questions[index].section
          }))
        );
        try {
          localStorage.setItem('luma:last-completed-review', JSON.stringify(review));
        } catch {
          // The server remains the source of truth for completed reviews.
        }
        clearReviewDraft();
        await this.waitForAnalysis(saved.analysisId);
      } catch {
        this.analysisStatus.set('error');
        this.analysisMessage.set('No se ha podido guardar la revisión o iniciar el análisis. Comprueba tu conexión e inténtalo de nuevo.');
      } finally {
        this.isTransitioning.set(false);
      }
    }, QuestionnaireComponent.TRANSITION_MS);
  }

  private async waitForAnalysis(analysisId: string): Promise<void> {
    for (let attempt = 0; attempt < 30; attempt++) {
      try {
        const analysis = await this.reviewApi.getAnalysis(analysisId);
        this.analysisStatus.set(analysis.status);
        if (analysis.status === 'completed') {
          this.analysisContent.set(analysis.content);
          return;
        }
        if (analysis.status === 'insufficient_data') {
          this.analysisMessage.set('Hoy has dejado pocas respuestas para elaborar una reflexión con fundamento. La revisión sí se ha guardado.');
          return;
        }
        if (analysis.status === 'error') {
          this.analysisMessage.set('La revisión se ha guardado, pero no se ha podido generar el análisis.');
          return;
        }
      } catch {
        this.analysisStatus.set('error');
        this.analysisMessage.set('No hemos podido cargar tu reflexión ahora mismo. Tu revisión sigue guardada.');
        return;
      }
      await new Promise(resolve => setTimeout(resolve, 2000));
    }
    this.analysisStatus.set('pending');
    this.analysisMessage.set('La revisión está guardada. El análisis sigue preparándose; vuelve a esta pantalla dentro de un momento.');
  }

  startAnotherReview(): void {
    if (this.transitionTimer) clearTimeout(this.transitionTimer);
    this.isTransitioning.set(false);
    this.answers.set({});
    this.currentIndex.set(0);
    this.editingFromReview.set(false);
    this.existingReviewNotice.set(false);
    this.activeReviewDate = null;
    this.analysisStatus.set('idle');
    this.analysisContent.set(null);
    this.analysisMessage.set('');
    void this.router.navigateByUrl('/');
  }

  displayValue(question: QuestionDefinition): string {
    const value = this.answerValue(question.id);
    if (value === null || value === '') return this.answerDetail(question.id).trim() || 'Sin respuesta';
    if (question.id === 'main-emotion') {
      const tokens = this.emotionValues();
      if (!tokens.length) return this.answerDetail(question.id).trim() || 'Sin respuesta';
      const options = this.optionsFor(question);
      return tokens.map(token => {
        if (token === 'otra') return this.answerDetail(question.id).trim() || 'Otra';
        const option = options.find(item => item.value === token);
        if (option) return option.label;
        return token.startsWith('custom:') ? token.slice('custom:'.length) : token;
      }).join(', ');
    }
    const option = this.optionsFor(question).find(item => item.value === value);
    const yesNo = question.type === 'yes-no' ? ({ si: 'Sí', no: 'No' } as Record<string, string>) : undefined;
    const shownValue = option?.label ?? yesNo?.[String(value)] ?? String(value);
    const detail = this.answerDetail(question.id);
    return detail ? `${shownValue} · ${detail}` : shownValue;
  }

  hasAnswer(question: QuestionDefinition): boolean {
    const answer = this.answers()[question.id];
    return answer !== undefined && (answer.value !== null && answer.value !== '' || answer.detail.trim().length > 0);
  }

  screenHasAnswer(screen: ScreenView): boolean {
    return screen.questions.some(question => this.hasAnswer(question));
  }

  private updateAnswer(questionId: string, answer: AnswerDraft): void {
    this.answers.update(current => ({ ...current, [questionId]: answer }));
    this.saveDraft();
  }

  private saveDraft(): void {
    const draft = {
      date: this.activeReviewDate ?? getActiveReviewDateKey(),
      currentIndex: this.currentIndex(),
      answers: this.answers()
    };
    if (!hasMeaningfulReviewDraft(draft)) {
      clearReviewDraft();
      return;
    }
    try {
      localStorage.setItem(REVIEW_DRAFT_KEY, JSON.stringify(draft));
    } catch {
      // Draft autosave is best-effort until a backend is connected.
    }
  }

  private async saveCustomEmotionIfNeeded(): Promise<void> {
    if (!this.currentScreen()?.questionIds.includes('main-emotion') || !this.emotionValues().includes('otra')) return;
    const emotion = this.answerDetail('main-emotion').trim();
    if (!emotion || this.customEmotions().some(item => item.toLocaleLowerCase() === emotion.toLocaleLowerCase())) return;
    const updated = [...this.customEmotions(), emotion];
    this.customEmotions.set(updated);
    try { localStorage.setItem('luma:custom-emotions', JSON.stringify(updated)); } catch { /* Best effort fallback. */ }
    try {
      const saved = await this.reviewApi.saveCustomEmotions(updated);
      this.customEmotions.set(saved.customEmotions);
      localStorage.setItem('luma:custom-emotions', JSON.stringify(saved.customEmotions));
    } catch {
      try { localStorage.setItem('luma:custom-emotions', JSON.stringify(updated)); } catch { /* Best effort fallback. */ }
    }
  }

  private async loadCustomEmotions(): Promise<void> {
    let legacy: string[] = [];
    try {
      const stored = localStorage.getItem('luma:custom-emotions');
      const parsed: unknown = stored ? JSON.parse(stored) : [];
      if (Array.isArray(parsed)) {
        legacy = parsed.filter((item): item is string => typeof item === 'string' && !!item.trim()).map(item => item.trim());
      }
    } catch {
      legacy = [];
    }

    try {
      const remote = await this.reviewApi.getCustomEmotions();
      const merged: string[] = [];
      const seen = new Set<string>();
      for (const item of [...remote.customEmotions, ...legacy, 'Pereza', 'Satisfacción']) {
        const emotion = item.trim();
        const key = emotion.toLocaleLowerCase();
        if (emotion && !seen.has(key)) {
          seen.add(key);
          merged.push(emotion);
        }
      }
      const changed = JSON.stringify(merged) !== JSON.stringify(remote.customEmotions);
      if (changed) {
        const saved = await this.reviewApi.saveCustomEmotions(merged);
        this.customEmotions.set(saved.customEmotions);
        localStorage.setItem('luma:custom-emotions', JSON.stringify(saved.customEmotions));
      } else {
        this.customEmotions.set(remote.customEmotions);
      }
      localStorage.removeItem('luma:custom-emotions');
    } catch {
      this.customEmotions.set(legacy);
    }
  }

  private restoreDraft(): void {
    const draft = readReviewDraft(getActiveReviewDateKey());
    if (!draft) return;
    if (!hasMeaningfulReviewDraft(draft)) {
      clearReviewDraft();
      return;
    }
    this.activeReviewDate = draft.date;
    this.answers.set(draft.answers);
    this.currentIndex.set(Math.min(Math.max(draft.currentIndex, 0), this.screens().length - 1));
    this.draftRestored = true;
  }

}
