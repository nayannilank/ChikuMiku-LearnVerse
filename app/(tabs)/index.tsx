import { useQuery } from "@tanstack/react-query";
import { Link, useRouter } from "expo-router";
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";

import { Button, Card, ProgressBar } from "../../components/ui";
import { api, type Enrollment } from "../../lib/api";
import { useAuth } from "../../lib/auth-context";
import { theme } from "../../lib/theme";

// A subject is "in progress" when content has been added; we surface a simple
// activity score so each subject's progress reads independently.
function activityScore(e: Enrollment): number {
  const { chaptersCount, pagesIngested, questionsAsked } = e.progress;
  if (chaptersCount === 0) return 0;
  const signals = Math.min(pagesIngested, 10) + Math.min(questionsAsked, 10);
  return Math.round((signals / 20) * 100);
}

export default function HomeScreen() {
  const router = useRouter();
  const { email, signOut } = useAuth();
  const { data, isLoading, isError, refetch } = useQuery({
    queryKey: ["enrollments"],
    queryFn: api.listEnrollments,
  });

  return (
    <SafeAreaView style={styles.safe} edges={["top"]}>
      <ScrollView contentContainerStyle={styles.container}>
        <View style={styles.headerRow}>
          <View>
            <Text style={styles.hello}>Hi {email?.split("@")[0] ?? "Learner"} 👋</Text>
            <Text style={styles.subtitle}>Your subjects</Text>
          </View>
          <Pressable onPress={signOut} hitSlop={8}>
            <Text style={styles.signOut}>Sign out</Text>
          </Pressable>
        </View>

        {isLoading && <ActivityIndicator color={theme.colors.primary} style={{ marginTop: 40 }} />}

        {isError && (
          <Card>
            <Text style={styles.errorTitle}>Couldn&apos;t load your subjects</Text>
            <Button title="Try again" variant="secondary" onPress={() => refetch()} />
          </Card>
        )}

        {data && data.length === 0 && (
          <Card style={{ alignItems: "center", gap: 14, paddingVertical: 28 }}>
            <Text style={{ fontSize: 40 }}>🎒</Text>
            <Text style={styles.emptyTitle}>No subjects yet</Text>
            <Text style={styles.emptyText}>Enroll in a subject to start learning from your textbook.</Text>
            <Link href="/(tabs)/catalog" asChild>
              <Button title="Browse subjects" onPress={() => router.push("/(tabs)/catalog")} />
            </Link>
          </Card>
        )}

        {data?.map((e) => (
          <Pressable key={e.subjectId} onPress={() => router.push(`/subject/${e.subjectId}`)}>
            <Card>
              <View style={styles.cardHead}>
                <View style={[styles.dot, { backgroundColor: theme.category[e.subject.category] }]} />
                <Text style={styles.subjectName}>{e.subject.name}</Text>
                <Text style={styles.category}>{e.subject.category}</Text>
              </View>
              <ProgressBar value={activityScore(e)} />
              <View style={styles.statsRow}>
                <Text style={styles.stat}>{e.progress.chaptersCount} chapters</Text>
                <Text style={styles.stat}>{e.progress.pagesIngested} pages</Text>
                <Text style={styles.stat}>{e.progress.questionsAsked} questions</Text>
              </View>
            </Card>
          </Pressable>
        ))}
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: theme.colors.bg },
  container: { padding: 20, gap: 14 },
  headerRow: { flexDirection: "row", justifyContent: "space-between", alignItems: "flex-start", marginBottom: 4 },
  hello: { fontSize: 24, fontWeight: "800", color: theme.colors.text },
  subtitle: { fontSize: 15, color: theme.colors.muted, marginTop: 2 },
  signOut: { color: theme.colors.primary, fontWeight: "700", fontSize: 14 },
  cardHead: { flexDirection: "row", alignItems: "center", gap: 8 },
  dot: { width: 12, height: 12, borderRadius: 6 },
  subjectName: { fontSize: 18, fontWeight: "700", color: theme.colors.text, flex: 1 },
  category: { fontSize: 12, color: theme.colors.muted, textTransform: "capitalize" },
  statsRow: { flexDirection: "row", gap: 14, marginTop: 4 },
  stat: { fontSize: 13, color: theme.colors.muted },
  errorTitle: { fontSize: 16, fontWeight: "700", color: theme.colors.danger },
  emptyTitle: { fontSize: 18, fontWeight: "700", color: theme.colors.text },
  emptyText: { fontSize: 14, color: theme.colors.muted, textAlign: "center" },
});
