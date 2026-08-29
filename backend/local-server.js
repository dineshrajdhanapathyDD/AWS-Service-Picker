'use strict';

/**
 * Local development server.
 *
 * Runs the exact same Lambda handlers behind an Express app so you can develop
 * and test the full flow on your machine without deploying to AWS.
 *
 * By default it runs in fully offline mode:
 *   - FORCE_LOCAL=true    -> use the rule-based analyzer instead of Bedrock
 *   - USE_MEMORY_DB=true  -> store projects in memory instead of DynamoDB
 *
 * To test against real Bedrock/DynamoDB, set those to false and provide AWS
 * credentials + env vars (see README).
 */

// Sensible offline defaults; override via real env vars when testing on AWS.
process.env.FORCE_LOCAL = process.env.FORCE_LOCAL || 'true';
process.env.USE_MEMORY_DB = process.env.USE_MEMORY_DB || 'true';

const path = require('path');
const express = require('express');
const handlers = require('./src/handlers');

const app = express();
app.use(express.json({ limit: '1mb' }));

// Serve the static frontend so the whole app runs from one place locally.
const frontendDir = path.join(__dirname, '..', 'frontend');
app.use(express.static(frontendDir));

// Adapt an Express request to the Lambda proxy event shape our handlers expect.
function toEvent(req) {
  return {
    httpMethod: req.method,
    requestContext: { http: { method: req.method } },
    headers: req.headers,
    pathParameters: req.params || {},
    queryStringParameters: req.query || {},
    body: req.body ? JSON.stringify(req.body) : null,
    isBase64Encoded: false,
  };
}

// Send a Lambda proxy result back through Express.
async function run(handler, req, res) {
  try {
    const result = await handler(toEvent(req));
    res
      .status(result.statusCode || 200)
      .set(result.headers || {})
      .send(result.body || '');
  } catch (err) {
    res.status(500).json({ error: 'ServerError', message: 'Local server error.' });
  }
}

app.post('/api/analyze', (req, res) => run(handlers.analyze, req, res));
app.post('/api/why-not', (req, res) => run(handlers.whyNot, req, res));
app.post('/api/review', (req, res) => run(handlers.review, req, res));
app.post('/api/projects', (req, res) => run(handlers.saveProjectHandler, req, res));
app.get('/api/projects', (req, res) => run(handlers.listProjectsHandler, req, res));
app.get('/api/projects/:id', (req, res) => run(handlers.getProjectHandler, req, res));
app.get('/api/health', (req, res) => run(handlers.health, req, res));

const PORT = process.env.PORT || 3000;
app.listen(PORT, () => {
  // eslint-disable-next-line no-console
  console.log(`AWS Service Picker running at http://localhost:${PORT}`);
  console.log(`Mode: FORCE_LOCAL=${process.env.FORCE_LOCAL} USE_MEMORY_DB=${process.env.USE_MEMORY_DB}`);
});
