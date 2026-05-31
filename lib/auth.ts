import { Amplify } from "aws-amplify";
import {
  confirmSignUp,
  fetchAuthSession,
  getCurrentUser,
  resendSignUpCode,
  signIn as amplifySignIn,
  signOut as amplifySignOut,
  signUp as amplifySignUp,
} from "aws-amplify/auth";

import { config } from "./config";

/**
 * Configure Amplify Auth against the Cognito User Pool. Amplify persists the
 * session automatically (localStorage on web, AsyncStorage on native), which
 * satisfies the "sessions persist across visits" requirement. Cognito issues
 * standard JWTs, keeping auth platform-agnostic for a future iOS client.
 */
export function configureAuth(): void {
  Amplify.configure({
    Auth: {
      Cognito: {
        userPoolId: config.cognito.userPoolId,
        userPoolClientId: config.cognito.userPoolClientId,
      },
    },
  });
}

export async function signUp(email: string, password: string, displayName: string) {
  return amplifySignUp({
    username: email,
    password,
    options: { userAttributes: { email, name: displayName } },
  });
}

export async function confirmSignUpCode(email: string, code: string) {
  return confirmSignUp({ username: email, confirmationCode: code });
}

export async function resendCode(email: string) {
  return resendSignUpCode({ username: email });
}

export async function signIn(email: string, password: string) {
  return amplifySignIn({ username: email, password });
}

export async function signOut() {
  return amplifySignOut();
}

export async function getCurrentUserOrNull() {
  try {
    return await getCurrentUser();
  } catch {
    return null;
  }
}

/** Returns the Cognito ID token used as the API Gateway bearer token, or null. */
export async function getIdToken(): Promise<string | null> {
  try {
    const session = await fetchAuthSession();
    return session.tokens?.idToken?.toString() ?? null;
  } catch {
    return null;
  }
}
