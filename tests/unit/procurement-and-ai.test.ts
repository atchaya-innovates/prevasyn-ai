import { describe, expect, it } from 'vitest';
import { querySupplyChainAssistant } from '@/lib/ai/assistant';
import { runSupplyChainAnalysis } from '@/lib/engine/analyze';
import { buildSyntheticDataset } from '@/lib/demo-data';

describe('Procurement Planner & AI Assistant Grounding', () => {
  const referenceDate = '2026-12-07';

  it('prevents duplicate procurement recommendations when open purchase requests exist', () => {
    const dataset = buildSyntheticDataset(referenceDate);
    const analysis = runSupplyChainAnalysis(dataset, { referenceDate });

    // Facility A already has open PR-2026-002 for Vancomycin (m09) and PR-2026-001 for Ringer's (m13)
    const duplicateVancomycin = analysis.procurements.find(
      (p) =>
        p.facilityId === dataset.facilities[0].id &&
        p.medicineId === '40000000-0000-4000-8000-000000000009'
    );
    expect(duplicateVancomycin).toBeUndefined();
  });

  it('uses deterministic fallback safely when AI provider returns malformed output', async () => {
    const dataset = buildSyntheticDataset(referenceDate);
    const analysis = runSupplyChainAnalysis(dataset, { referenceDate });

    const insight = await querySupplyChainAssistant({
      question: 'Which medicines may run out soon?',
      analysis,
      adapter: {
        name: 'broken-mock',
        async generateStructuredInsight() {
          return null;
        },
      },
    });

    expect(insight.provider).toBe('deterministic_fallback');
    expect(insight.supportingData.length).toBeGreaterThan(0);
    expect(insight.requiredHumanReview.toLowerCase()).toContain('approv');
  });
});
