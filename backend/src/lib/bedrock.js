'use strict';

const {
  BedrockRuntimeClient,
  ConverseCommand,
} = require('@aws-sdk/client-bedrock-runtime');

const { SERVICES } = require('./knowledgeBase');

/**
 * Amazon Bedrock integration using the Converse API with an Amazon Nova model.
 *
 * The Converse API gives a consistent request/response shape across models, so
 * switching Nova tiers (micro/lite/pro) only requires changing an env var.
 *
 * All model output is requested as strict JSON and then defensively parsed, so
 * a single malformed response cannot crash the request path.
 */

const REGION = process.env.AWS_REGION || 'us-east-1';
// Nova models are the default; can be overridden per environment.
const MODEL_ID = process.env.BEDROCK_MODEL_ID || 'amazon.nova-lite-v1:0';

let client;
function getClient() {
  if (!client) client = new BedrockRuntimeClient({ region: REGION });
  return client;
}

// A compact, model-friendly view of the knowledge base to ground responses.
function knowledgeBaseText() {
  return Object.values(SERVICES)
    .map((s) => `- ${s.name} (${s.category}): ${s.summary} Good for: ${s.goodFor.join(', ')}. Alternatives: ${s.alternatives.join(', ') || 'none'}.`)
    .join('\n');
}

const SYSTEM_PROMPT = `You are an expert, friendly AWS solutions architect who helps students and beginner developers.
Your job is to turn a plain-language problem into a small, practical set of AWS service recommendations.

Rules:
- Recommend ONLY services relevant to the described problem. Do not list every AWS service.
- Prefer simple, serverless, beginner-friendly designs. Avoid over-engineering.
- Rank recommendations by how well they fit (a "match" percentage from 60-99).
- For each service explain WHY in plain language, give one realistic ALTERNATIVE and its TRADEOFF.
- Produce a simple architecture and a step-by-step implementation checklist.
- Use accurate AWS facts. Here is a grounding knowledge base you should rely on:
${knowledgeBaseText()}

You MUST respond with ONLY valid minified JSON (no markdown, no commentary) matching exactly this schema:
{
  "summary": string,
  "requirements": [{"type": string, "need": string, "detail": string}],
  "recommendations": [{"service": string, "category": string, "purpose": string, "why": string, "alternative": string, "tradeoff": string, "match": number}],
  "architecture": {"ascii": string, "nodes": [string], "description": string},
  "checklist": [{"step": number, "text": string, "done": false}]
}`;

async function converseJson({ system, userText, maxTokens = 2500 }) {
  const command = new ConverseCommand({
    modelId: MODEL_ID,
    system: [{ text: system }],
    messages: [{ role: 'user', content: [{ text: userText }] }],
    inferenceConfig: { maxTokens, temperature: 0.4, topP: 0.9 },
  });

  const response = await getClient().send(command);
  const parts = response.output?.message?.content || [];
  const raw = parts.map((p) => p.text || '').join('').trim();
  return parseJsonLoose(raw);
}

/**
 * Models sometimes wrap JSON in prose or code fences. Extract the JSON object
 * defensively before parsing.
 */
function parseJsonLoose(raw) {
  if (!raw) throw new Error('Empty model response');
  let text = raw.trim();
  // Strip code fences if present.
  const fence = text.match(/```(?:json)?\s*([\s\S]*?)```/i);
  if (fence) text = fence[1].trim();
  // Grab the outermost JSON object.
  const start = text.indexOf('{');
  const end = text.lastIndexOf('}');
  if (start !== -1 && end !== -1 && end > start) {
    text = text.slice(start, end + 1);
  }
  return JSON.parse(text);
}

async function analyzeWithBedrock(problem) {
  const userText = `A user wants to build the following. Analyze it and respond with the JSON schema.\n\nProblem:\n"""${problem}"""`;
  const result = await converseJson({ system: SYSTEM_PROMPT, userText });
  result.engine = 'bedrock';
  return result;
}

const WHY_NOT_SYSTEM = `You are a friendly AWS solutions architect helping a beginner understand a design decision.
Explain in plain language why the chosen service is a good default and precisely when the alternative would be the better pick.
Respond with ONLY valid minified JSON matching:
{"chosen": string, "alternative": string, "explanation": string, "whenBetter": string}`;

async function whyNotWithBedrock(chosenService, alternativeService, context) {
  const userText = `The user chose "${chosenService}" and asks "Why not ${alternativeService}?".${context ? ` Context: ${context}` : ''} Explain the tradeoff.`;
  const result = await converseJson({ system: WHY_NOT_SYSTEM, userText, maxTokens: 800 });
  result.engine = 'bedrock';
  result.context = context || '';
  return result;
}

const REVIEW_SYSTEM = `You are an AWS solutions architect performing a lightweight architecture review for a beginner.
Given a description of an existing AWS architecture, identify concrete, actionable findings.
Be specific and constructive. Do not invent services the user did not mention unless recommending an addition.
Respond with ONLY valid minified JSON matching:
{"summary": string, "findings": {"unnecessary": [string], "missing": [string], "security": [string], "scalability": [string], "cost": [string], "alternatives": [string]}}`;

async function reviewArchitectureWithBedrock(description) {
  const userText = `Review this AWS architecture description and return the JSON findings.\n\n"""${description}"""`;
  const result = await converseJson({ system: REVIEW_SYSTEM, userText, maxTokens: 1500 });
  result.engine = 'bedrock';
  return result;
}

module.exports = {
  analyzeWithBedrock,
  whyNotWithBedrock,
  reviewArchitectureWithBedrock,
  MODEL_ID,
};
