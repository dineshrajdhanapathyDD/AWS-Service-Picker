# AWS Service Picker — Showcase

> Describe your problem. Discover the right AWS services.

---

## 1. Vision & What It Does

AWS Service Picker helps students and new developers cross the hardest gap in
cloud computing: not *how* to use a service, but *which* services to use and
*why*.

You describe what you want to build in plain language — for example, "users
upload images and receive AI-generated descriptions." The app analyzes the
requirements (compute, storage, database, AI, networking, security,
scalability), then returns:

- a ranked list of **only the relevant AWS services**, each with a match score,
- a plain-language **reason** for every recommendation,
- an **alternative** and its **tradeoff**,
- a simple **architecture** diagram,
- a step-by-step **implementation checklist**.

It goes beyond a static list with two extra features:

- **"Why not?"** — ask why a service was chosen over an alternative (e.g. "Why
  DynamoDB and not RDS?") and get an honest, beginner-friendly tradeoff.
- **Architecture Review** — paste an existing AWS setup and get findings on
  unnecessary services, missing services, security, scalability, cost, and
  better alternatives.

The end-to-end transformation is:

```
Problem → Requirements → AWS Services → Reasoning → Architecture → Build Plan
```

## 2. How I Built It

- **Frontend:** a single-page app in plain HTML, CSS, and vanilla JavaScript —
  no framework and no build step, so it deploys as static files anywhere. The
  design is dark and developer-focused (deliberately not a generic chatbot),
  with sections for Home, Service Picker, Results, My Projects, and Architecture
  Review, and it is fully responsive.
- **Backend:** an AWS Lambda function (Node.js) behind an Amazon API Gateway
  HTTP API. A small router dispatches requests to focused handlers for analysis,
  "why not", architecture review, and project persistence.
- **AI:** Amazon Bedrock using an Amazon Nova model via the Converse API. The
  system prompt is grounded with a curated knowledge base of common AWS services
  to reduce hallucination, and it is required to return strict JSON that the app
  parses defensively.
- **Persistence:** Amazon DynamoDB stores saved projects (problem, requirements,
  recommendations, architecture, checklist, and created date).
- **Resilience:** a deterministic, rule-based fallback engine runs whenever
  Bedrock is unavailable, throttled, or returns an unusable response — so the
  full experience always works, including for offline demos.
- **Operations & security:** structured CloudWatch logging (no sensitive data),
  an error alarm, least-privilege IAM, input validation, configurable CORS, and
  friendly error/retry messages.
- **Infrastructure as code:** an AWS SAM template provisions the Lambda, API
  Gateway, DynamoDB table, log groups, alarm, and scoped IAM permissions.

I built it in stages: first the MVP (problem → Bedrock analysis →
recommendations → reasoning → architecture → build plan), then DynamoDB history
and Architecture Review, then UI polish and deployment configuration. I tested
the complete flow end to end before finishing.

## 3. AWS Services Used / Architecture Overview

An editable draw.io diagram is available at
[`architecture.drawio`](architecture.drawio) (open with
[diagrams.net](https://app.diagrams.net) or the draw.io VS Code extension).

```
                 User
                  |
               Web App  (static: Amazon S3 + CloudFront, or local dev server)
                  |
          Amazon API Gateway  (HTTP API, CORS, throttling)
                  |
              AWS Lambda  (Node.js router + handlers)
        /         |          \
   Amazon      Amazon       Amazon
     S3        Bedrock     DynamoDB
 (uploads)   (Nova model)  (projects)
                  |
            Amazon CloudWatch  (logs, metrics, alarm)
```

| Service | Role |
| --- | --- |
| AWS Lambda | Runs all backend logic. |
| Amazon API Gateway | Public HTTPS API with CORS. |
| Amazon Bedrock (Amazon Nova) | Generative AI analysis. |
| Amazon DynamoDB | Saved project storage. |
| Amazon CloudWatch | Logging, metrics, error alarm. |
| AWS IAM | Least-privilege access for Lambda. |
| Amazon S3 / CloudFront | Optional static hosting + CDN for the frontend. |

## 4. What I Learned

- **Grounding matters.** Giving the model a curated knowledge base and requiring
  strict JSON output produced far more reliable, beginner-friendly results than
  an open-ended prompt.
- **Design for failure.** Building a deterministic fallback made the app
  demo-proof: rate limits, missing model access, or timeouts degrade gracefully
  instead of breaking the experience.
- **Least privilege is easier when planned early.** Scoping the Lambda role to a
  single DynamoDB table and Bedrock model invocation kept the security surface
  small without slowing development.
- **Reasoning is the product.** The value is not the list of services — it is
  the *why*, the tradeoffs, and the "why not?" explanations that help a beginner
  actually learn.

## 5. App / Repository Link

- **Live app:** https://d3fv3i64u2ywb8.cloudfront.net
- **Repository:** _[add your public repository URL here]_

_(The live app is deployed on AWS. Add your public repository URL before
submitting.)_

## 6. Builder Inspiration

- **Builder:** _[add your name or handle here]_
- **Inspiration:** _[add a sentence or two on what inspired you here]_

_(Placeholders — replace before submitting. No names or URLs have been invented.)_
