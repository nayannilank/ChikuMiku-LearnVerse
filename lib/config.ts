/**
 * Client configuration sourced from EXPO_PUBLIC_* env vars (see .env.example).
 * These are all non-secret values produced by the CDK deploy.
 */
const required = (value: string | undefined, name: string): string => {
  if (!value) {
    // Surfaced early in dev so a missing .env is obvious rather than a vague
    // network/auth failure later.
    console.warn(`[config] Missing env var ${name}. Did you copy .env.example to .env?`);
  }
  return value ?? "";
};

export const config = {
  awsRegion: required(process.env.EXPO_PUBLIC_AWS_REGION, "EXPO_PUBLIC_AWS_REGION"),
  cognito: {
    userPoolId: required(
      process.env.EXPO_PUBLIC_COGNITO_USER_POOL_ID,
      "EXPO_PUBLIC_COGNITO_USER_POOL_ID",
    ),
    userPoolClientId: required(
      process.env.EXPO_PUBLIC_COGNITO_USER_POOL_CLIENT_ID,
      "EXPO_PUBLIC_COGNITO_USER_POOL_CLIENT_ID",
    ),
  },
  apiBaseUrl: required(process.env.EXPO_PUBLIC_API_BASE_URL, "EXPO_PUBLIC_API_BASE_URL").replace(
    /\/$/,
    "",
  ),
};
