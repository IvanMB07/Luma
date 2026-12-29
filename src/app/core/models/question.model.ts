export type QuestionType = 'scale' | 'choice' | 'yes-no' | 'text';

export interface QuestionOption {
  value: string;
  label: string;
}

export interface QuestionDefinition {
  id: string;
  version: number;
  text: string;
  type: QuestionType;
  required: boolean;
  scale?: {
    min: number;
    max: number;
    minLabel: string;
    maxLabel: string;
  };
  options?: QuestionOption[];
  followUp?: {
    when: string | number;
    label: string;
    placeholder?: string;
  };
  section: 'daily' | 'reflection' | 'complementary';
}

export interface ReviewScreenDefinition {
  id: string;
  title: string;
  questionIds: string[];
  helper?: string;
}
