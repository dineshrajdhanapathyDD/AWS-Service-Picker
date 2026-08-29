'use strict';

const { SERVICES } = require('./knowledgeBase');

/**
 * Deterministic, rule-based analysis used as a fallback when Amazon Bedrock is
 * unavailable (e.g. demo mode, local dev without AWS credentials, or a Bedrock
 * error). It produces the same output shape the model is asked to return, so
 * the rest of the app does not care which engine produced the result.
 *
 * This is intentionally simple keyword matching. Bedrock is the primary engine;
 * this just guarantees the end-to-end flow always works for the showcase.
 */

const KEYWORDS = {
  images: ['image', 'images', 'photo', 'photos', 'picture', 'pictures', 'upload', 'thumbnail'],
  video: ['video', 'videos', 'stream', 'streaming'],
  documents: ['pdf', 'document', 'documents', 'resume', 'resumes', 'invoice', 'form', 'scan'],
  ai: ['ai', 'ml', 'machine learning', 'generate', 'description', 'summarize', 'summary', 'chatbot', 'llm', 'gpt', 'recommend', 'suggestion', 'personalized', 'analyze'],
  search: ['search', 'find', 'query text', 'full-text'],
  auth: ['login', 'signin', 'sign in', 'sign-in', 'auth', 'authentication', 'user account', 'accounts', 'users'],
  realtime: ['real-time', 'realtime', 'live', 'websocket', 'chat'],
  relational: ['relational', 'sql', 'transaction', 'orders', 'inventory', 'banking', 'payment', 'join'],
  scale: ['scale', 'scalable', 'millions', 'high traffic', 'global'],
  notify: ['notify', 'notification', 'email', 'sms', 'alert'],
  queue: ['queue', 'async', 'background', 'process later', 'batch'],
};

function has(text, list) {
  return list.some((k) => text.includes(k));
}

/**
 * @param {string} problem free-text problem description
 * @returns {object} analysis matching the shared schema
 */
function analyzeLocally(problem) {
  const text = (problem || '').toLowerCase();

  const needs = {
    images: has(text, KEYWORDS.images),
    video: has(text, KEYWORDS.video),
    documents: has(text, KEYWORDS.documents),
    ai: has(text, KEYWORDS.ai),
    search: has(text, KEYWORDS.search),
    auth: has(text, KEYWORDS.auth),
    realtime: has(text, KEYWORDS.realtime),
    relational: has(text, KEYWORDS.relational),
    scale: has(text, KEYWORDS.scale),
    notify: has(text, KEYWORDS.notify),
    queue: has(text, KEYWORDS.queue),
  };

  const recommendations = [];
  const push = (key, purpose, why, match, alternative) => {
    const svc = SERVICES[key];
    if (!svc) return;
    recommendations.push({
      service: svc.name,
      category: svc.category,
      purpose,
      why,
      alternative: alternative || (svc.alternatives[0] || 'None'),
      tradeoff: `${svc.name} is a strong default here. Consider ${svc.alternatives[0] || 'alternatives'} if your needs change.`,
      match,
    });
  };

  // Almost every web/app backend benefits from these:
  push('apigateway', 'Expose a secure HTTP API to the frontend', 'Managed API front door with throttling, auth and CORS so you do not run servers.', 90);
  push('lambda', 'Run backend processing logic', 'Serverless and well-suited to event and API-driven workloads; pay only for what you use.', 91);

  if (needs.images || needs.video) {
    push('s3', 'Store uploaded files (images/video)', 'Durable, scalable object storage that is inexpensive and easy to integrate.', 96, 'Amazon EFS');
  }
  if (needs.documents) {
    push('s3', 'Store uploaded documents', 'Durable object storage for PDFs and scans before processing.', 94, 'Amazon EFS');
    push('textract', 'Extract text and fields from documents', 'Purpose-built OCR for PDFs, forms and resumes without training a model.', 90);
  }
  if (needs.ai) {
    if (needs.images) {
      push('bedrock', 'Generate descriptions / understand images', 'Foundation models via API let you generate text about images without managing ML infrastructure.', 94, 'Amazon Rekognition');
    } else {
      push('bedrock', 'Generate AI text, summaries or recommendations', 'Access foundation models through a simple API; no ML infrastructure to run.', 93, 'Amazon SageMaker');
    }
  }
  if (needs.search) {
    push('opensearch', 'Full-text search over your data', 'Purpose-built search and analytics engine for relevant results at scale.', 82);
  }
  if (needs.relational) {
    push('aurora', 'Store relational/transactional data', 'SQL with joins and transactions, and it scales capacity automatically.', 85, 'Amazon RDS');
  } else {
    push('dynamodb', 'Store app data and saved results', 'Serverless NoSQL with fast, predictable performance and no servers to manage.', 89, 'Amazon RDS');
  }
  if (needs.auth) {
    push('cognito', 'Handle user sign-up and sign-in', 'Managed authentication and user pools so you do not build auth from scratch.', 87);
  }
  if (needs.queue) {
    push('sqs', 'Decouple and buffer background work', 'A managed queue smooths spikes and adds reliable retries between components.', 80);
  }
  if (needs.notify) {
    push('sns', 'Send notifications (email/SMS)', 'Simple pub/sub notifications and fan-out to users or other services.', 78);
  }
  if (needs.scale) {
    push('cloudfront', 'Deliver content fast worldwide', 'CDN caching reduces latency for a global audience and offloads origins.', 79);
  }

  // Always-on operational + security baseline.
  push('cloudwatch', 'Logging and monitoring', 'Centralized logs, metrics and alarms make debugging and operating the app possible.', 88);
  push('iam', 'Permissions and access control', 'Roles with least-privilege keep the system secure by default.', 85);

  // De-duplicate services (S3 may be added twice), keeping the highest match.
  const byService = new Map();
  for (const rec of recommendations) {
    const existing = byService.get(rec.service);
    if (!existing || rec.match > existing.match) byService.set(rec.service, rec);
  }
  const ranked = Array.from(byService.values()).sort((a, b) => b.match - a.match);

  const requirements = buildRequirements(needs);
  const architecture = buildArchitecture(ranked, needs);
  const checklist = buildChecklist(ranked);

  return {
    summary: buildSummary(needs),
    requirements,
    recommendations: ranked,
    architecture,
    checklist,
    engine: 'local',
  };
}

function buildSummary(needs) {
  const parts = [];
  if (needs.images) parts.push('image uploads');
  if (needs.video) parts.push('video handling');
  if (needs.documents) parts.push('document processing');
  if (needs.ai) parts.push('AI generation');
  if (needs.auth) parts.push('user accounts');
  if (needs.search) parts.push('search');
  if (needs.scale) parts.push('scaling for many users');
  const focus = parts.length ? parts.join(', ') : 'a web application backend';
  return `This looks like a project centered on ${focus}. The recommendations below favor serverless, beginner-friendly services so you can ship quickly without managing infrastructure.`;
}

function buildRequirements(needs) {
  const req = [];
  req.push({ type: 'compute', need: 'Run backend logic on demand', detail: 'Event/API-driven, no always-on servers required.' });
  if (needs.images || needs.video || needs.documents) {
    req.push({ type: 'storage', need: 'Store uploaded files', detail: 'Durable object storage for user uploads and artifacts.' });
  }
  req.push({ type: 'database', need: 'Persist application data', detail: needs.relational ? 'Relational data with transactions.' : 'Flexible, fast key-value/document storage.' });
  if (needs.ai) req.push({ type: 'ai', need: 'Generate or analyze content with AI', detail: 'Use managed AI so no ML infrastructure is required.' });
  req.push({ type: 'networking', need: 'Expose a secure API', detail: 'HTTP API with CORS and throttling.' });
  req.push({ type: 'security', need: 'Control access safely', detail: 'IAM roles with least-privilege; validate all input.' });
  if (needs.scale) req.push({ type: 'scalability', need: 'Handle growth', detail: 'Prefer managed, auto-scaling services and a CDN.' });
  return req;
}

function buildArchitecture(ranked, needs) {
  const names = new Set(ranked.map((r) => r.service));
  const nodes = ['User', 'Web App', 'Amazon API Gateway', 'AWS Lambda'];
  const leaves = [];
  if (names.has('Amazon S3')) leaves.push('Amazon S3');
  if (names.has('Amazon Bedrock')) leaves.push('Amazon Bedrock');
  if (names.has('Amazon Textract')) leaves.push('Amazon Textract');
  const db = names.has('Amazon Aurora Serverless') ? 'Amazon Aurora Serverless' : 'Amazon DynamoDB';

  const asciiLeaves = leaves.length ? leaves.join('     ') : db;
  const ascii = [
    'User',
    ' |',
    'Web App',
    ' |',
    'Amazon API Gateway',
    ' |',
    'AWS Lambda',
    leaves.length ? ' |----------|' : ' |',
    ` ${asciiLeaves}`,
    ' |',
    ` ${db}`,
  ].join('\n');

  return {
    ascii,
    nodes: nodes.concat(leaves, [db]),
    description: 'Requests flow from the web app through API Gateway to Lambda, which coordinates storage, AI and the database. This keeps the design simple and serverless.',
  };
}

function buildChecklist(ranked) {
  const steps = [
    'Create an AWS account and configure the AWS CLI with least-privilege credentials.',
    'Create a DynamoDB table to store saved project analyses.',
  ];
  const names = new Set(ranked.map((r) => r.service));
  if (names.has('Amazon S3')) steps.push('Create an S3 bucket for uploads and block public access.');
  if (names.has('Amazon Bedrock')) steps.push('Enable model access for Amazon Bedrock (e.g. an Amazon Nova model) in your region.');
  if (names.has('Amazon Textract')) steps.push('Confirm Amazon Textract is available in your region and grant Lambda permission.');
  steps.push('Write a Lambda function for your core logic and grant it least-privilege IAM permissions.');
  steps.push('Create an API Gateway HTTP API, connect it to Lambda, and configure CORS.');
  steps.push('Add CloudWatch logging and a basic alarm for errors.');
  steps.push('Build and deploy the frontend (e.g. S3 static hosting behind CloudFront).');
  steps.push('Test the end-to-end flow and handle errors with friendly retry messages.');
  return steps.map((text, i) => ({ step: i + 1, text, done: false }));
}

/**
 * Local fallback for the "Why not <X>?" feature.
 */
function whyNotLocally(chosenService, alternativeService, context) {
  const chosen = findService(chosenService);
  const alt = findService(alternativeService);
  const chosenName = chosen ? chosen.name : chosenService;
  const altName = alt ? alt.name : alternativeService;

  let explanation = `You picked ${chosenName}. ${altName} is a reasonable alternative, but for a beginner-friendly, serverless-first project ${chosenName} usually wins on simplicity and cost at low scale.`;
  let whenBetter = `${altName} becomes the better choice when your needs grow beyond what ${chosenName} is designed for.`;

  // A couple of common, high-value comparisons handled explicitly.
  const pair = `${chosenName}|${altName}`;
  if (/DynamoDB/i.test(chosenName) && /RDS|Aurora/i.test(altName)) {
    explanation = `DynamoDB is serverless NoSQL: no servers to manage, scales automatically, and is cheap at low traffic. It shines for simple key-value access patterns like saving and reopening projects.`;
    whenBetter = `Choose ${altName} when you need complex SQL queries, joins across many tables, strong multi-row transactions, or reporting/analytics. Relational databases fit data with lots of relationships better than DynamoDB.`;
  } else if (/Lambda/i.test(chosenName) && /Fargate|EC2/i.test(altName)) {
    explanation = `Lambda is ideal for short, event/API-driven tasks with zero server management and pay-per-use pricing.`;
    whenBetter = `Choose ${altName} for long-running processes, workloads exceeding Lambda's time/memory limits, or when you need full control over the runtime and networking.`;
  } else if (/S3/i.test(chosenName) && /EFS|EBS/i.test(altName)) {
    explanation = `S3 is object storage: cheap, durable, and perfect for uploads and static assets accessed over HTTP.`;
    whenBetter = `Choose ${altName} when your application needs a mountable POSIX file system with low-latency shared file access, not object storage.`;
  }

  return {
    chosen: chosenName,
    alternative: altName,
    explanation,
    whenBetter,
    context: context || '',
    engine: 'local',
  };
}

/**
 * Local fallback for the Architecture Review feature.
 */
function reviewArchitectureLocally(description) {
  const text = (description || '').toLowerCase();
  const findings = {
    unnecessary: [],
    missing: [],
    security: [],
    scalability: [],
    cost: [],
    alternatives: [],
  };

  if (!/iam|role|least privilege/.test(text)) {
    findings.security.push('No mention of IAM roles or least-privilege. Ensure each component has a scoped role rather than broad permissions.');
  }
  if (!/https|tls|encrypt/.test(text)) {
    findings.security.push('Confirm data is encrypted in transit (HTTPS/TLS) and at rest.');
  }
  if (!/cloudwatch|logging|monitor/.test(text)) {
    findings.missing.push('Add CloudWatch logging and alarms for observability.');
  }
  if (/ec2/.test(text) && !/load balancer|autoscal|asg/.test(text)) {
    findings.scalability.push('EC2 without an Auto Scaling Group or load balancer can become a bottleneck and single point of failure.');
    findings.alternatives.push('Consider AWS Lambda or Fargate to reduce operational overhead and scale automatically.');
    findings.cost.push('Always-on EC2 costs money even when idle; serverless can be cheaper for spiky traffic.');
  }
  if (/rds/.test(text) && !/multi-az|replica|backup/.test(text)) {
    findings.scalability.push('For RDS, consider Multi-AZ and read replicas for availability and read scaling.');
  }
  if (!/cache|cloudfront|elasticache/.test(text) && /web|api|users/.test(text)) {
    findings.cost.push('A CDN (CloudFront) or cache can cut cost and latency for repeated requests.');
  }
  if (/dynamodb/.test(text) && /join|report|analytics|sql/.test(text)) {
    findings.alternatives.push('If you need SQL joins or reporting, a relational store (Aurora/RDS) may fit better than DynamoDB.');
  }
  if (findings.missing.length === 0) findings.missing.push('No obvious missing components detected from the description provided.');
  if (findings.unnecessary.length === 0) findings.unnecessary.push('No clearly unnecessary services detected. Remove anything not tied to a requirement.');

  return {
    summary: 'Automated review based on your description. This is guidance, not a substitute for a full Well-Architected review.',
    findings,
    engine: 'local',
  };
}

function findService(query) {
  if (!query) return null;
  const q = String(query).toLowerCase().replace(/^(amazon|aws)\s+/, '').replace(/\s+/g, '');
  for (const key of Object.keys(SERVICES)) {
    const svc = SERVICES[key];
    const nameKey = svc.name.toLowerCase().replace(/^(amazon|aws)\s+/, '').replace(/\s+/g, '');
    if (key === q || nameKey === q || nameKey.includes(q) || q.includes(key)) return svc;
  }
  return null;
}

module.exports = {
  analyzeLocally,
  whyNotLocally,
  reviewArchitectureLocally,
};
