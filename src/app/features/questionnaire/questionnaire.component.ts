import { Component, DestroyRef, ElementRef, computed, inject, signal } from '@angular/core';
import { ActivatedRoute, Router } from '@angular/router';
import { FormsModule } from '@angular/forms';
import { DailyAnswer } from '../../core/models/answer.model';
import { getActiveReviewDateKey } from '../../core/utils/review-date';
import { getGreeting } from '../../core/utils/greeting';
import { DailyReviewApiService, AnalysisContent, AnalysisStatus } from '../../core/services/daily-review-api.service';
import { QuestionDefinition, ReviewScreenDefinition } from '../../core/models/question.model';
import { DAILY_QUESTIONS, DAILY_SCREENS } from './data/questionnaire.config';
import { AutoResizeDirective } from './auto-resize.directive';

type Screen = 'welcome' | 'questions' | 'review' | 'closing' | 'analysis';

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
  readonly screen = signal<Screen>('welcome');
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
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);
  private readonly destroyRef = inject(DestroyRef);

  constructor(private readonly reviewApi: DailyReviewApiService, private readonly router: Router, private readonly route: ActivatedRoute) {
    void this.loadCustomEmotions();
    this.restoreDraft();
    const analysisId = this.route.snapshot.queryParamMap.get('analysisId');
    if (analysisId) void this.openHistoricalAnalysis(analysisId);
    this.syncMobileViewport();
  }

  private syncMobileViewport(): void {
    if (typeof window === 'undefined' || !window.visualViewport) return;
    const viewport = window.visualViewport;
    const host = this.host.nativeElement;
    const sync = () => host.style.setProperty('--luma-viewport-height', `${Math.round(viewport.height)}px`);
    sync();
    viewport.addEventListener('resize', sync);
    this.destroyRef.onDestroy(() => {
      viewport.removeEventListener('resize', sync);
      host.style.removeProperty('--luma-viewport-height');
    });
  }

  private async openHistoricalAnalysis(analysisId: string): Promise<void> {
    this.historicalAnalysisId.set(analysisId);
    this.screen.set('analysis');
    this.analysisStatus.set('saving');
    this.analysisMessage.set('Cargando la reflexión que guardaste aquel día…');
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
    this.analysisMessage.set('');
    this.existingReviewNotice.set(false);

    try {
      // Keep the review date stable for the whole questionnaire, even if it crosses 06:00.
      this.activeReviewDate = getActiveReviewDateKey();
      const existing = await this.reviewApi.getTodayReview(this.activeReviewDate);
      if (existing) {
        this.analysisStatus.set('pending');
        this.analysisContent.set(null);
        this.existingReviewNotice.set(true);
        this.analysisMessage.set('Ya has completado la revisión de hoy. Solo puedes guardar una revisión al día; aquí puedes consultar el análisis de la que ya hiciste.');
        this.screen.set('analysis');
        await this.waitForAnalysis(existing.analysisId);
        this.isTransitioning.set(false);
        return;
      }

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

  /** Obtiene el entero más cercano al clic en la pista */
  getNearestValue(event: MouseEvent, scale: { min: number; max: number }): number {
    const slider = event.currentTarget as HTMLElement;
    const rect = slider.getBoundingClientRect();
    const clickX = event.clientX - rect.left;
    const trackWidth = rect.width || 1;
    const ratio = Math.max(0, Math.min(1, clickX / trackWidth));
    // Mapea 0-1 al rango min-max, redondeando al entero más cercano
    return Math.round(ratio * (scale.max - scale.min) + scale.min);
  }

  /** Navegación de teclado para el slider */
  onSliderKeydown(event: KeyboardEvent): void {
    const questionId = this.dragQuestionId || this.getFocusedQuestionId();
    if (!questionId) return;

    const question = this.currentScreen()?.questions.find(q => q.id === questionId);
    const scale = question?.scale;
    if (!scale) return;

    const rawValue = this.answerValue(questionId);
    let currentValue = rawValue === '' || rawValue === null ? null : rawValue as number;
    if (event.key === 'Home' || event.key === 'End') {
      this.setValueById(questionId, event.key === 'Home' ? scale.min : scale.max);
      event.preventDefault();
      return;
    }
    // Si no hay valor seleccionado, empezar desde el extremo según la dirección
    // o desde 5 si no hay dirección clara todavía
    if (currentValue === null) {
      // Sin selección previa: la primera flecha entra por el extremo indicado.
      if (event.key === 'ArrowRight' || event.key === 'ArrowUp') {
        this.setValueById(questionId, scale.min);
        event.preventDefault();
        return;
      }
      if (event.key === 'ArrowLeft' || event.key === 'ArrowDown') {
        this.setValueById(questionId, scale.max);
        event.preventDefault();
        return;
      }
      return;
    }

    let newValue: number;
    const step = event.key === 'ArrowRight' || event.key === 'ArrowUp' ? 1 : event.key === 'ArrowLeft' || event.key === 'ArrowDown' ? -1 : 0;
    if (step !== 0) {
      newValue = currentValue + step;
    } else {
      // Keys not handled
      return;
    }

    // Home/End ya fueron manejados arriba, pero por seguridad:
    if (event.key === 'Home') newValue = scale.min;
    if (event.key === 'End') newValue = scale.max;

    // Clamp a 1-10 (o los límites de la escala)
    newValue = Math.max(scale.min, Math.min(scale.max, newValue));

    if (newValue !== currentValue) {
      event.preventDefault();
      this.setValueById(questionId, newValue);
    }
  }

  /** Obtiene el ID de la pregunta actualmente enfocada (simplificado) */
  private getFocusedQuestionId(): string | null {
    // Busca en las preguntas de la pantalla actual cuál tiene el foco
    // Este es un fallback simple; en la práctica el pointerdown establecerá dragQuestionId
    const questions = this.currentScreen()?.questions;
    if (!questions || questions.length === 0) return null;
    // Retornar la primera pregunta de escala como fallback
    const scaleQuestion = questions.find(q => q.type === 'scale');
    return scaleQuestion?.id ?? null;
  }

  /** Inicia el arrastre del thumb en el slider */
  onSliderDragStart(event: PointerEvent, questionId: string): void {
    const question = this.currentScreen()?.questions.find(q => q.id === questionId);
    const scale = question?.scale;
    if (!scale) return;
    const slider = event.currentTarget as HTMLElement;
    slider.setPointerCapture(event.pointerId);
    this.dragQuestionId = questionId;
    this.updateDragValueFromPointer(event, true);
    event.preventDefault();
  }

  /** Arrastrando con puntero capturado */
  onPointerMove(event: PointerEvent): void {
    if (this.dragQuestionId) {
      this.updateDragValueFromPointer(event, true);
    }
  }

  /** Termina el arrastre */
  onPointerUp(event: PointerEvent): void {
    if (this.dragQuestionId) {
      this.updateDragValueFromPointer(event, false);
      const slider = event.currentTarget as HTMLElement;
      slider.releasePointerCapture(event.pointerId);
      this.dragQuestionId = null;
    }
  }

  /** Actualiza el valor arrastreado basándose en la posición del puntero */
  private updateDragValueFromPointer(event: PointerEvent, isDragging: boolean): void {
    const questionId = this.dragQuestionId;
    if (!questionId) return;
    const question = this.currentScreen()?.questions.find(q => q.id === questionId);
    const scale = question?.scale;
    if (!scale) return;
    const slider = event.currentTarget as HTMLElement;
    const rect = slider.getBoundingClientRect();
    const pointerX = event.clientX - rect.left;
    const trackWidth = Math.max(rect.width, 1);
    const ratio = Math.max(0, Math.min(1, pointerX / trackWidth));
    const value = Math.round(ratio * (scale.max - scale.min) + scale.min);
    const clamped = Math.max(scale.min, Math.min(scale.max, value));
    this.setValueById(questionId, clamped);
    // Si termina el arrastre, limpiamos el ID de arrastre
    if (!isDragging) {
      this.dragQuestionId = null;
    }
  }

  /** Establece el valor de una pregunta por su ID (atrás de cálice de setValue que espera QuestionDefinition) */
  private setValueById(questionId: string, value: number): void {
    const answer: AnswerDraft = { value, detail: this.answerDetail(questionId) };
    this.updateAnswer(questionId, answer);
  }

  /** ID de la pregunta actualmente arrastreada */
  private dragQuestionId: string | null = null;
  valuePercentage(questionId: string): string {
    const value = this.answerValue(questionId) as number | undefined;
    const scale = this.currentScreen()?.questions.find(q => q.id === questionId)?.scale;
    if (value === undefined || !scale) return '0%';
    const min = scale.min;
    const max = scale.max;
    const percent = ((value - min) / (max - min)) * 100;
    return `${Math.max(0, Math.min(100, percent))}%`;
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
    }, 420);
  }

  skip(): void {
    this.next();
  }

  exit(): void {
    this.saveDraft();
    void this.router.navigateByUrl('/');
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
        localStorage.setItem('luma:last-completed-review', JSON.stringify(review));
        localStorage.removeItem('luma:questionnaire-draft');
      } catch {
        // The server remains the source of truth for completed reviews.
      }

      try {
        const saved = await this.reviewApi.completeReview(
          reviewDate,
          answers.map((answer, index) => ({
            ...answer,
            questionType: questions[index].type,
            section: questions[index].section
          }))
        );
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
    try {
      localStorage.setItem('luma:questionnaire-draft', JSON.stringify({
        date: this.activeReviewDate ?? getActiveReviewDateKey(),
        currentIndex: this.currentIndex(),
        answers: this.answers()
      }));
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
    try {
      const raw = localStorage.getItem('luma:questionnaire-draft');
      if (!raw) return;
      const draft = JSON.parse(raw) as {
        date: string;
        currentIndex: number;
        answers: Record<string, AnswerDraft>;
      };
      if (draft.date !== getActiveReviewDateKey()) return;
      this.activeReviewDate = draft.date;
      this.answers.set(draft.answers ?? {});
      this.currentIndex.set(Math.min(Math.max(draft.currentIndex ?? 0, 0), this.screens().length - 1));
    } catch {
      localStorage.removeItem('luma:questionnaire-draft');
    }
  }

}
