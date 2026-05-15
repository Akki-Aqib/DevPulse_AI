'use client';

import { useState } from 'react';

interface MessageBubbleProps {
  role: 'user' | 'assistant';
  content: string;
  sources?: Array<{ file: string; lines: string; function: string }>;
  latencyMs?: number;
  isStreaming?: boolean;
}

export function MessageBubble({ role, content, sources, latencyMs, isStreaming }: MessageBubbleProps) {
  const [copiedIdx, setCopiedIdx] = useState<number | null>(null);

  const copyCode = (code: string, idx: number) => {
    navigator.clipboard.writeText(code);
    setCopiedIdx(idx);
    setTimeout(() => setCopiedIdx(null), 2000);
  };

  // Parse content for code blocks
  const renderContent = (text: string) => {
    const parts = text.split(/(```[\s\S]*?```)/g);
    let codeBlockIdx = 0;

    return parts.map((part, i) => {
      if (part.startsWith('```')) {
        const currentIdx = codeBlockIdx++;
        const lines = part.split('\n');
        const lang = lines[0]?.replace('```', '').trim() || '';
        const code = lines.slice(1, -1).join('\n');

        return (
          <div key={i} className="my-3 rounded-xl overflow-hidden border border-zinc-800/60 bg-[#0a0a0c]">
            <div className="flex items-center justify-between px-4 py-2 bg-zinc-900/50 border-b border-zinc-800/40">
              <span className="text-[10px] text-zinc-500 font-mono">{lang || 'code'}</span>
              <button
                onClick={() => copyCode(code, currentIdx)}
                className="text-[10px] text-zinc-500 hover:text-zinc-300 transition-colors flex items-center gap-1"
              >
                {copiedIdx === currentIdx ? (
                  <>
                    <svg className="w-3 h-3 text-emerald-400" fill="currentColor" viewBox="0 0 20 20">
                      <path fillRule="evenodd" d="M16.707 5.293a1 1 0 010 1.414l-8 8a1 1 0 01-1.414 0l-4-4a1 1 0 011.414-1.414L8 12.586l7.293-7.293a1 1 0 011.414 0z" clipRule="evenodd" />
                    </svg>
                    Copied
                  </>
                ) : (
                  <>
                    <svg className="w-3 h-3" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                      <path strokeLinecap="round" strokeLinejoin="round" d="M8 16H6a2 2 0 01-2-2V6a2 2 0 012-2h8a2 2 0 012 2v2m-6 12h8a2 2 0 002-2v-8a2 2 0 00-2-2h-8a2 2 0 00-2 2v8a2 2 0 002 2z" />
                    </svg>
                    Copy
                  </>
                )}
              </button>
            </div>
            <pre className="px-4 py-3 overflow-x-auto">
              <code className="text-xs font-mono text-zinc-300 leading-relaxed">{code}</code>
            </pre>
          </div>
        );
      }

      // Regular text — parse bold, inline code
      return (
        <span key={i}>
          {part.split(/(\*\*.*?\*\*|`[^`]+`|\|[^\n]+\|)/g).map((segment, j) => {
            if (segment.startsWith('**') && segment.endsWith('**')) {
              return <strong key={j} className="font-semibold text-white">{segment.slice(2, -2)}</strong>;
            }
            if (segment.startsWith('`') && segment.endsWith('`')) {
              return <code key={j} className="text-[13px] px-1.5 py-0.5 bg-zinc-800 text-purple-300 rounded font-mono">{segment.slice(1, -1)}</code>;
            }
            return segment;
          })}
        </span>
      );
    });
  };

  if (role === 'user') {
    return (
      <div className="flex justify-end mb-5">
        <div className="max-w-[70%] bg-gradient-to-br from-purple-600 to-indigo-600 text-white rounded-2xl rounded-tr-md px-5 py-3.5 text-sm leading-relaxed shadow-lg shadow-purple-500/10">
          {content}
        </div>
      </div>
    );
  }

  return (
    <div className="flex justify-start mb-5">
      <div className="max-w-[85%]">
        <div className="flex items-start gap-3">
          <div className="w-7 h-7 rounded-lg bg-gradient-to-br from-purple-500/20 to-indigo-500/20 flex items-center justify-center shrink-0 mt-1">
            <svg className="w-3.5 h-3.5 text-purple-400" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
              <path strokeLinecap="round" strokeLinejoin="round" d="M13 10V3L4 14h7v7l9-11h-7z" />
            </svg>
          </div>
          <div className="flex-1 min-w-0">
            <div className="card-static px-5 py-4 text-sm leading-relaxed text-zinc-200">
              {isStreaming && !content ? (
                <div className="flex items-center gap-1.5 text-zinc-500">
                  <span className="animate-pulse">●</span>
                  <span className="animate-pulse" style={{ animationDelay: '0.2s' }}>●</span>
                  <span className="animate-pulse" style={{ animationDelay: '0.4s' }}>●</span>
                </div>
              ) : (
                <div className="whitespace-pre-wrap">
                  {renderContent(content)}
                  {isStreaming && (
                    <span className="inline-block w-1.5 h-4 bg-purple-400 animate-pulse ml-0.5 align-text-bottom rounded-sm" />
                  )}
                </div>
              )}
            </div>

            {/* Sources */}
            {sources && sources.length > 0 && !isStreaming && (
              <div className="flex flex-wrap gap-1.5 mt-2">
                {sources.map((src, i) => (
                  <span
                    key={i}
                    className="text-[10px] px-2 py-1 bg-teal-500/10 text-teal-400 rounded-md font-mono flex items-center gap-1 border border-teal-500/10 hover:border-teal-500/30 transition-colors cursor-default"
                  >
                    <svg className="w-2.5 h-2.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                      <path strokeLinecap="round" strokeLinejoin="round" d="M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z" />
                    </svg>
                    {src.file}:{src.lines}
                  </span>
                ))}
              </div>
            )}

            {/* Latency badge */}
            {latencyMs !== undefined && latencyMs > 0 && !isStreaming && (
              <div className="mt-2 text-[10px] text-zinc-600 flex items-center gap-1">
                <svg className="w-3 h-3" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                  <path strokeLinecap="round" strokeLinejoin="round" d="M12 8v4l3 3m6-3a9 9 0 11-18 0 9 9 0 0118 0z" />
                </svg>
                Answered in {latencyMs}ms
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
