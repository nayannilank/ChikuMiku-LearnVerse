import { Link, useRouter } from "expo-router";
import { useState } from "react";
import { KeyboardAvoidingView, Platform, ScrollView, StyleSheet, Text, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";

import { Button, ErrorText, Field } from "../../components/ui";
import { useAuth } from "../../lib/auth-context";
import { theme } from "../../lib/theme";

export default function SignInScreen() {
  const { signIn } = useAuth();
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  const onSubmit = async () => {
    setError(null);
    setLoading(true);
    try {
      await signIn(email.trim(), password);
      router.replace("/(tabs)");
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not sign in");
    } finally {
      setLoading(false);
    }
  };

  return (
    <SafeAreaView style={styles.safe}>
      <KeyboardAvoidingView behavior={Platform.OS === "ios" ? "padding" : undefined} style={{ flex: 1 }}>
        <ScrollView contentContainerStyle={styles.container} keyboardShouldPersistTaps="handled">
          <View style={styles.header}>
            <Text style={styles.logo}>ChikuMiku</Text>
            <Text style={styles.tagline}>LearnVerse</Text>
            <Text style={styles.subtitle}>Welcome back! Let&apos;s keep learning.</Text>
          </View>

          <View style={styles.form}>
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
              placeholder="Your password"
            />
            <ErrorText>{error}</ErrorText>
            <Button title="Sign in" onPress={onSubmit} loading={loading} />
            <View style={styles.footer}>
              <Text style={styles.footerText}>New here? </Text>
              <Link href="/(auth)/sign-up" style={styles.link}>
                Create an account
              </Link>
            </View>
          </View>
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: theme.colors.bg },
  container: { flexGrow: 1, justifyContent: "center", padding: 24, gap: 32 },
  header: { alignItems: "center", gap: 4 },
  logo: { fontSize: 40, fontWeight: "800", color: theme.colors.primary },
  tagline: { fontSize: 22, fontWeight: "700", color: theme.colors.accent, letterSpacing: 1 },
  subtitle: { fontSize: 16, color: theme.colors.muted, marginTop: 12, textAlign: "center" },
  form: { gap: 16 },
  footer: { flexDirection: "row", justifyContent: "center", marginTop: 8 },
  footerText: { color: theme.colors.muted, fontSize: 15 },
  link: { color: theme.colors.primary, fontSize: 15, fontWeight: "700" },
});
