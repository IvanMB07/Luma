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
}

export interface ReviewSummaryResponse {
  from: string;
  to: string;
  reviews: ReviewSummaryEntry[];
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

  getReviewSummary(date: string): Promise<ReviewSummaryResponse> {
    return firstValueFrom(
      this.http.get<ReviewSummaryResponse>(`/api/reviews/summary?date=${encodeURIComponent(date)}`, { withCredentials: true })
    );
  }

  getAnalysis(analysisId: string): Promise<AnalysisResponse> {
    return firstValueFrom(
      this.http.get<AnalysisResponse>(`/api/analyses/${analysisId}`, { withCredentials: true })
    );
  }
}
