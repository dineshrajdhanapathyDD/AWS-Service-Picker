'use strict';

/**
 * Input validation. Keeps handlers small and guarantees we never pass empty or
 * absurdly large input downstream to Bedrock (which costs money and time).
 */

const MAX_PROBLEM_LEN = 4000;
const MIN_PROBLEM_LEN = 8;
const MAX_NAME_LEN = 120;

function requireString(value, field) {
  if (typeof value !== 'string' || value.trim().length === 0) {
    const e = new Error(`Field "${field}" is required and must be a non-empty string.`);
    e.statusCode = 400;
    throw e;
  }
  return value.trim();
}

function validateProblem(value) {
  const problem = requireString(value, 'problem');
  if (problem.length < MIN_PROBLEM_LEN) {
    const e = new Error('Please describe your project in a bit more detail (at least a short sentence).');
    e.statusCode = 400;
    throw e;
  }
  if (problem.length > MAX_PROBLEM_LEN) {
    const e = new Error(`Please keep your description under ${MAX_PROBLEM_LEN} characters.`);
    e.statusCode = 400;
    throw e;
  }
  return problem;
}

function validateProjectName(value) {
  if (value == null || value === '') return 'Untitled project';
  const name = String(value).trim().slice(0, MAX_NAME_LEN);
  return name || 'Untitled project';
}

module.exports = {
  requireString,
  validateProblem,
  validateProjectName,
  MAX_PROBLEM_LEN,
};
