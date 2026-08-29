'use strict';

/**
 * Lambda entry point / router for API Gateway HTTP API (payload format 2.0).
 *
 * A single Lambda handles all routes. API Gateway passes the method + path via
 * event.requestContext.http, and we dispatch to the matching handler. This keeps
 * deployment simple (one function) while reusing the same handlers used locally.
 */

const handlers = require('./handlers');
const { notFound, preflight } = require('./lib/http');

function routeKey(event) {
  const http = event.requestContext && event.requestContext.http;
  const method = (http && http.method) || event.httpMethod || 'GET';
  const rawPath = (http && http.path) || event.rawPath || event.path || '/';
  // Strip a stage prefix if present (e.g. /prod/api/analyze -> /api/analyze).
  const path = rawPath.replace(/^\/[^/]+(?=\/api\/)/, '');
  return { method, path };
}

exports.handler = async (event) => {
  const { method, path } = routeKey(event);

  // Global CORS preflight.
  if (method === 'OPTIONS') return preflight();

  // /api/projects/{id}
  const projectMatch = path.match(/^\/api\/projects\/([^/]+)$/);
  if (projectMatch) {
    if (!event.pathParameters) event.pathParameters = {};
    event.pathParameters.id = decodeURIComponent(projectMatch[1]);
    if (method === 'GET') return handlers.getProjectHandler(event);
    return notFound('Method not supported for this route.');
  }

  switch (`${method} ${path}`) {
    case 'POST /api/analyze':
      return handlers.analyze(event);
    case 'POST /api/why-not':
      return handlers.whyNot(event);
    case 'POST /api/review':
      return handlers.review(event);
    case 'POST /api/projects':
      return handlers.saveProjectHandler(event);
    case 'GET /api/projects':
      return handlers.listProjectsHandler(event);
    case 'GET /api/health':
      return handlers.health(event);
    default:
      return notFound(`No route for ${method} ${path}.`);
  }
};
