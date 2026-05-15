import http from 'k6/http';
import { check, sleep } from 'k6';

export const options = {
  scenarios: {
    query_load: {
      executor: 'ramping-vus',
      startVUs: 0,
      stages: [
        { duration: '5m', target: 50 },   // ramp up
        { duration: '10m', target: 50 },  // sustained
        { duration: '2m', target: 0 },    // ramp down
      ],
    },
  },
  thresholds: {
    http_req_duration: ['p(99)<400'],
    http_req_failed: ['rate<0.01'],
  },
};

const BASE = __ENV.API_URL || 'http://localhost:4000';
const TOKEN = __ENV.AUTH_TOKEN || '';
const REPO_ID = __ENV.REPO_ID || '';

const QUESTIONS = [
  'How does the authentication flow work?',
  'Explain the database schema',
  'What does the indexing worker do?',
  'Where is error handling implemented?',
  'How are embeddings cached?',
  'Describe the RAG pipeline',
  'What middleware is used?',
  'How does token rotation work?',
];

export default function () {
  const question = QUESTIONS[Math.floor(Math.random() * QUESTIONS.length)];

  const res = http.post(
    `${BASE}/api/query`,
    JSON.stringify({
      question,
      repositoryId: REPO_ID,
      stream: false,
    }),
    {
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${TOKEN}`,
      },
      timeout: '60s',
    },
  );

  check(res, {
    'status is 200': (r) => r.status === 200,
    'has answer': (r) => {
      try { return JSON.parse(r.body).answer.length > 0; }
      catch { return false; }
    },
  });

  sleep(1 + Math.random() * 2);
}
