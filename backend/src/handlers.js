'use strict';

const { ok, badRequest, serverError, notFound, preflight, parseBody } = require('./lib/http');
const { validateProblem, validateProjectName, requireString } = require('./lib/validate');
const log = require('./lib/logger');
const local = require('./lib/localAnalyzer');
const repo = require('./lib/repository');

// Bedrock is optional at runtime: if the SDK/model is unavailable we fall back
// to the local analyzer so the app keeps working (demo mode). We require it
// lazily and guard every call.
let bedrock = null;
try {
  // eslint-disable-next-line global-require
  bedrock = require('./lib/bedrock');
} catch (err) {
  log.warn('Bedrock module unavailable, using local analyzer only', { reason: err.message });
}

// Force local mode via env for offline/demo deployments.
const FORCE_LOCAL = String(process.env.FORCE_LOCAL || '').toLowerCase() === 'true';

function isOptions(event) {
  const method = event?.requestContext?.http?.method || event?.httpMethod;
  return method === 'OPTIONS';
}

/**
 * Map a raw error to a friendly, actionable message + status code without
 * leaking internals. Recognizes common AWS/Bedrock failure modes.
 */
function friendlyError(err) {
  const name = err.name || '';
  const msg = err.message || 'Unexpected error';
  if (err.statusCode === 400) {
    return { status: 400, body: { error: 'BadRequest', message: msg } };
  }
  if (/ThrottlingException|TooManyRequests|Throttl/i.test(name + msg)) {
    return { status: 429, body: { error: 'RateLimited', message: 'The AI service is busy right now. Please wait a few seconds and try again.', retryable: true } };
  }
  if (/AccessDenied|UnrecognizedClient|not authorized|Credential/i.test(name + msg)) {
    return { status: 502, body: { error: 'ConfigError', message: 'The AI service is not configured or not permitted. Try demo mode while this is set up.', retryable: false } };
  }
  if (/Timeout|timed out|ETIMEDOUT/i.test(name + msg)) {
    return { status: 504, body: { error: 'Timeout', message: 'The request took too long. Please try again.', retryable: true } };
  }
  return { status: 500, body: { error: 'ServerError', message: 'Something went wrong analyzing your request. Please try again.', retryable: true } };
}

/**
 * POST /analyze
 * Body: { problem: string, forceLocal?: boolean }
 * Returns the full analysis. Uses Bedrock first, local fallback on any failure.
 */
async function analyze(event) {
  if (isOptions(event)) return preflight();
  try {
    const body = parseBody(event);
    const problem = validateProblem(body.problem);
    const useLocal = FORCE_LOCAL || body.forceLocal === true || !bedrock;

    log.info('analyze.request', { problemLength: problem.length, useLocal });

    let result;
    if (useLocal) {
      result = local.analyzeLocally(problem);
    } else {
      try {
        result = await bedrock.analyzeWithBedrock(problem);
        // Basic shape guard: if the model returned nothing useful, fall back.
        if (!result || !Array.isArray(result.recommendations) || result.recommendations.length === 0) {
          throw new Error('Model returned no recommendations');
        }
      } catch (bedrockErr) {
        log.warn('analyze.bedrock_failed_fallback_local', { reason: bedrockErr.message });
        result = local.analyzeLocally(problem);
        result.fallback = true;
      }
    }

    result.problem = problem;
    log.info('analyze.success', { engine: result.engine, count: result.recommendations.length, fallback: !!result.fallback });
    return ok(result);
  } catch (err) {
    const f = friendlyError(err);
    log.error('analyze.error', { name: err.name, status: f.status });
    return { statusCode: f.status, headers: ok({}).headers, body: JSON.stringify(f.body) };
  }
}

/**
 * POST /why-not
 * Body: { chosen: string, alternative: string, context?: string, forceLocal?: boolean }
 */
async function whyNot(event) {
  if (isOptions(event)) return preflight();
  try {
    const body = parseBody(event);
    const chosen = requireString(body.chosen, 'chosen');
    const alternative = requireString(body.alternative, 'alternative');
    const context = body.context ? String(body.context).slice(0, 1000) : '';
    const useLocal = FORCE_LOCAL || body.forceLocal === true || !bedrock;

    log.info('whyNot.request', { useLocal });

    let result;
    if (useLocal) {
      result = local.whyNotLocally(chosen, alternative, context);
    } else {
      try {
        result = await bedrock.whyNotWithBedrock(chosen, alternative, context);
        if (!result || !result.explanation) throw new Error('Empty why-not response');
      } catch (bedrockErr) {
        log.warn('whyNot.bedrock_failed_fallback_local', { reason: bedrockErr.message });
        result = local.whyNotLocally(chosen, alternative, context);
        result.fallback = true;
      }
    }
    return ok(result);
  } catch (err) {
    const f = friendlyError(err);
    log.error('whyNot.error', { name: err.name, status: f.status });
    return { statusCode: f.status, headers: ok({}).headers, body: JSON.stringify(f.body) };
  }
}

/**
 * POST /review
 * Body: { description: string, forceLocal?: boolean }
 */
async function review(event) {
  if (isOptions(event)) return preflight();
  try {
    const body = parseBody(event);
    const description = validateProblem(body.description);
    const useLocal = FORCE_LOCAL || body.forceLocal === true || !bedrock;

    log.info('review.request', { descriptionLength: description.length, useLocal });

    let result;
    if (useLocal) {
      result = local.reviewArchitectureLocally(description);
    } else {
      try {
        result = await bedrock.reviewArchitectureWithBedrock(description);
        if (!result || !result.findings) throw new Error('Empty review response');
      } catch (bedrockErr) {
        log.warn('review.bedrock_failed_fallback_local', { reason: bedrockErr.message });
        result = local.reviewArchitectureLocally(description);
        result.fallback = true;
      }
    }
    return ok(result);
  } catch (err) {
    const f = friendlyError(err);
    log.error('review.error', { name: err.name, status: f.status });
    return { statusCode: f.status, headers: ok({}).headers, body: JSON.stringify(f.body) };
  }
}

/**
 * POST /projects  -> save a project
 * GET  /projects  -> list projects
 * GET  /projects/{id} -> get one project
 */
async function saveProjectHandler(event) {
  if (isOptions(event)) return preflight();
  try {
    const body = parseBody(event);
    const name = validateProjectName(body.name);
    const problem = validateProblem(body.problem);

    const saved = await repo.saveProject({
      projectId: body.projectId,
      name,
      problem,
      requirements: body.requirements,
      recommendations: body.recommendations,
      architecture: body.architecture,
      checklist: body.checklist,
      summary: body.summary,
      engine: body.engine,
      createdAt: body.createdAt,
    });
    log.info('project.saved', { projectId: saved.projectId });
    return ok({ project: saved });
  } catch (err) {
    const f = friendlyError(err);
    log.error('project.save_error', { name: err.name, status: f.status });
    return { statusCode: f.status, headers: ok({}).headers, body: JSON.stringify(f.body) };
  }
}

async function listProjectsHandler(event) {
  if (isOptions(event)) return preflight();
  try {
    const items = await repo.listProjects();
    return ok({ projects: items });
  } catch (err) {
    const f = friendlyError(err);
    log.error('project.list_error', { name: err.name, status: f.status });
    return { statusCode: f.status, headers: ok({}).headers, body: JSON.stringify(f.body) };
  }
}

async function getProjectHandler(event) {
  if (isOptions(event)) return preflight();
  try {
    const id = event?.pathParameters?.id;
    if (!id) return badRequest('Missing project id.');
    const project = await repo.getProject(id);
    if (!project) return notFound('Project not found.');
    return ok({ project });
  } catch (err) {
    const f = friendlyError(err);
    log.error('project.get_error', { name: err.name, status: f.status });
    return { statusCode: f.status, headers: ok({}).headers, body: JSON.stringify(f.body) };
  }
}

// Health check for smoke tests / deployment verification.
async function health() {
  return ok({ status: 'ok', bedrock: !!bedrock && !FORCE_LOCAL, model: bedrock ? bedrock.MODEL_ID : null });
}

module.exports = {
  analyze,
  whyNot,
  review,
  saveProjectHandler,
  listProjectsHandler,
  getProjectHandler,
  health,
  // exported for tests
  friendlyError,
};
