import { z } from 'zod';

export const aiAssistantResponseSchema = z.object({
  recommendation: z.string().min(1),
  supportingData: z.array(z.string()).min(1),
  explanation: z.string().min(1),
  uncertainty: z.string().min(1),
  requiredHumanReview: z.string().min(1),
  provider: z.enum(['gemini', 'deterministic_fallback']),
  model: z.string(),
  groundedFactsCount: z.number().int().nonnegative(),
});

export type AiAssistantResponse = z.infer<typeof aiAssistantResponseSchema>;

export interface AiProviderAdapter {
  readonly name: string;
  generateStructuredInsight(params: {
    question: string;
    groundedContextJson: string;
  }): Promise<Omit<AiAssistantResponse, 'provider' | 'model' | 'groundedFactsCount'> | null>;
}
