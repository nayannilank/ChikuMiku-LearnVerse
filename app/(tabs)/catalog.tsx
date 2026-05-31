import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { ActivityIndicator, ScrollView, StyleSheet, Text, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";

import { Button, Card } from "../../components/ui";
import { api } from "../../lib/api";
import { theme } from "../../lib/theme";

export default function CatalogScreen() {
  const qc = useQueryClient();
  const subjects = useQuery({ queryKey: ["subjects"], queryFn: api.listSubjects });
  const enrollments = useQuery({ queryKey: ["enrollments"], queryFn: api.listEnrollments });

  const enrolledIds = new Set(enrollments.data?.map((e) => e.subjectId));

  const enroll = useMutation({
    mutationFn: (subjectId: string) => api.enroll(subjectId),
    onSuccess: () => qc.invalidateQueries({ queryKey: ["enrollments"] }),
  });
  const unenroll = useMutation({
    mutationFn: (subjectId: string) => api.unenroll(subjectId),
    onSuccess: () => qc.invalidateQueries({ queryKey: ["enrollments"] }),
  });

  return (
    <SafeAreaView style={styles.safe} edges={["top"]}>
      <ScrollView contentContainerStyle={styles.container}>
        <Text style={styles.title}>Choose your subjects</Text>
        <Text style={styles.subtitle}>Enroll in as many as you like — each one is tracked separately.</Text>

        {subjects.isLoading && <ActivityIndicator color={theme.colors.primary} style={{ marginTop: 30 }} />}

        {subjects.data?.map((s) => {
          const isEnrolled = enrolledIds.has(s.id);
          const pending = enroll.isPending || unenroll.isPending;
          return (
            <Card key={s.id}>
              <View style={styles.row}>
                <View style={[styles.dot, { backgroundColor: theme.category[s.category] }]} />
                <View style={{ flex: 1 }}>
                  <Text style={styles.name}>{s.name}</Text>
                  <Text style={styles.category}>{s.category}</Text>
                </View>
                <View style={{ width: 130 }}>
                  {isEnrolled ? (
                    <Button
                      title="Remove"
                      variant="danger"
                      loading={pending}
                      onPress={() => unenroll.mutate(s.id)}
                    />
                  ) : (
                    <Button title="Enroll" loading={pending} onPress={() => enroll.mutate(s.id)} />
                  )}
                </View>
              </View>
            </Card>
          );
        })}
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: theme.colors.bg },
  container: { padding: 20, gap: 12 },
  title: { fontSize: 24, fontWeight: "800", color: theme.colors.text },
  subtitle: { fontSize: 14, color: theme.colors.muted, marginBottom: 6 },
  row: { flexDirection: "row", alignItems: "center", gap: 12 },
  dot: { width: 14, height: 14, borderRadius: 7 },
  name: { fontSize: 17, fontWeight: "700", color: theme.colors.text },
  category: { fontSize: 13, color: theme.colors.muted, textTransform: "capitalize" },
});
