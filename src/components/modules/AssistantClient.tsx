'use client';

import React, { useState } from 'react';
import { Bot, Send, ShieldAlert, Sparkles } from 'lucide-react';
import { AppShell } from '@/components/layout/AppShell';
import { Badge, Button, Card, Input, useToast } from '@/components/ui/primitives';
import type { AiAssistantResponse } from '@/lib/ai/types';
import type { UserProfile } from '@/types/domain';

const QUICK_PROMPTS = [
  'Which medicines may run out soon?',
  'Why is Facility A at risk?',
  'Which facilities have safe transferable surplus?',
  'Which batches are approaching expiry?',
  'What procurement should be prioritized?',
  'What actions may reduce wastage?',
];

export function AssistantClient({
  user,
  unreadNotifications,
  mode,
}: {
  user: UserProfile;
  unreadNotifications: number;
  mode: 'demo' | 'supabase';
}) {
  const { notify } = useToast();
  const [question, setQuestion] = useState(QUICK_PROMPTS[0]);
  const [loading, setLoading] = useState(false);
  const [history, setHistory] = useState<Array<{ q: string; res: AiAssistantResponse }>>([]);

  async function askQuestion(promptText: string) {
    if (!promptText.trim()) return;
    setLoading(true);
    try {
      const res = await fetch('/api/ai/query', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ question: promptText }),
      });
      const json = await res.json();
      if (!res.ok) {
        notify({ tone: 'error', title: 'Assistant query failed', description: json.error });
        return;
      }
      setHistory((prev) => [{ q: promptText, res: json.insight }, ...prev]);
    } finally {
      setLoading(false);
    }
  }

  return (
    <AppShell
      user={user}
      unreadNotifications={unreadNotifications}
      mode={mode}
      title="PREVASYN AI Assistant"
      subtitle="Data-grounded decision intelligence powered by Gemini API with deterministic fallback verification"
    >
      <div className="space-y-6">
        <Card>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              void askQuestion(question);
            }}
            className="flex flex-col gap-3 sm:flex-row"
          >
            <Input
              aria-label="Ask PREVASYN supply chain question"
              value={question}
              onChange={(e) => setQuestion(e.target.value)}
              placeholder="Ask about stockouts, expiry risk, safe surpluses, or procurement..."
              className="flex-1"
            />
            <Button type="submit" disabled={loading}>
              <Send className="h-4 w-4" />
              {loading ? 'Analyzing...' : 'Ask PREVASYN'}
            </Button>
          </form>

          <div className="mt-3 flex flex-wrap gap-2">
            {QUICK_PROMPTS.map((p) => (
              <button
                key={p}
                type="button"
                onClick={() => {
                  setQuestion(p);
                  void askQuestion(p);
                }}
                className="rounded-full border border-slate-700/80 bg-navy-950/70 px-3 py-1 text-xs text-slate-300 transition-colors hover:border-teal-500/50 hover:text-teal-300"
              >
                {p}
              </button>
            ))}
          </div>
        </Card>

        {history.length === 0 ? (
          <Card className="border-teal-500/20">
            <div className="flex items-start gap-3">
              <Bot className="mt-0.5 h-5 w-5 text-teal-400" />
              <div className="space-y-1 text-xs text-slate-300">
                <p className="text-sm font-semibold text-white">
                  Grounded, Constraint-Safe AI Decision Support
                </p>
                <p>
                  Every answer is strictly grounded in your authorized facility inventory,
                  deterministic forecasting calculations, and FEFO rules. AI never invents stock
                  counts, executes SQL, or auto-approves transfers or purchase orders.
                </p>
              </div>
            </div>
          </Card>
        ) : (
          <div className="space-y-4">
            {history.map((item, idx) => (
              <Card key={idx} className="space-y-4 animate-fade-in">
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-800 pb-3">
                  <p className="text-sm font-semibold text-white">&ldquo;{item.q}&rdquo;</p>
                  <div className="flex items-center gap-2">
                    <Badge tone={item.res.provider === 'gemini' ? 'info' : 'moderate'}>
                      <Sparkles className="h-3 w-3" />
                      {item.res.provider === 'gemini'
                        ? `Gemini (${item.res.model})`
                        : 'Deterministic Fallback Engine'}
                    </Badge>
                    <Badge tone="neutral">{item.res.groundedFactsCount} Grounded Facts</Badge>
                  </div>
                </div>

                <div className="rounded-xl border border-teal-500/30 bg-teal-500/10 p-3.5">
                  <p className="text-xs font-semibold uppercase tracking-wider text-teal-300">
                    Recommendation
                  </p>
                  <p className="mt-1 text-sm text-white">{item.res.recommendation}</p>
                </div>

                <div className="grid gap-4 md:grid-cols-2">
                  <div className="rounded-xl border border-slate-800 bg-navy-950/70 p-3.5">
                    <p className="text-xs font-semibold uppercase tracking-wider text-cyan-300">
                      Supporting Data
                    </p>
                    <ul className="mt-2 space-y-1.5 text-xs text-slate-200">
                      {item.res.supportingData.map((d, i) => (
                        <li key={i} className="leading-relaxed">
                          • {d}
                        </li>
                      ))}
                    </ul>
                  </div>

                  <div className="space-y-3">
                    <div className="rounded-xl border border-slate-800 bg-navy-950/70 p-3.5">
                      <p className="text-xs font-semibold uppercase tracking-wider text-slate-300">
                        Explanation
                      </p>
                      <p className="mt-1 text-xs leading-relaxed text-slate-300">
                        {item.res.explanation}
                      </p>
                    </div>
                    <div className="rounded-xl border border-amber-500/30 bg-amber-500/10 p-3">
                      <p className="flex items-center gap-1.5 text-xs font-semibold text-amber-200">
                        <ShieldAlert className="h-3.5 w-3.5" /> Uncertainty & Human Review
                      </p>
                      <p className="mt-1 text-xs text-amber-100/90">{item.res.uncertainty}</p>
                      <p className="mt-1 text-xs font-medium text-white">
                        Required Action: {item.res.requiredHumanReview}
                      </p>
                    </div>
                  </div>
                </div>
              </Card>
            ))}
          </div>
        )}
      </div>
    </AppShell>
  );
}
