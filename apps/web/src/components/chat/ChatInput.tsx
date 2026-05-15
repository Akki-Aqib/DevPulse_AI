'use client';

import { useState, useRef, useEffect, useCallback } from 'react';

const EXAMPLE_QUESTIONS = [
  'How does the auth flow work?',
  'What does the indexing worker do?',
  'Explain the database schema',
  'Where is the error handling logic?',
];

interface Props {
  onSubmit: (message: string) => void;
  isStreaming: boolean;
  repoName?: string;
}

export function ChatInput({ onSubmit, isStreaming, repoName }: Props) {
  const [value, setValue] = useState('');
  const [placeholderIdx, setPlaceholderIdx] = useState(0);
  const textareaRef = useRef<HTMLTextAreaElement>(null);

  // Rotate placeholder
  useEffect(() => {
    const interval = setInterval(() => {
      setPlaceholderIdx((prev) => (prev + 1) % EXAMPLE_QUESTIONS.length);
    }, 4_000);
    return () => clearInterval(interval);
  }, []);

  // Auto-resize textarea
  useEffect(() => {
    const el = textareaRef.current;
    if (!el) return;
    el.style.height = 'auto';
    el.style.height = `${Math.min(el.scrollHeight, 200)}px`;
  }, [value]);

  const handleSubmit = useCallback(() => {
    const trimmed = value.trim();
    if (!trimmed || isStreaming) return;
    onSubmit(trimmed);
    setValue('');
  }, [value, isStreaming, onSubmit]);

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if ((e.metaKey || e.ctrlKey) && e.key === 'Enter') {
      e.preventDefault();
      handleSubmit();
    }
    // Also submit on plain Enter (without shift)
    if (e.key === 'Enter' && !e.shiftKey && !e.metaKey && !e.ctrlKey) {
      e.preventDefault();
      handleSubmit();
    }
  };

  return (
    <div className="border-t border-zinc-800/60 bg-[#09090b] p-4">
      {repoName && (
        <div className="mb-2">
          <span className="inline-flex items-center gap-1.5 text-[11px] px-2.5 py-1 bg-purple-500/10 text-purple-400 rounded-lg font-mono border border-purple-500/10">
            <svg className="w-3 h-3" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
              <path strokeLinecap="round" strokeLinejoin="round" d="M3 7v10a2 2 0 002 2h14a2 2 0 002-2V9a2 2 0 00-2-2h-6l-2-2H5a2 2 0 00-2 2z" />
            </svg>
            {repoName}
          </span>
        </div>
      )}

      <div className="flex items-end gap-3">
        <div className="flex-1 relative">
          <textarea
            ref={textareaRef}
            value={value}
            onChange={(e) => setValue(e.target.value)}
            onKeyDown={handleKeyDown}
            placeholder={EXAMPLE_QUESTIONS[placeholderIdx]}
            rows={1}
            className="w-full bg-zinc-900/50 border border-zinc-800/60 rounded-xl px-4 py-3 pr-20 text-sm text-white placeholder:text-zinc-600 resize-none focus:outline-none focus:border-purple-500/30 focus:shadow-[0_0_0_3px_rgba(139,92,246,0.08)] transition-all"
          />
          <div className="absolute bottom-2.5 right-3 text-[10px] text-zinc-600">
            {value.length > 0 ? `${value.length} chars` : 'Enter ↵'}
          </div>
        </div>

        <button
          onClick={handleSubmit}
          disabled={!value.trim() || isStreaming}
          className="flex items-center gap-2 px-5 py-3 bg-purple-600 hover:bg-purple-500 disabled:bg-zinc-800 disabled:text-zinc-600 text-white text-sm font-medium rounded-xl transition-all shrink-0 hover:shadow-lg hover:shadow-purple-500/20 disabled:shadow-none"
        >
          {isStreaming ? (
            <>
              <span className="animate-spin w-3.5 h-3.5 border-2 border-white/30 border-t-white rounded-full" />
              Thinking
            </>
          ) : (
            <>
              <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                <path strokeLinecap="round" strokeLinejoin="round" d="M12 19l9 2-9-18-9 18 9-2zm0 0v-8" />
              </svg>
              Send
            </>
          )}
        </button>
      </div>
    </div>
  );
}
