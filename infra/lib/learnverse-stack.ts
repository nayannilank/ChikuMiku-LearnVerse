import * as path from "node:path";

import {
  CfnOutput,
  Duration,
  RemovalPolicy,
  Stack,
  StackProps,
  aws_apigatewayv2 as apigwv2,
  aws_apigatewayv2_authorizers as authorizers,
  aws_apigatewayv2_integrations as integrations,
  aws_cloudfront as cloudfront,
  aws_cloudfront_origins as origins,
  aws_cognito as cognito,
  aws_dynamodb as dynamodb,
  aws_lambda as lambda,
  aws_lambda_nodejs as nodejs,
  aws_s3 as s3,
  aws_secretsmanager as secretsmanager,
} from "aws-cdk-lib";
import { Construct } from "constructs";

const OPENAI_MODEL = "gpt-4o-mini";
const OPENAI_SECRET_NAME = "chikumiku/openai";

export class LearnVerseStack extends Stack {
  constructor(scope: Construct, id: string, props?: StackProps) {
    super(scope, id, props);

    // ---------------------------------------------------------------------
    // DynamoDB: single-table design, on-demand (pay-per-request) so it scales
    // to ~zero cost when idle and handles 500-1000 users without provisioning.
    // ---------------------------------------------------------------------
    const table = new dynamodb.Table(this, "Table", {
      tableName: "LearnVerse",
      partitionKey: { name: "PK", type: dynamodb.AttributeType.STRING },
      sortKey: { name: "SK", type: dynamodb.AttributeType.STRING },
      billingMode: dynamodb.BillingMode.PAY_PER_REQUEST,
      removalPolicy: RemovalPolicy.RETAIN,
      pointInTimeRecoverySpecification: { pointInTimeRecoveryEnabled: true },
    });
    // GSI1 lets us look up a chapter (and its owner) by chapterId alone.
    table.addGlobalSecondaryIndex({
      indexName: "GSI1",
      partitionKey: { name: "GSI1PK", type: dynamodb.AttributeType.STRING },
      sortKey: { name: "GSI1SK", type: dynamodb.AttributeType.STRING },
    });

    // ---------------------------------------------------------------------
    // S3: private bucket for textbook page images. Objects are namespaced by
    // owner uid; the client only ever touches them via presigned URLs.
    // ---------------------------------------------------------------------
    const imagesBucket = new s3.Bucket(this, "PageImages", {
      blockPublicAccess: s3.BlockPublicAccess.BLOCK_ALL,
      encryption: s3.BucketEncryption.S3_MANAGED,
      removalPolicy: RemovalPolicy.RETAIN,
      cors: [
        {
          allowedMethods: [s3.HttpMethods.PUT, s3.HttpMethods.GET],
          allowedOrigins: ["*"],
          allowedHeaders: ["*"],
          maxAge: 3000,
        },
      ],
      lifecycleRules: [
        // Cost: move rarely-accessed pages to cheaper storage after 30 days.
        {
          transitions: [
            { storageClass: s3.StorageClass.INFREQUENT_ACCESS, transitionAfter: Duration.days(30) },
          ],
        },
      ],
    });

    // ---------------------------------------------------------------------
    // Secret holding the OpenAI API key. Value is set out-of-band (never in
    // code or CI logs): aws secretsmanager put-secret-value ...
    // ---------------------------------------------------------------------
    const openaiSecret = new secretsmanager.Secret(this, "OpenAiSecret", {
      secretName: OPENAI_SECRET_NAME,
      description: "OpenAI API key for ChikuMiku OCR + Q&A Lambda",
    });

    // ---------------------------------------------------------------------
    // Cognito: email/password auth, self sign-up with email verification.
    // Issues standard JWTs -> platform-agnostic (web, Android, future iOS).
    // ---------------------------------------------------------------------
    const userPool = new cognito.UserPool(this, "UserPool", {
      userPoolName: "chikumiku-learners",
      selfSignUpEnabled: true,
      signInAliases: { email: true },
      autoVerify: { email: true },
      standardAttributes: { fullname: { required: false, mutable: true } },
      passwordPolicy: {
        minLength: 8,
        requireLowercase: true,
        requireDigits: true,
        requireUppercase: false,
        requireSymbols: false,
      },
      accountRecovery: cognito.AccountRecovery.EMAIL_ONLY,
      removalPolicy: RemovalPolicy.RETAIN,
    });

    const userPoolClient = userPool.addClient("WebClient", {
      authFlows: { userSrp: true, userPassword: true },
      // 30-day refresh token satisfies "session persists >= 30 days".
      refreshTokenValidity: Duration.days(30),
      accessTokenValidity: Duration.hours(1),
      idTokenValidity: Duration.hours(1),
      preventUserExistenceErrors: true,
    });

    // ---------------------------------------------------------------------
    // API Lambda: one Node function that handles all routes (internal router).
    // Cheaper and simpler than many functions at this scale; 30s timeout covers
    // OpenAI OCR/Q&A calls.
    // ---------------------------------------------------------------------
    const apiFn = new nodejs.NodejsFunction(this, "ApiFn", {
      entry: path.join(__dirname, "..", "lambda", "api", "index.ts"),
      handler: "handler",
      runtime: lambda.Runtime.NODEJS_20_X,
      memorySize: 512,
      timeout: Duration.seconds(30),
      environment: {
        TABLE_NAME: table.tableName,
        IMAGES_BUCKET: imagesBucket.bucketName,
        OPENAI_SECRET_NAME,
        OPENAI_MODEL,
      },
      bundling: { minify: true, sourceMap: false, target: "node20" },
    });

    table.grantReadWriteData(apiFn);
    imagesBucket.grantReadWrite(apiFn);
    openaiSecret.grantRead(apiFn);

    // ---------------------------------------------------------------------
    // HTTP API + Cognito JWT authorizer. A single catch-all route forwards to
    // the Lambda router; the authorizer enforces a valid Cognito token.
    // ---------------------------------------------------------------------
    const authorizer = new authorizers.HttpUserPoolAuthorizer("JwtAuthorizer", userPool, {
      userPoolClients: [userPoolClient],
    });

    const httpApi = new apigwv2.HttpApi(this, "HttpApi", {
      apiName: "chikumiku-api",
      corsPreflight: {
        allowOrigins: ["*"],
        allowMethods: [
          apigwv2.CorsHttpMethod.GET,
          apigwv2.CorsHttpMethod.POST,
          apigwv2.CorsHttpMethod.DELETE,
          apigwv2.CorsHttpMethod.OPTIONS,
        ],
        allowHeaders: ["authorization", "content-type"],
        maxAge: Duration.days(1),
      },
    });

    httpApi.addRoutes({
      path: "/{proxy+}",
      methods: [
        apigwv2.HttpMethod.GET,
        apigwv2.HttpMethod.POST,
        apigwv2.HttpMethod.DELETE,
      ],
      integration: new integrations.HttpLambdaIntegration("ApiIntegration", apiFn),
      authorizer,
    });

    // ---------------------------------------------------------------------
    // Web hosting: private S3 bucket fronted by CloudFront (SPA). CI syncs the
    // Expo web export to the bucket and invalidates the distribution.
    // ---------------------------------------------------------------------
    const webBucket = new s3.Bucket(this, "WebBucket", {
      blockPublicAccess: s3.BlockPublicAccess.BLOCK_ALL,
      encryption: s3.BucketEncryption.S3_MANAGED,
      removalPolicy: RemovalPolicy.RETAIN,
    });

    const distribution = new cloudfront.Distribution(this, "WebCdn", {
      defaultRootObject: "index.html",
      defaultBehavior: {
        origin: origins.S3BucketOrigin.withOriginAccessControl(webBucket),
        viewerProtocolPolicy: cloudfront.ViewerProtocolPolicy.REDIRECT_TO_HTTPS,
        cachePolicy: cloudfront.CachePolicy.CACHING_OPTIMIZED,
      },
      // SPA fallback so client-side routes resolve to index.html.
      errorResponses: [
        { httpStatus: 403, responseHttpStatus: 200, responsePagePath: "/index.html" },
        { httpStatus: 404, responseHttpStatus: 200, responsePagePath: "/index.html" },
      ],
    });

    // ---------------------------------------------------------------------
    // Outputs: feed these into the app's .env and CI secrets.
    // ---------------------------------------------------------------------
    new CfnOutput(this, "UserPoolId", { value: userPool.userPoolId });
    new CfnOutput(this, "UserPoolClientId", { value: userPoolClient.userPoolClientId });
    new CfnOutput(this, "ApiBaseUrl", { value: httpApi.apiEndpoint });
    new CfnOutput(this, "WebBucketName", { value: webBucket.bucketName });
    new CfnOutput(this, "DistributionId", { value: distribution.distributionId });
    new CfnOutput(this, "WebUrl", { value: `https://${distribution.distributionDomainName}` });
    new CfnOutput(this, "OpenAiSecretName", { value: OPENAI_SECRET_NAME });
  }
}
