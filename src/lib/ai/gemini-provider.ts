import { z } from 'zod';
import { getEnv } from '@/lib/env';
import type { AiProviderAdapter } from './types';

const geminiPayloadSchema = z.object({
  recommendation: z.string().min(5),
  supportingData: z.array(z.string()).min(1).max(8),
  explanation: z.string().min(10),
  uncertainty: z.string().min(5),
  requiredHumanReview: z.string().min(5),
});

export class GeminiProviderAdapter implements AiProviderAdapter {
  public readonly name = 'gemini';

  async generateStructuredInsight(params: {
    question: string;
    groundedContextJson: string;
  }) {
    const env = getEnv();
    if (!env.geminiConfigured || !env.geminiApiKey) {
      return null;
    }

    const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(env.geminiModel)}:generateContent?key=${encodeURIComponent(env.geminiApiKey)}`;

    const systemInstruction = [
      'You are PREVASYN Clinical Supply Chain Intelligence Assistant.',
      'CRITICAL RULES:',
      '1. Use ONLY numbers, facilities, medicines, batches, and recommendations present in the JSON context below.',
      '2. NEVER invent stock quantities, expiry dates, facilities, or predictions.',
      '3. NEVER execute or emit SQL. NEVER approve transfers or purchase orders automatically.',
      '4. Respond strictly as valid JSON matching keys: recommendation, supportingData (string[]), explanation, uncertainty, requiredHumanReview.',
    ].join('\n');

    const prompt = `${systemInstruction}\n\nAUTHORIZED_GROUNDED_CONTEXT:\n${params.groundedContextJson}\n\nUSER_QUESTION:\n${params.question}`;

    try {
      const response = await fetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          contents: [{ role: 'user', parts: [{ text: prompt }] }],
          generationConfig: {
            temperature: 0.1,
            responseMimeType: 'application/json',
          },
        }),
        signal: AbortSignal.timeout(12000),
      });

      if (!response.ok) {
        return null;
      }

      const data = (await response.json()) as {
        candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>;
      };
      const rawText = data.candidates?.[0]?.content?.parts?.[0]?.text;
      if (!rawText) return null;

      const parsedJson = JSON.parse(rawText);
      const validated = geminiPayloadSchema.safeParse(parsedJson);
      if (!validated.success) {
        return null;
      }

      return validated.data;
    } catch {
      return null;
    }
  }
}
