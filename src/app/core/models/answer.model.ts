export type AnswerValue = string | number | null;

export interface DailyAnswer {
  questionId: string;
  questionVersion: number;
  questionText: string;
  value: AnswerValue;
  detail?: string;
}
