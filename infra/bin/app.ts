#!/usr/bin/env node
import * as cdk from "aws-cdk-lib";

import { LearnVerseStack } from "../lib/learnverse-stack";

const app = new cdk.App();

// Single region for all resources (NFR: ap-south-1 / Mumbai). Account is taken
// from the deploying credentials / CDK_DEFAULT_ACCOUNT.
new LearnVerseStack(app, "ChikuMikuLearnVerse", {
  env: {
    account: process.env.CDK_DEFAULT_ACCOUNT,
    region: process.env.CDK_DEFAULT_REGION ?? "ap-south-1",
  },
  description: "ChikuMiku LearnVerse serverless backend + web hosting (ap-south-1)",
});
