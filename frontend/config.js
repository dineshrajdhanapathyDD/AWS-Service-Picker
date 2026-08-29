/**
 * Frontend runtime configuration.
 *
 * API_BASE controls where API calls go:
 *   - ""            -> same origin (works with the local dev server which serves
 *                      this frontend and the /api routes together).
 *   - "https://..." -> your deployed API Gateway invoke URL (set at deploy time).
 *
 * No AWS credentials are ever placed here. The frontend only ever talks to your
 * own API endpoint; all AWS access happens server-side via IAM roles.
 */
window.APP_CONFIG = {
  // Set this to your API Gateway URL after deploying, e.g.
  // "https://abc123.execute-api.us-east-1.amazonaws.com"
  // Leave as "" to use the same origin (local dev server).
  API_BASE: 'https://6j8rj9ig3b.execute-api.us-east-1.amazonaws.com',
  // Demo prompt used by the "Try Demo" buttons.
  DEMO_PROMPT:
    'I want to build an AI application where students upload resumes and receive personalized career suggestions.',
};
