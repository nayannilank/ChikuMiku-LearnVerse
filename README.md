# ChikuMiku LearnVerse

A subject-agnostic learning platform for children. Learners enroll in multiple
subjects (Kannada, Hindi, English, Maths, Science, Computers), photograph
textbook pages to ingest chapter content via OCR, and ask chapter-grounded
questions. Progress is tracked independently per subject.

One Expo codebase serves **Android** and **Web** today and is **iOS-ready**.
The backend is **AWS serverless** in `ap-south-1`, provisioned with **AWS CDK**
and deployed via **GitHub Actions**.

## Architecture

```
Expo app (Android / Web / future iOS)
  -> Amplify Auth ............ Amazon Cognito (JWT)
  -> react-query + fetch ..... API Gateway (HTTP API, JWT authorizer)
                                 -> AWS Lambda (Node 20, internal router)
                                      -> DynamoDB (single table, on-demand)
                                      -> S3 (page images, presigned URLs)
                                      -> Secrets Manager (OpenAI key)
                                      -> OpenAI gpt-4o-mini (OCR + Q&A)
Web is hosted on S3 + CloudFront.
```

All AWS resources live in `ap-south-1`. Only extracted text and page images sent
for OCR/Q&A leave the region (to the OpenAI API in the US) — accepted trade-off.

### Cost & NFR notes
- Serverless everywhere (Lambda, DynamoDB on-demand, S3, CloudFront, Cognito) —
  scales to ~zero when idle; comfortably handles 500-1000 users.
- `gpt-4o-mini`; OCR is cached per page (never re-run); images downscaled
  client-side; S3 lifecycle moves cold pages to Infrequent Access after 30 days.
- iOS extensibility: standard HTTP/JSON API + Cognito JWTs, shared business
  logic in `lib/`, no Android-only dependencies.

## Repo layout
- `app/` — Expo Router screens (auth, tabs, subject, chapter)
- `components/`, `lib/` — shared UI and platform-agnostic logic (auth, api, image)
- `infra/` — AWS CDK app (`lib/learnverse-stack.ts`) + Lambda (`lambda/api/`)
- `.github/workflows/` — CI + deploy pipelines

## Prerequisites
- Node 20+, an AWS account, and the OpenAI API key.
- AWS CLI configured locally for the first deploy (CI uses OIDC afterward).

## 1. Deploy the backend
```bash
cd infra
npm install
npx cdk bootstrap            # once per account/region
export CDK_DEFAULT_REGION=ap-south-1
npx cdk deploy
```
Note the stack outputs: `UserPoolId`, `UserPoolClientId`, `ApiBaseUrl`,
`WebBucketName`, `DistributionId`, `WebUrl`, `OpenAiSecretName`.

Set the OpenAI key (never committed, never shipped to clients):
```bash
aws secretsmanager put-secret-value \
  --secret-id chikumiku/openai \
  --secret-string '{"OPENAI_API_KEY":"sk-..."}' \
  --region ap-south-1
```

## 2. Configure & run the app
```bash
cp .env.example .env   # fill in values from the CDK outputs
npm install
npm run start          # press w for web, a for Android (Expo Go / dev build)
```

## 3. CI/CD (GitHub Actions)
Pipelines: `ci.yml` (typecheck/lint), `deploy-backend.yml` (CDK),
`deploy-web.yml` (S3 + CloudFront), `build-android.yml` (EAS).

One-time setup:
1. Create a GitHub OIDC identity provider + IAM deploy role in AWS; set repo
   secret `AWS_DEPLOY_ROLE_ARN`.
2. Add repo secrets from the CDK outputs: `EXPO_PUBLIC_COGNITO_USER_POOL_ID`,
   `EXPO_PUBLIC_COGNITO_USER_POOL_CLIENT_ID`, `EXPO_PUBLIC_API_BASE_URL`,
   `WEB_BUCKET_NAME`, `CLOUDFRONT_DISTRIBUTION_ID`, and `EXPO_TOKEN` (for EAS).

## Status
MVP: auth + multi-subject enrollment + per-subject progress, photo OCR
ingestion, and chapter Q&A. Deferred: pronunciation practice, grammar
exercises, and revision/test-prep tools (see `docs/requirements.md`).
