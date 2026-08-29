# AWS Service Picker

> Describe your problem. Discover the right AWS services.

An AI-powered web app for students and developers. Describe what you want to
build in plain language, and it analyzes your requirements and recommends the
most appropriate AWS services — with reasoning, alternatives, tradeoffs, a
simple architecture, and an implementation checklist.

Built for the **AWS Summer Build Showcase**.

**Live app:** https://d3fv3i64u2ywb8.cloudfront.net
**API endpoint:** https://6j8rj9ig3b.execute-api.us-east-1.amazonaws.com

---

## Table of contents

- [Project overview](#project-overview)
- [The problem](#the-problem)
- [The solution](#the-solution)
- [Features](#features)
- [Architecture](#architecture)
- [AWS services used](#aws-services-used)
- [AI workflow](#ai-workflow)
- [Project structure](#project-structure)
- [Setup instructions](#setup-instructions)
- [Environment variables](#environment-variables)
- [IAM requirements](#iam-requirements)
- [Testing](#testing)
- [Deployment](#deployment)
- [Demo instructions](#demo-instructions)
- [Limitations](#limitations)
- [Future improvements](#future-improvements)

---

## Project overview

AWS Service Picker turns a plain-language project description into a practical,
beginner-friendly AWS plan. Instead of dumping a list of services, it reasons
about your compute, storage, database, AI, networking, security, and
scalability needs, then recommends only what is relevant, ranked by fit.

The core transformation:

```
Problem → Requirements → AWS Services → Reasoning → Architecture → Build Plan
```

## The problem

AWS has hundreds of services. For a student or a developer new to the cloud,
choosing the right ones is overwhelming. Tutorials show *how* to use a service
but rarely explain *why* to pick it over an alternative, or how the pieces fit
together. People end up over-engineering, picking the wrong database, or missing
security and cost basics.

## The solution

A guided tool that:

1. **Analyzes** a plain-language description of what you want to build.
2. **Recommends** only the relevant AWS services, ranked by how well they fit.
3. **Explains why** each service was chosen, in beginner-friendly language.
4. **Shows alternatives and tradeoffs** so you understand the decision.
5. **Generates a simple architecture** diagram and description.
6. **Generates an implementation checklist** you can actually follow.
7. **Saves projects** so you can reopen them later.

It also includes a **"Why not?"** feature (ask why a service was chosen over an
alternative) and an **Architecture Review** feature (paste an existing setup and
get feedback on unnecessary services, gaps, security, scalability, and cost).

## Features

- **Service Picker** — describe a problem, get ranked recommendations.
- **Reasoning-first output** — every service explains *why*, plus alternative + tradeoff + a match score.
- **Simple architecture** — an ASCII diagram and description generated from the chosen services.
- **Implementation checklist** — a step-by-step build plan (tick off steps as you go).
- **"Why not?"** — ask "Why DynamoDB and not RDS?" and get the honest tradeoff.
- **Architecture Review** — findings across unnecessary services, missing services, security, scalability, cost, and better alternatives.
- **My Projects** — save analyses to DynamoDB and reopen them.
- **Try Demo** — one click runs a full example end to end.
- **Offline mode** — a deterministic rule-based engine keeps the app working even without Bedrock access (great for demos).
- **Responsive, developer-focused UI** — not a generic chatbot.

## Architecture

A full, editable diagram is in [`docs/architecture.drawio`](docs/architecture.drawio)
— open it at [draw.io / diagrams.net](https://app.diagrams.net) or with the
draw.io VS Code extension.

```
                 User
                  |
               Web App  (static site: S3 + CloudFront, or local dev server)
                  |
          Amazon API Gateway  (HTTP API, CORS)
                  |
              AWS Lambda  (Node.js router + handlers)
        /         |          \
   Amazon      Amazon       Amazon
     S3        Bedrock     DynamoDB
 (uploads)   (Nova model)  (projects)
                  |
            Amazon CloudWatch  (logs, metrics, alarm)
```

- The **frontend** is a static site and never holds AWS credentials.
- **API Gateway** is the single public entry point with CORS and throttling.
- **Lambda** runs all logic and calls Bedrock/DynamoDB using an IAM role.
- **Bedrock (Amazon Nova)** performs the AI analysis.
- **DynamoDB** persists saved projects.
- **CloudWatch** captures structured logs and an error alarm.

## AWS services used

| Service | Role in this app |
| --- | --- |
| **AWS Lambda** | Runs the API logic (analyze, why-not, review, project CRUD). |
| **Amazon API Gateway** (HTTP API) | Public HTTPS endpoint with CORS. |
| **Amazon Bedrock** (Amazon Nova) | Generative AI that produces the analysis. |
| **Amazon DynamoDB** | Stores saved project analyses. |
| **Amazon CloudWatch** | Structured logging, metrics, and an error alarm. |
| **AWS IAM** | Least-privilege roles for the Lambda function. |
| **Amazon S3 / CloudFront** | (Optional) Static hosting + CDN for the frontend. |

## AI workflow

1. The user submits a problem description to `POST /api/analyze`.
2. Lambda validates the input (length, non-empty).
3. Lambda calls **Amazon Bedrock** using the Converse API with an **Amazon Nova**
   model. A system prompt:
   - grounds the model with a curated AWS knowledge base to reduce hallucination,
   - instructs it to recommend only relevant services and avoid over-engineering,
   - requires a strict JSON response (summary, requirements, ranked
     recommendations, architecture, checklist).
4. The JSON is parsed defensively (code-fence stripping, object extraction).
5. If Bedrock is unavailable, throttled, or returns an unusable response, the
   request **falls back to a deterministic local analyzer** so the user still
   gets a complete result.
6. The result is returned to the frontend and rendered.

The **"Why not?"** and **Architecture Review** features follow the same
pattern: a focused system prompt, strict JSON output, and a local fallback.

## Project structure

```
aws-service-picker/
├── backend/
│   ├── src/
│   │   ├── app.js            # Lambda router (API Gateway entry point)
│   │   ├── handlers.js       # Route handlers + error handling
│   │   └── lib/
│   │       ├── bedrock.js        # Amazon Bedrock (Nova) integration
│   │       ├── localAnalyzer.js  # Offline rule-based fallback engine
│   │       ├── knowledgeBase.js  # Curated AWS service facts
│   │       ├── repository.js     # DynamoDB persistence (+ in-memory dev mode)
│   │       ├── http.js           # CORS + JSON response helpers
│   │       ├── validate.js       # Input validation
│   │       └── logger.js         # Structured CloudWatch logging
│   ├── test/run-tests.js     # Lightweight test suite (no framework)
│   ├── local-server.js       # Express dev server (serves frontend + API)
│   └── package.json
├── frontend/
│   ├── index.html            # Single-page app
│   ├── styles.css            # Dark, developer-focused, responsive design
│   ├── app.js                # UI logic + API calls
│   └── config.js             # API_BASE + demo prompt (no secrets)
├── infra/
│   ├── template.yaml         # AWS SAM template (Lambda, API GW, DynamoDB, IAM)
│   ├── samconfig.toml        # SAM deploy defaults
│   └── deploy-frontend.md    # Static hosting instructions
├── docs/
│   └── showcase.md           # Showcase writeup
├── .env.example
├── .gitignore
└── README.md
```

## Setup instructions

### Prerequisites

- [Node.js](https://nodejs.org/) 18+ (20 recommended).
- (For deployment) an AWS account, the [AWS CLI](https://aws.amazon.com/cli/),
  and the [AWS SAM CLI](https://docs.aws.amazon.com/serverless-application-model/latest/developerguide/install-sam-cli.html).
- (For live AI) **Amazon Bedrock model access** enabled for an Amazon Nova model
  in your region.

### Run locally (offline, no AWS needed)

```bash
cd backend
npm install
npm start
```

Then open <http://localhost:3000>. This runs in **offline mode** by default
(`FORCE_LOCAL=true`, `USE_MEMORY_DB=true`), so the full flow works without any
AWS setup — perfect for demos.

### Run locally against real Bedrock + DynamoDB

1. Configure AWS credentials (`aws configure`) with permission to invoke Bedrock
   and use your DynamoDB table.
2. Set environment variables (see below), especially `FORCE_LOCAL=false` and
   `USE_MEMORY_DB=false`, plus `PROJECTS_TABLE` and `AWS_REGION`.
3. `npm start` in `backend/`.

## Environment variables

See [`.env.example`](.env.example). Key variables:

| Variable | Where | Description |
| --- | --- | --- |
| `PROJECTS_TABLE` | Lambda | DynamoDB table name for saved projects. |
| `BEDROCK_MODEL_ID` | Lambda | Bedrock model, e.g. `amazon.nova-lite-v1:0`. |
| `AWS_REGION` | Lambda | Region for Bedrock + DynamoDB. |
| `ALLOWED_ORIGIN` | Lambda | CORS origin (`*` for demo, your domain in prod). |
| `FORCE_LOCAL` | Lambda | `true` uses the offline engine instead of Bedrock. |
| `USE_MEMORY_DB` | Local dev only | `true` stores projects in memory. |
| `PORT` | Local dev only | Dev server port (default 3000). |

**AWS credentials are never placed in application code or the frontend.** They
come from the standard AWS credential chain (IAM role in Lambda; `aws configure`
locally).

## IAM requirements

The Lambda execution role uses **least-privilege** permissions (defined in
`infra/template.yaml`):

- **DynamoDB** — CRUD only on this app's table (via `DynamoDBCrudPolicy` scoped
  to `PROJECTS_TABLE`).
- **Amazon Bedrock** — `bedrock:InvokeModel`, `InvokeModelWithResponseStream`,
  `Converse`, `ConverseStream`, scoped to
  `arn:aws:bedrock:<region>::foundation-model/*`.
- **CloudWatch Logs** — created automatically by SAM for the function's log group.

No wildcard admin permissions are used.

## Testing

A dependency-free test suite exercises the analysis engine, validation, error
handling, and the full save/list/get project flow in offline mode:

```bash
cd backend
npm test
```

Expected: all tests pass (17 tests covering recommendations, ranking,
deduplication, "why not", architecture review, validation, routing, and project
persistence).

## Deployment

### Backend (SAM)

```bash
cd infra
sam build
sam deploy --guided        # first time; accept defaults or override params
```

Useful parameter overrides:

```bash
sam deploy \
  --parameter-overrides \
    BedrockModelId=amazon.nova-pro-v1:0 \
    AllowedOrigin=https://your-site.com \
    ForceLocal=false
```

After deploy, note the **`ApiUrl`** output.

### Frontend (static hosting)

Option A — automated (CloudFormation): a ready-made template provisions a
private S3 bucket + CloudFront distribution with Origin Access Control (the
bucket is never public):

```bash
cd infra
aws cloudformation deploy \
  --template-file hosting.yaml \
  --stack-name aws-service-picker-hosting \
  --region us-east-1

# Note the outputs (BucketName, SiteUrl), then upload the frontend:
aws s3 sync ../frontend s3://<BucketName> --delete
```

Put the API `ApiUrl` into `frontend/config.js` (`API_BASE`) before uploading,
then lock CORS down to your CloudFront domain:

```bash
sam deploy --parameter-overrides AllowedOrigin=https://<your-cloudfront-domain>
```

Option B — manual: follow [`infra/deploy-frontend.md`](infra/deploy-frontend.md).

## Demo instructions

- **Fastest:** run locally (`cd backend && npm start`) and open
  <http://localhost:3000>. Click **Try Demo**.
- The demo prompt is:
  > "I want to build an AI application where students upload resumes and receive
  > personalized career suggestions."
- The app generates recommended services, reasoning, alternatives, an
  architecture, and an implementation checklist.
- Try the **"Why not?"** button on a recommendation (e.g. DynamoDB → "Why not
  RDS?").
- Try **Architecture Review** with a description like:
  > "We run a web API on two EC2 instances behind an ALB, using RDS MySQL. Users
  > upload files stored on the instances."

## Limitations

- Recommendations are guidance for learning, not a substitute for the AWS
  [Well-Architected Framework](https://aws.amazon.com/architecture/well-architected/)
  or professional review.
- The offline engine uses keyword matching, so it is less nuanced than Bedrock.
- Projects are stored without per-user authentication (single shared space).
  Add Amazon Cognito for multi-user scenarios.
- The knowledge base covers common services, not the entire AWS catalog.
- Bedrock model availability and pricing vary by region.

## Future improvements

- Add Amazon Cognito authentication and per-user project isolation.
- Cost estimation per recommended service.
- Export a project as a downloadable PDF or Infrastructure-as-Code starter.
- Retrieval-augmented generation over official AWS docs for deeper grounding.
- Diagram rendering (draw.io / Mermaid) instead of ASCII.
- Multi-language support.

---

## License

MIT. See headers in source files. This project uses AWS service names and
trademarks for descriptive purposes only.
