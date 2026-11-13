import { DailyAnswer } from './answer.model';

export type DailyReviewStatus = 'draft' | 'completed';

export interface DailyReview {
  id: string;
  date: string;
  status: DailyReviewStatus;
  answers: DailyAnswer[];
  createdAt: string;
  completedAt?: string;
}
