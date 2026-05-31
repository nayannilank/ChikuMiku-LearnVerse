import { Link, useRouter } from "expo-router";
import { useState } from "react";
import { KeyboardAvoidingView, Platform, ScrollView, StyleSheet, Text, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";

import { Button, ErrorText, Field } from "../../components/ui";
import { confirmSignUpCode, resendCode, signUp } from "../../lib/auth";
import { useAuth } from "../../lib/auth-context";
import { theme } from "../../lib/theme";

export default function SignUpScreen() {
  const { signIn } = useAuth();
  const router = useRouter();
  const [step, setStep] = useState<"details" | "confirm">("details");
  const [displayName, setDisplayName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [code, setCode] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  const validatePassword = (p: string) =>
    p.length >= 8 && /[A-Za-z]/.test(p) && /\d/.test(p);

  const onRegister = async () => {
    setError(null);
    if (!validatePassword(password)) {
      setError("Password must be 8+ characters with at least one letter and one digit.");
      return;
    }
    setLoading(true);
    try {
      await signUp(email.trim(), password, displayName.trim() || "Learner");
      setStep("confirm");
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not register");
    } finally {
      setLoading(false);
    }
  };

  const onConfirm = async () => {
    setError(null);
    setLoading(true);
    try {
      await confirmSignUpCode(email.trim(), code.trim());
      await signIn(email.trim(), password);
      router.replace("/(tabs)");
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not confirm code");
    } finally {
      setLoading(false);
    }
  };

  return (
    <SafeAreaView style={styles.safe}>
      <KeyboardAvoidingView behavior={Platform.OS === "ios" ? "padding" : undefined} style={{ flex: 1 }}>
        <ScrollView contentContainerStyle={styles.container} keyboardShouldPersistTaps="handled">
          <View style={styles.header}>
            <Text style={styles.logo}>Join ChikuMiku</Text>
            <Text style={styles.subtitle}>
              {step === "details"
                ? "Create your learner account."
                : `Enter the 6-digit code we sent to ${email}.`}
            </Text>
          </View>

          {step === "details" ? (
            <View style={styles.form}>
              <Field label="Name" value={displayName} onChangeText={setDisplayName} placeholder="Your name" />
              <Field
                label="Email"
                value={email}
                onChangeText={setEmail}
                autoCapitalize="none"
                keyboardType="email-address"
                placeholder="you@example.com"
              />
              <Field
                label="Password"
                value={password}
                onChangeText={setPassword}
                secureTextEntry
                placeholder="8+ chars, a letter and a digit"
              />
              <ErrorText>{error}</ErrorText>
              <Button title="Create account" onPress={onRegister} loading={loading} />
              <View style={styles.footer}>
                <Text style={styles.footerText}>Already have an account? </Text>
                <Link href="/(auth)/sign-in" style={styles.link}>
                  Sign in
                </Link>
              </View>
            </View>
          ) : (
            <View style={styles.form}>
              <Field
                label="Confirmation code"
                value={code}
                onChangeText={setCode}
                keyboardType="number-pad"
                placeholder="123456"
              />
              <ErrorText>{error}</ErrorText>
              <Button title="Confirm & continue" onPress={onConfirm} loading={loading} />
              <Button
                title="Resend code"
                variant="secondary"
                onPress={() => resendCode(email.trim()).catch(() => undefined)}
              />
            </View>
          )}
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: theme.colors.bg },
  container: { flexGrow: 1, justifyContent: "center", padding: 24, gap: 28 },
  header: { alignItems: "center", gap: 8 },
  logo: { fontSize: 30, fontWeight: "800", color: theme.colors.primary },
  subtitle: { fontSize: 15, color: theme.colors.muted, textAlign: "center" },
  form: { gap: 16 },
  footer: { flexDirection: "row", justifyContent: "center", marginTop: 8 },
  footerText: { color: theme.colors.muted, fontSize: 15 },
  link: { color: theme.colors.primary, fontSize: 15, fontWeight: "700" },
});
