import { NextRequest } from 'next/server';

// Google Gemini API endpoint
const GEMINI_API = 'https://generativelanguage.googleapis.com/v1beta/models/gemini-2.0-flash:generateContent';

export async function POST(request: NextRequest) {
  try {
    const body = await request.json() as {
      question: string;
      repoContext?: string;
      repoName?: string;
      fileList?: string[];
      conversationHistory?: Array<{ role: string; content: string }>;
      model?: string;
    };

    const { question, repoContext, repoName, fileList, conversationHistory, model } = body;

    if (!question) {
      return Response.json({ error: 'Question is required' }, { status: 400 });
    }

    const apiKey = process.env['GEMINI_API_KEY'];

    // If no API key, use intelligent fallback
    if (!apiKey || apiKey === 'your-gemini-api-key') {
      return generateFallbackResponse(question, repoContext, repoName, fileList, model);
    }

    // Build context for the AI
    const systemPrompt = buildSystemPrompt(repoName, repoContext, fileList);

    // Build conversation parts
    const parts: Array<{ text: string }> = [];

    // Add system context
    parts.push({ text: systemPrompt });

    // Add conversation history
    if (conversationHistory && conversationHistory.length > 0) {
      for (const msg of conversationHistory.slice(-6)) {
        parts.push({ text: `${msg.role === 'user' ? 'User' : 'Assistant'}: ${msg.content}` });
      }
    }

    // Add current question
    parts.push({ text: `User: ${question}\n\nAssistant:` });

    // Call Gemini API
    const response = await fetch(`${GEMINI_API}?key=${apiKey}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        contents: [{ parts }],
        generationConfig: {
          temperature: 0.7,
          topP: 0.95,
          topK: 40,
          maxOutputTokens: 2048,
        },
      }),
    });

    if (!response.ok) {
      const errorData = await response.text();
      console.error('Gemini API error:', errorData);
      return generateFallbackResponse(question, repoContext, repoName, fileList, model);
    }

    const data = await response.json() as {
      candidates?: Array<{
        content?: {
          parts?: Array<{ text?: string }>;
        };
      }>;
    };

    const aiResponse = data.candidates?.[0]?.content?.parts?.[0]?.text || 'I could not generate a response. Please try again.';

    return Response.json({
      content: aiResponse,
      model: model || 'gemini-2.0-flash',
      tokensUsed: aiResponse.length / 4,
    });
  } catch (error) {
    console.error('Chat API error:', error);
    return Response.json(
      { error: 'Failed to generate response' },
      { status: 500 }
    );
  }
}

function buildSystemPrompt(repoName?: string, repoContext?: string, fileList?: string[]): string {
  let prompt = `You are DevPulse AI, an expert code analysis assistant. You help developers understand codebases by providing detailed, accurate, and well-structured explanations.

Your responses should:
- Be specific and reference actual code/files when context is available
- Use markdown formatting (bold, code blocks, lists) for readability
- Include code examples when relevant
- Be comprehensive but concise
- If you don't have enough context, be honest about it and suggest what to look for`;

  if (repoName) {
    prompt += `\n\nYou are currently analyzing the repository: **${repoName}**`;
  }

  if (fileList && fileList.length > 0) {
    prompt += `\n\nThe repository contains these files:\n${fileList.slice(0, 50).map(f => `- ${f}`).join('\n')}`;
    if (fileList.length > 50) {
      prompt += `\n... and ${fileList.length - 50} more files`;
    }
  }

  if (repoContext) {
    prompt += `\n\nHere is some code context from the repository:\n\`\`\`\n${repoContext.slice(0, 8000)}\n\`\`\``;
  }

  return prompt;
}

function generateFallbackResponse(question: string, repoContext?: string, repoName?: string, fileList?: string[], model?: string) {
  // Intelligent fallback that generates contextual responses without an API key
  const lower = question.toLowerCase();
  let response = '';

  if (repoContext) {
    // If we have actual code context, analyze it
    response = analyzeCodeContext(question, repoContext, repoName || 'this repository', fileList);
  } else if (repoName) {
    response = generateRepoAwareResponse(question, repoName, fileList);
  } else {
    response = generateGenericResponse(question);
  }

  return Response.json({
    content: response,
    model: model || 'fallback',
    tokensUsed: response.length / 4,
  });
}

function analyzeCodeContext(question: string, context: string, repoName: string, fileList?: string[]): string {
  const lower = question.toLowerCase();
  const lines = context.split('\n');
  const totalLines = lines.length;

  // Extract some code patterns
  const imports = lines.filter(l => l.trim().startsWith('import ') || l.trim().startsWith('from '));
  const functions = lines.filter(l => l.match(/(?:function|const|let|var|def|class)\s+\w+/));
  const exports = lines.filter(l => l.trim().startsWith('export '));

  let response = `Based on my analysis of **${repoName}**, here's what I found:\n\n`;

  if (lower.includes('how') || lower.includes('explain') || lower.includes('what')) {
    response += `**Code Analysis** (${totalLines} lines examined)\n\n`;

    if (imports.length > 0) {
      response += `**Dependencies/Imports:**\n`;
      imports.slice(0, 5).forEach(imp => {
        response += `- \`${imp.trim()}\`\n`;
      });
      response += '\n';
    }

    if (functions.length > 0) {
      response += `**Key Functions/Declarations:**\n`;
      functions.slice(0, 8).forEach(fn => {
        response += `- \`${fn.trim().slice(0, 80)}\`\n`;
      });
      response += '\n';
    }

    if (exports.length > 0) {
      response += `**Exported API:**\n`;
      exports.slice(0, 5).forEach(exp => {
        response += `- \`${exp.trim().slice(0, 80)}\`\n`;
      });
      response += '\n';
    }

    // Show a relevant code snippet
    const relevantLines = lines.filter(l =>
      lower.split(' ').some(word => word.length > 3 && l.toLowerCase().includes(word))
    );

    if (relevantLines.length > 0) {
      response += `**Relevant Code Snippet:**\n\`\`\`\n${relevantLines.slice(0, 15).join('\n')}\n\`\`\`\n\n`;
    }
  }

  if (fileList && fileList.length > 0) {
    response += `**Repository Structure** (${fileList.length} files total)\n`;
    const dirs = new Set(fileList.map(f => f.split('/')[0]).filter(Boolean));
    response += `Top-level directories: ${Array.from(dirs).slice(0, 10).join(', ')}\n\n`;
  }

  response += `> 💡 *For more detailed AI analysis, add a Gemini API key to your \`.env\` file as \`GEMINI_API_KEY\`.*`;

  return response;
}

function generateRepoAwareResponse(question: string, repoName: string, fileList?: string[]): string {
  let response = `I'm analyzing **${repoName}** for your question: "${question}"\n\n`;

  if (fileList && fileList.length > 0) {
    response += `**Repository Overview:**\n`;
    response += `- Total files: ${fileList.length}\n`;

    // Group by extension
    const extensions: Record<string, number> = {};
    fileList.forEach(f => {
      const ext = f.split('.').pop() || 'other';
      extensions[ext] = (extensions[ext] || 0) + 1;
    });

    response += `- Languages: ${Object.entries(extensions)
      .sort((a, b) => b[1] - a[1])
      .slice(0, 5)
      .map(([ext, count]) => `${ext} (${count})`)
      .join(', ')}\n\n`;

    // Find relevant files
    const keywords = question.toLowerCase().split(' ').filter(w => w.length > 3);
    const relevant = fileList.filter(f =>
      keywords.some(k => f.toLowerCase().includes(k))
    );

    if (relevant.length > 0) {
      response += `**Potentially Relevant Files:**\n`;
      relevant.slice(0, 10).forEach(f => {
        response += `- 📄 \`${f}\`\n`;
      });
      response += '\n';
    }

    response += `To get a detailed answer, try opening a specific file in the file browser and then asking your question. This gives me the code context I need.\n\n`;
  }

  response += `> 💡 *For AI-powered analysis, add a Gemini API key to \`.env\` as \`GEMINI_API_KEY\`.*`;

  return response;
}

function generateGenericResponse(question: string): string {
  return `I'd be happy to help you understand your codebase! Here's what I can do:

**Available Actions:**
1. 🔍 **Browse files** — Open a repository and explore its file structure
2. 💬 **Ask questions** — Select a repo and ask me about the code
3. 📝 **Code analysis** — I'll analyze imports, functions, and patterns

**To get the best answers:**
- Connect a GitHub repository first
- Open a file you're curious about
- Then ask me your question with the code context

Your question was: *"${question}"*

To answer this properly, I need the repository context. Please select a repository from the sidebar and try again!

> 💡 *For real-time AI analysis, add a Gemini API key to your \`.env\` file.*`;
}
