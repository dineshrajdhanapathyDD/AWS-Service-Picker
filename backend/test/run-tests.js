'use strict';

/**
 * Lightweight test runner (no external test framework needed).
 * Exercises the local analysis engine and the handler flow in offline mode.
 */

process.env.FORCE_LOCAL = 'true';
process.env.USE_MEMORY_DB = 'true';

const assert = require('assert');
const handlers = require('../src/handlers');
const local = require('../src/lib/localAnalyzer');
const { validateProblem } = require('../src/lib/validate');

let passed = 0;
let failed = 0;

async function test(name, fn) {
  try {
    await fn();
    passed += 1;
    console.log(`  ok  - ${name}`);
  } catch (err) {
    failed += 1;
    console.log(`  FAIL- ${name}`);
    console.log(`        ${err.message}`);
  }
}

function makeEvent(method, body, params) {
  return {
    httpMethod: method,
    requestContext: { http: { method } },
    pathParameters: params || {},
    body: body ? JSON.stringify(body) : null,
  };
}

(async () => {
  console.log('Running AWS Service Picker backend tests...\n');

  // --- Local analyzer ---
  await test('analyzeLocally recommends S3 and Bedrock for image AI app', () => {
    const r = local.analyzeLocally('Users upload images and receive AI-generated descriptions.');
    const names = r.recommendations.map((x) => x.service);
    assert(names.includes('Amazon S3'), 'expected S3');
    assert(names.includes('Amazon Bedrock'), 'expected Bedrock');
    assert(names.includes('AWS Lambda'), 'expected Lambda');
    assert(r.architecture.ascii.includes('AWS Lambda'), 'architecture should mention Lambda');
    assert(Array.isArray(r.checklist) && r.checklist.length > 0, 'checklist present');
  });

  await test('analyzeLocally recommends Textract for resume/document app', () => {
    const r = local.analyzeLocally('Students upload resumes and receive personalized career suggestions.');
    const names = r.recommendations.map((x) => x.service);
    assert(names.includes('Amazon Textract') || names.includes('Amazon Bedrock'), 'expected doc AI service');
    assert(names.includes('Amazon S3'), 'expected S3 for uploads');
  });

  await test('recommendations are ranked by match descending', () => {
    const r = local.analyzeLocally('Build a scalable AI image app with user login.');
    for (let i = 1; i < r.recommendations.length; i += 1) {
      assert(r.recommendations[i - 1].match >= r.recommendations[i].match, 'not sorted');
    }
  });

  await test('no duplicate services in recommendations', () => {
    const r = local.analyzeLocally('Upload images and documents, generate AI descriptions.');
    const names = r.recommendations.map((x) => x.service);
    assert(new Set(names).size === names.length, 'duplicates found');
  });

  await test('whyNotLocally explains DynamoDB vs RDS', () => {
    const r = local.whyNotLocally('Amazon DynamoDB', 'Amazon RDS', 'saving projects');
    assert(/serverless/i.test(r.explanation), 'should mention serverless');
    assert(/SQL|join|transaction/i.test(r.whenBetter), 'should mention when RDS is better');
  });

  await test('reviewArchitectureLocally flags missing logging and IAM', () => {
    const r = local.reviewArchitectureLocally('We use EC2 and RDS to serve a web API for users.');
    assert(r.findings.missing.length > 0, 'should find missing items');
    assert(r.findings.security.length > 0, 'should find security items');
  });

  // --- Validation ---
  await test('validateProblem rejects empty input', () => {
    assert.throws(() => validateProblem(''), /required/);
  });

  await test('validateProblem rejects too-short input', () => {
    assert.throws(() => validateProblem('hi'), /detail/);
  });

  // --- Handler flow (offline) ---
  await test('analyze handler returns 200 with recommendations', async () => {
    const res = await handlers.analyze(makeEvent('POST', { problem: 'Users upload images and get AI descriptions.' }));
    assert.strictEqual(res.statusCode, 200);
    const body = JSON.parse(res.body);
    assert(body.recommendations.length > 0, 'has recommendations');
    assert(body.engine === 'local', 'offline uses local engine');
  });

  await test('analyze handler returns 400 for empty problem', async () => {
    const res = await handlers.analyze(makeEvent('POST', { problem: '' }));
    assert.strictEqual(res.statusCode, 400);
  });

  await test('analyze handler handles invalid JSON body gracefully', async () => {
    const res = await handlers.analyze({ httpMethod: 'POST', requestContext: { http: { method: 'POST' } }, body: '{bad json' });
    assert.strictEqual(res.statusCode, 400);
  });

  await test('OPTIONS preflight returns 204', async () => {
    const res = await handlers.analyze(makeEvent('OPTIONS'));
    assert.strictEqual(res.statusCode, 204);
  });

  await test('save + list + get project round trip (memory)', async () => {
    const saveRes = await handlers.saveProjectHandler(makeEvent('POST', {
      name: 'Test Project',
      problem: 'Users upload images and get AI descriptions.',
      recommendations: [{ service: 'Amazon S3', match: 96 }],
    }));
    assert.strictEqual(saveRes.statusCode, 200);
    const saved = JSON.parse(saveRes.body).project;
    assert(saved.projectId, 'has id');

    const listRes = await handlers.listProjectsHandler(makeEvent('GET'));
    assert.strictEqual(listRes.statusCode, 200);
    const list = JSON.parse(listRes.body).projects;
    assert(list.some((p) => p.projectId === saved.projectId), 'saved project in list');

    const getRes = await handlers.getProjectHandler(makeEvent('GET', null, { id: saved.projectId }));
    assert.strictEqual(getRes.statusCode, 200);
    assert.strictEqual(JSON.parse(getRes.body).project.name, 'Test Project');
  });

  await test('get missing project returns 404', async () => {
    const res = await handlers.getProjectHandler(makeEvent('GET', null, { id: 'does-not-exist' }));
    assert.strictEqual(res.statusCode, 404);
  });

  await test('why-not handler returns explanation', async () => {
    const res = await handlers.whyNot(makeEvent('POST', { chosen: 'DynamoDB', alternative: 'RDS' }));
    assert.strictEqual(res.statusCode, 200);
    assert(JSON.parse(res.body).explanation, 'has explanation');
  });

  await test('review handler returns findings', async () => {
    const res = await handlers.review(makeEvent('POST', { description: 'We use EC2 and RDS for a public web API.' }));
    assert.strictEqual(res.statusCode, 200);
    assert(JSON.parse(res.body).findings, 'has findings');
  });

  await test('health handler returns ok', async () => {
    const res = await handlers.health();
    assert.strictEqual(res.statusCode, 200);
    assert.strictEqual(JSON.parse(res.body).status, 'ok');
  });

  console.log(`\n${passed} passed, ${failed} failed`);
  process.exit(failed > 0 ? 1 : 0);
})();
