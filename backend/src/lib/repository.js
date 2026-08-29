'use strict';

const { randomUUID } = require('crypto');
const { DynamoDBClient } = require('@aws-sdk/client-dynamodb');
const {
  DynamoDBDocumentClient,
  PutCommand,
  GetCommand,
  ScanCommand,
} = require('@aws-sdk/lib-dynamodb');

/**
 * DynamoDB persistence for saved project analyses.
 *
 * Table schema (single-table, simple):
 *   Partition key: projectId (string)
 *
 * We use a Scan for listing because this is a small, single-user showcase app.
 * For multi-user production you would add a userId partition key and Query
 * instead of Scan.
 */

const REGION = process.env.AWS_REGION || 'us-east-1';
const TABLE_NAME = process.env.PROJECTS_TABLE || 'AwsServicePickerProjects';

// When true (local dev / demo without AWS), persist in memory instead of
// DynamoDB so the full save/list/reopen flow still works.
const USE_MEMORY = String(process.env.USE_MEMORY_DB || '').toLowerCase() === 'true';
const memoryStore = new Map();

let doc;
function getDoc() {
  if (!doc) {
    const raw = new DynamoDBClient({ region: REGION });
    doc = DynamoDBDocumentClient.from(raw, {
      marshallOptions: { removeUndefinedValues: true },
    });
  }
  return doc;
}

async function saveProject(project) {
  const now = new Date().toISOString();
  const item = {
    projectId: project.projectId || randomUUID(),
    name: project.name || 'Untitled project',
    problem: project.problem || '',
    requirements: project.requirements || [],
    recommendations: project.recommendations || [],
    architecture: project.architecture || {},
    checklist: project.checklist || [],
    summary: project.summary || '',
    engine: project.engine || 'unknown',
    createdAt: project.createdAt || now,
    updatedAt: now,
  };

  if (USE_MEMORY) {
    memoryStore.set(item.projectId, item);
    return item;
  }

  await getDoc().send(
    new PutCommand({ TableName: TABLE_NAME, Item: item })
  );
  return item;
}

async function getProject(projectId) {
  if (USE_MEMORY) {
    return memoryStore.get(projectId) || null;
  }
  const res = await getDoc().send(
    new GetCommand({ TableName: TABLE_NAME, Key: { projectId } })
  );
  return res.Item || null;
}

async function listProjects(limit = 50) {
  if (USE_MEMORY) {
    const items = Array.from(memoryStore.values()).map((p) => ({
      projectId: p.projectId,
      name: p.name,
      problem: p.problem,
      createdAt: p.createdAt,
      updatedAt: p.updatedAt,
      engine: p.engine,
    }));
    items.sort((a, b) => String(b.createdAt).localeCompare(String(a.createdAt)));
    return items.slice(0, limit);
  }
  // Return a lightweight summary for the list view.
  const res = await getDoc().send(
    new ScanCommand({
      TableName: TABLE_NAME,
      ProjectionExpression: 'projectId, #n, problem, createdAt, updatedAt, engine',
      ExpressionAttributeNames: { '#n': 'name' },
      Limit: limit,
    })
  );
  const items = res.Items || [];
  items.sort((a, b) => String(b.createdAt).localeCompare(String(a.createdAt)));
  return items;
}

module.exports = {
  saveProject,
  getProject,
  listProjects,
  TABLE_NAME,
};
