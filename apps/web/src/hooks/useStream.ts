'use client';

import { useState, useCallback, useRef, useEffect } from 'react';
import { mockApi } from '@/lib/mockApi';

interface StreamResult {
  content: string;
  sources: Array<{ file: string; lines: string; function: string; language: string }>;
  isStreaming: boolean;
  error: string | null;
  latencyMs: number;
}

export function useStream() {
  const [state, setState] = useState<StreamResult>({
    content: '',
    sources: [],
    isStreaming: false,
    error: null,
    latencyMs: 0,
  });
  const abortRef = useRef<AbortController | null>(null);

  const reset = useCallback(() => {
    setState({ content: '', sources: [], isStreaming: false, error: null, latencyMs: 0 });
  }, []);

  const stream = useCallback(
    async (
      question: string,
      repositoryId: string,
      sessionId?: string,
      _accessToken?: string,
      repoContext?: string,
      repoName?: string,
      fileList?: string[],
      conversationHistory?: Array<{ role: string; content: string }>,
    ) => {
      abortRef.current?.abort();
      const controller = new AbortController();
      abortRef.current = controller;

      setState({ content: '', sources: [], isStreaming: true, error: null, latencyMs: 0 });

      const startTime = Date.now();

      // Create or get session
      let currentSessionId = sessionId;
      if (!currentSessionId || currentSessionId === 'new') {
        const repo = mockApi.getRepo(repositoryId);
        const session = mockApi.createSession(repositoryId, question.slice(0, 100), repo?.fullName);
        currentSessionId = session.id;
      }

      // Save user message
      mockApi.addMessage(currentSessionId, {
        sessionId: currentSessionId,
        role: 'user',
        content: question,
        tokensUsed: 0,
        latencyMs: 0,
      });

      try {
        const prefs = mockApi.getPreferences() as any;
        const defaultModel = prefs?.defaultModel || 'gpt-4o';

        // Call our Next.js API route which proxies to Gemini
        const response = await fetch('/api/chat', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            question,
            repoContext: repoContext || undefined,
            repoName: repoName || mockApi.getRepo(repositoryId)?.fullName,
            fileList: fileList || undefined,
            conversationHistory: conversationHistory || undefined,
            model: defaultModel,
          }),
          signal: controller.signal,
        });

        if (!response.ok) {
          throw new Error('Failed to get AI response');
        }

        const data = await response.json() as { content: string; model: string; tokensUsed: number };
        const aiContent = data.content;

        // Simulate word-by-word streaming for smooth UX
        const words = aiContent.split(' ');
        let accumulated = '';

        for (let i = 0; i < words.length; i++) {
          if (controller.signal.aborted) return;

          await new Promise(r => setTimeout(r, 10 + Math.random() * 15));

          accumulated += (i === 0 ? '' : ' ') + words[i];
          setState(prev => ({
            ...prev,
            content: accumulated,
          }));
        }

        const latency = Date.now() - startTime;

        // Save assistant message
        mockApi.addMessage(currentSessionId, {
          sessionId: currentSessionId,
          role: 'assistant',
          content: aiContent,
          sources: [],
          tokensUsed: data.tokensUsed || Math.floor(aiContent.length / 4),
          latencyMs: latency,
        });

        setState(prev => ({
          ...prev,
          isStreaming: false,
          latencyMs: latency,
        }));
      } catch (err) {
        if (err instanceof Error && err.name === 'AbortError') return;

        const errorMessage = err instanceof Error ? err.message : 'Stream failed';
        setState(prev => ({
          ...prev,
          isStreaming: false,
          error: errorMessage,
        }));
      }
    },
    [],
  );

  useEffect(() => {
    return () => { abortRef.current?.abort(); };
  }, []);

  return { ...state, stream, reset };
}
