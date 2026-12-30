import { HttpClient } from '@angular/common/http';
import { Injectable } from '@angular/core';
import { firstValueFrom } from 'rxjs';
import { DailyAnswer } from '../models/answer.model';

export interface AnalysisContent {
  headline: string;
  overview: string;
  best_moment: string;
  reflection: string;
  improvement: string;
  intention: string;
}

export type AnalysisStatus = 'pending' | 'generating' | 'completed' | 'error' | 'insufficient_data';

export interface AnalysisResponse {
  id: string;
  status: AnalysisStatus;
  review_date: string;
  content: AnalysisContent | null;
}

export interface ReviewSummaryEntry {
  date: string;
  dayRating: number | null;
  energy: number | null;
  rest: number | null;
  socialTime: number | null;
  progress: number | null;
  selfCare: number | null;
  emotion: string | null;
  physicalActivity: string | null;
  learning: string | null;
  goals: string | null;
  memory?: string | null;
}

export type WeeklySummaryStatus = 'pending' | 'generating' | 'completed' | 'error' | 'insufficient_data';

export interface WeeklySummaryResponse {
  weekStart: string;
  weekEnd: string;
  status: WeeklySummaryStatus;
  content: string | null;
  recommendation?: string | null;
  generatedAt: string | null;
  isCurrent: boolean;
  contextHash: string | null;
  daysRecorded?: number;
  minDays?: number;
}

export interface ReviewSummaryResponse {
  from: string;
  to: string;
  reviews: ReviewSummaryEntry[];
}

export interface ReviewCalendarEntry {
  reviewDate: string;
  analysisId: string;
  status: AnalysisStatus;
  headline: string | null;
}

export interface ReviewHistoryEntry {
  reviewDate: string;
  analysisId: string;
  status: AnalysisStatus;
  content: AnalysisContent | null;
  headline: string | null;
}

export interface ExistingDailyReview {
  reviewId: string;
  analysisId: string;
}

interface CompleteReviewResponse {
  reviewId: string;
  analysisId: string;
  status: 'pending' | 'existing';
}

@Injectable({ providedIn: 'root' })
export class DailyReviewApiService {
  constructor(private readonly http: HttpClient) {}

  getCustomEmotions(): Promise<{ customEmotions: string[] }> {
    return firstValueFrom(this.http.get<{ customEmotions: string[] }>(
      '/api/settings/custom-emotions',
      { withCredentials: true }
    ));
  }

  saveCustomEmotions(customEmotions: string[]): Promise<{ customEmotions: string[] }> {
    return firstValueFrom(this.http.put<{ customEmotions: string[] }>(
      '/api/settings/custom-emotions',
      { customEmotions },
      { withCredentials: true }
    ));
  }

  completeReview(
    date: string,
    answers: Array<DailyAnswer & { questionType: string; section: string }>
  ): Promise<CompleteReviewResponse> {
    return firstValueFrom(
      this.http.post<CompleteReviewResponse>('/api/reviews', { date, answers }, { withCredentials: true })
    );
  }

  getTodayReview(date: string): Promise<ExistingDailyReview | null> {
    return firstValueFrom(
      this.http.get<ExistingDailyReview | null>(`/api/reviews/today?date=${encodeURIComponent(date)}`, { withCredentials: true })
    );
  }

  getReviewSummary(date: string, days?: number): Promise<ReviewSummaryResponse> {
    const params = new URLSearchParams({ date });
    if (days !== undefined) params.set('days', String(days));
    return firstValueFrom(
      this.http.get<ReviewSummaryResponse>(`/api/reviews/summary?${params.toString()}`, { withCredentials: true })
    );
  }

  getWeeklySummary(date: string): Promise<WeeklySummaryResponse> {
    return firstValueFrom(this.http.get<WeeklySummaryResponse>(`/api/reviews/weekly-summary?date=${encodeURIComponent(date)}`, { withCredentials: true }));
  }

  getWeeklySummaryStatus(date: string, contextHash: string | null): Promise<WeeklySummaryResponse> {
    const params = new URLSearchParams({ date });
    if (contextHash) params.set('contextHash', contextHash);
    return firstValueFrom(this.http.get<WeeklySummaryResponse>(
      `/api/reviews/weekly-summary/status?${params.toString()}`,
      { withCredentials: true }
    ));
  }

  dismissWeeklyRecommendation(date: string): Promise<{ dismissed: boolean }> {
    return firstValueFrom(this.http.post<{ dismissed: boolean }>(
      `/api/reviews/weekly-summary/dismiss?date=${encodeURIComponent(date)}`,
      {},
      { withCredentials: true }
    ));
  }

  getReviewCalendar(month: string): Promise<ReviewCalendarEntry[]> {
    return firstValueFrom(this.http.get<ReviewCalendarEntry[]>(
      `/api/reviews/history/calendar?month=${encodeURIComponent(month)}`,
      { withCredentials: true }
    ));
  }

  getReviewHistory(): Promise<ReviewHistoryEntry[]> {
    return firstValueFrom(this.http.get<ReviewHistoryEntry[]>('/api/reviews/history', { withCredentials: true }));
  }

  getAnalysis(analysisId: string): Promise<AnalysisResponse> {
    return firstValueFrom(
      this.http.get<AnalysisResponse>(`/api/analyses/${analysisId}`, { withCredentials: true })
    );
  }

  regenerateAnalysis(analysisId: string): Promise<{ analysisId: string; status: 'pending' }> {
    return firstValueFrom(
      this.http.post<{ analysisId: string; status: 'pending' }>(
        `/api/analyses/${analysisId}/regenerate`,
        {},
        { withCredentials: true }
      )
    );
  }
}
