import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight, Send, Sparkles } from 'lucide-react';
import { Badge, Button, Card, DisclaimerBar, Input, PageHeader } from '../components/ui/Primitives';
import {
  SUGGESTED_ASSISTANT_PROMPTS,
  runLocalAssistantQuery,
  type AssistantResponse,
} from '../domain/assistant';
import { usePaintMixStore } from '../store/usePaintMixStore';

export function AssistantPage() {
  const { db } = usePaintMixStore();
  const [query, setQuery] = useState('');
  const [history, setHistory] = useState<AssistantResponse[]>(() => [
    runLocalAssistantQuery(db, 'Show overdue invoices and receivables balance'),
  ]);

  const submitQuery = (text: string) => {
    const trimmed = text.trim();
    if (!trimmed) return;
    const response = runLocalAssistantQuery(db, trimmed);
    setHistory((prev) => [response, ...prev].slice(0, 8));
    setQuery('');
  };

  return (
    <div className="space-y-4">
      <PageHeader
        title="Local AI Assistant Demo"
        subtitle="Deterministic rule-based lookups against your stored LEO PaintMix records"
      />

      <DisclaimerBar>
        <strong>Simulated local assistant — no external AI.</strong> All responses are computed locally from central browser selectors using keyword matching. No external LLM, API key, predictive model, chemical formula generator, or financial advice is used.
      </DisclaimerBar>

      {/* Prompt Input & Chips */}
      <Card className="p-4 space-y-3">
        <form
          onSubmit={(e) => {
            e.preventDefault();
            submitQuery(query);
          }}
          className="flex gap-2"
        >
          <Input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Ask about overdue invoices, low stock, tint jobs, formula reviews, or contractor credit..."
          />
          <Button type="submit">
            <Send className="w-4 h-4" /> Ask
          </Button>
        </form>
        <div className="flex flex-wrap gap-1.5">
          {SUGGESTED_ASSISTANT_PROMPTS.map((prompt) => (
            <button
              key={prompt}
              onClick={() => submitQuery(prompt)}
              className="text-xs px-2.5 py-1.5 rounded-full border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 hover:border-brand-400 text-slate-700 dark:text-slate-200 transition-colors"
            >
              {prompt}
            </button>
          ))}
        </div>
      </Card>

      {/* Results */}
      <div className="space-y-4">
        {history.map((item, idx) => (
          <Card key={idx} className="p-4 space-y-3">
            <div className="flex items-start justify-between gap-2">
              <div className="flex items-center gap-2">
                <span className="p-1.5 rounded-lg bg-brand-50 dark:bg-brand-950/60 text-brand-700 dark:text-brand-300">
                  <Sparkles className="w-4 h-4" />
                </span>
                <div className="text-sm font-semibold text-slate-900 dark:text-white">{item.query}</div>
              </div>
              <Badge tone={item.abstained ? 'amber' : 'indigo'}>
                {item.abstained ? 'Scope Limit' : 'Verified Local Query'}
              </Badge>
            </div>

            <p className="text-sm text-slate-700 dark:text-slate-200 leading-relaxed">{item.summary}</p>
            <div className="text-[11px] text-slate-500 bg-slate-50 dark:bg-slate-800/50 rounded-lg px-3 py-1.5">
              <strong>Applied filters:</strong> {item.appliedFilterNote}
            </div>

            {item.metrics.length > 0 && (
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                {item.metrics.map((m) => (
                  <div key={m.label} className="p-2.5 rounded-lg border border-slate-200 dark:border-slate-800">
                    <div className="text-[11px] text-slate-500">{m.label}</div>
                    <div className="text-base font-bold tabular-nums text-slate-900 dark:text-white">{m.value}</div>
                  </div>
                ))}
              </div>
            )}

            {item.records.length > 0 && (
              <div className="space-y-1.5">
                <div className="text-xs font-semibold text-slate-500 uppercase tracking-wide">Linked Records</div>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
                  {item.records.map((rec) => (
                    <Link
                      key={rec.refCode}
                      to={rec.path}
                      className="flex items-center justify-between gap-2 p-2.5 rounded-lg border border-slate-200 dark:border-slate-800 hover:border-brand-400 transition-colors"
                    >
                      <div className="min-w-0">
                        <div className="text-xs font-semibold text-slate-900 dark:text-white truncate">
                          <span className="font-mono text-brand-700 dark:text-brand-400 mr-1.5">{rec.refCode}</span>
                          {rec.label}
                        </div>
                        <div className="text-[11px] text-slate-500 truncate">{rec.meta}</div>
                      </div>
                      <ArrowRight className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                    </Link>
                  ))}
                </div>
              </div>
            )}
          </Card>
        ))}
      </div>
    </div>
  );
}
