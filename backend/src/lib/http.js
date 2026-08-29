'use strict';

/**
 * HTTP helpers for Lambda proxy integrations (API Gateway HTTP API / REST).
 * Centralizes CORS and consistent JSON responses so every handler behaves the
 * same way and error handling stays uniform.
 */

// CORS origin is configurable via env; defaults to * for the showcase/demo.
// In production set ALLOWED_ORIGIN to your site's origin.
const ALLOWED_ORIGIN = process.env.ALLOWED_ORIGIN || '*';

function corsHeaders() {
  return {
    'Content-Type': 'application/json',
    'Access-Control-Allow-Origin': ALLOWED_ORIGIN,
    'Access-Control-Allow-Headers': 'Content-Type,Authorization',
    'Access-Control-Allow-Methods': 'OPTIONS,GET,POST',
  };
}

function response(statusCode, bodyObj) {
  return {
    statusCode,
    headers: corsHeaders(),
    body: JSON.stringify(bodyObj),
  };
}

function ok(bodyObj) {
  return response(200, bodyObj);
}

function badRequest(message, extra = {}) {
  return response(400, { error: 'BadRequest', message, ...extra });
}

function serverError(message, extra = {}) {
  return response(500, { error: 'ServerError', message, ...extra });
}

function notFound(message) {
  return response(404, { error: 'NotFound', message });
}

// Handle CORS preflight quickly.
function preflight() {
  return { statusCode: 204, headers: corsHeaders(), body: '' };
}

function parseBody(event) {
  if (!event || !event.body) return {};
  try {
    const raw = event.isBase64Encoded
      ? Buffer.from(event.body, 'base64').toString('utf8')
      : event.body;
    return JSON.parse(raw);
  } catch (err) {
    const e = new Error('Request body must be valid JSON.');
    e.statusCode = 400;
    throw e;
  }
}

module.exports = {
  corsHeaders,
  response,
  ok,
  badRequest,
  serverError,
  notFound,
  preflight,
  parseBody,
};
