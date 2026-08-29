'use strict';

/**
 * A curated knowledge base of common AWS services.
 *
 * This is used for two purposes:
 *  1. To ground the Bedrock model with accurate, beginner-friendly facts so it
 *     does not hallucinate service capabilities.
 *  2. As a deterministic local fallback (demo/offline mode) when Bedrock is not
 *     reachable, so the app still demonstrates the full user flow.
 *
 * Keeping this small and focused (not "every AWS service") is intentional:
 * the goal is relevant, beginner-friendly recommendations, not completeness.
 */

const SERVICES = {
  s3: {
    name: 'Amazon S3',
    category: 'storage',
    summary: 'Scalable object storage for files, images, backups and static assets.',
    goodFor: ['storing uploaded files', 'images', 'video', 'static website hosting', 'data lakes', 'artifacts'],
    alternatives: ['Amazon EFS', 'Amazon EBS'],
  },
  dynamodb: {
    name: 'Amazon DynamoDB',
    category: 'database',
    summary: 'Fully managed serverless NoSQL key-value database with single-digit millisecond latency.',
    goodFor: ['high-scale key-value access', 'session data', 'user profiles', 'event logs', 'serverless apps'],
    alternatives: ['Amazon RDS', 'Amazon Aurora Serverless', 'Amazon DocumentDB'],
  },
  rds: {
    name: 'Amazon RDS',
    category: 'database',
    summary: 'Managed relational databases (PostgreSQL, MySQL, etc.) with SQL and joins.',
    goodFor: ['relational data', 'complex queries', 'transactions', 'reporting'],
    alternatives: ['Amazon DynamoDB', 'Amazon Aurora'],
  },
  aurora: {
    name: 'Amazon Aurora Serverless',
    category: 'database',
    summary: 'MySQL/PostgreSQL-compatible relational database that scales capacity automatically.',
    goodFor: ['relational data with variable traffic', 'transactions', 'auto-scaling SQL'],
    alternatives: ['Amazon RDS', 'Amazon DynamoDB'],
  },
  lambda: {
    name: 'AWS Lambda',
    category: 'compute',
    summary: 'Run code without managing servers. Pay only for compute time used.',
    goodFor: ['event-driven processing', 'API backends', 'lightweight workloads', 'glue logic'],
    alternatives: ['AWS Fargate', 'Amazon EC2'],
  },
  fargate: {
    name: 'AWS Fargate',
    category: 'compute',
    summary: 'Run containers without managing servers, for longer-running or heavier workloads.',
    goodFor: ['containerized apps', 'long-running processes', 'workloads over Lambda limits'],
    alternatives: ['AWS Lambda', 'Amazon EC2', 'Amazon ECS on EC2'],
  },
  ec2: {
    name: 'Amazon EC2',
    category: 'compute',
    summary: 'Virtual servers with full control over the operating system and runtime.',
    goodFor: ['full control', 'custom runtimes', 'legacy apps', 'steady heavy workloads'],
    alternatives: ['AWS Lambda', 'AWS Fargate'],
  },
  apigateway: {
    name: 'Amazon API Gateway',
    category: 'networking',
    summary: 'Managed front door for APIs: routing, throttling, auth and CORS for your backend.',
    goodFor: ['REST/HTTP APIs', 'exposing Lambda', 'throttling', 'API keys'],
    alternatives: ['AWS App Runner', 'Application Load Balancer'],
  },
  bedrock: {
    name: 'Amazon Bedrock',
    category: 'ai',
    summary: 'Access foundation models (text, image, embeddings) via API without managing ML infrastructure.',
    goodFor: ['generative AI', 'text generation', 'summarization', 'image understanding', 'RAG'],
    alternatives: ['Amazon SageMaker', 'Amazon Comprehend'],
  },
  rekognition: {
    name: 'Amazon Rekognition',
    category: 'ai',
    summary: 'Pre-trained image and video analysis: labels, faces, text and moderation.',
    goodFor: ['image labels', 'object detection', 'content moderation', 'face analysis'],
    alternatives: ['Amazon Bedrock', 'Amazon SageMaker'],
  },
  textract: {
    name: 'Amazon Textract',
    category: 'ai',
    summary: 'Extract text, forms and tables from scanned documents and PDFs.',
    goodFor: ['document parsing', 'reading PDFs', 'forms', 'resumes', 'invoices'],
    alternatives: ['Amazon Bedrock', 'Amazon Comprehend'],
  },
  comprehend: {
    name: 'Amazon Comprehend',
    category: 'ai',
    summary: 'Natural language processing: sentiment, entities, key phrases and language detection.',
    goodFor: ['sentiment analysis', 'entity extraction', 'text classification'],
    alternatives: ['Amazon Bedrock'],
  },
  sagemaker: {
    name: 'Amazon SageMaker',
    category: 'ai',
    summary: 'Build, train and deploy custom machine learning models end to end.',
    goodFor: ['custom ML models', 'training', 'specialized inference'],
    alternatives: ['Amazon Bedrock'],
  },
  cognito: {
    name: 'Amazon Cognito',
    category: 'security',
    summary: 'User sign-up, sign-in and access control for web and mobile apps.',
    goodFor: ['user authentication', 'sign-in', 'user pools', 'federated identity'],
    alternatives: ['Auth0', 'self-managed auth'],
  },
  cloudfront: {
    name: 'Amazon CloudFront',
    category: 'networking',
    summary: 'Global content delivery network (CDN) that caches content close to users.',
    goodFor: ['fast global delivery', 'caching static assets', 'fronting S3 websites'],
    alternatives: ['none needed for small apps'],
  },
  sqs: {
    name: 'Amazon SQS',
    category: 'integration',
    summary: 'Fully managed message queue to decouple and buffer work between components.',
    goodFor: ['decoupling', 'buffering spikes', 'async processing', 'retries'],
    alternatives: ['Amazon SNS', 'Amazon EventBridge'],
  },
  sns: {
    name: 'Amazon SNS',
    category: 'integration',
    summary: 'Pub/sub notifications and fan-out to email, SMS and other services.',
    goodFor: ['notifications', 'fan-out', 'alerts'],
    alternatives: ['Amazon SQS', 'Amazon EventBridge'],
  },
  eventbridge: {
    name: 'Amazon EventBridge',
    category: 'integration',
    summary: 'Serverless event bus to route events between AWS services and apps.',
    goodFor: ['event routing', 'scheduling', 'decoupled architectures'],
    alternatives: ['Amazon SNS', 'Amazon SQS'],
  },
  stepfunctions: {
    name: 'AWS Step Functions',
    category: 'integration',
    summary: 'Coordinate multiple Lambda functions and services into visual workflows.',
    goodFor: ['multi-step workflows', 'orchestration', 'retries and branching'],
    alternatives: ['direct Lambda chaining', 'Amazon EventBridge'],
  },
  cloudwatch: {
    name: 'Amazon CloudWatch',
    category: 'observability',
    summary: 'Logs, metrics, dashboards and alarms for monitoring your application.',
    goodFor: ['logging', 'metrics', 'alarms', 'debugging'],
    alternatives: ['third-party observability tools'],
  },
  iam: {
    name: 'AWS IAM',
    category: 'security',
    summary: 'Manage permissions with roles and least-privilege access policies.',
    goodFor: ['access control', 'roles', 'least privilege'],
    alternatives: [],
  },
  opensearch: {
    name: 'Amazon OpenSearch Service',
    category: 'database',
    summary: 'Search and analytics engine for full-text search and log analytics.',
    goodFor: ['full-text search', 'log analytics', 'vector search'],
    alternatives: ['Amazon RDS full-text', 'Amazon DynamoDB + filtering'],
  },
  efs: {
    name: 'Amazon EFS',
    category: 'storage',
    summary: 'Shared elastic file system that multiple compute instances can mount.',
    goodFor: ['shared file storage', 'POSIX file access'],
    alternatives: ['Amazon S3', 'Amazon EBS'],
  },
};

module.exports = { SERVICES };
