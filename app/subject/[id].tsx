import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Stack, useLocalSearchParams, useRouter } from "expo-router";
import { useState } from "react";
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Text } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";

import { Button, Card, ErrorText, Field } from "../../components/ui";
import { api } from "../../lib/api";
import { theme } from "../../lib/theme";

export default function SubjectScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const subjectId = String(id);
  const router = useRouter();
  const qc = useQueryClient();
  const [title, setTitle] = useState("");
  const [error, setError] = useState<string | null>(null);

  const subjects = useQuery({ queryKey: ["subjects"], queryFn: api.listSubjects });
  const subject = subjects.data?.find((s) => s.id === subjectId);

  const chapters = useQuery({
    queryKey: ["chapters", subjectId],
    queryFn: () => api.listChapters(subjectId),
  });

  const createChapter = useMutation({
    mutationFn: () => api.createChapter(subjectId, title.trim()),
    onSuccess: (chapter) => {
      setTitle("");
      qc.invalidateQueries({ queryKey: ["chapters", subjectId] });
      qc.invalidateQueries({ queryKey: ["enrollments"] });
      router.push(`/chapter/${chapter.chapterId}`);
    },
    onError: (e) => setError(e instanceof Error ? e.message : "Could not create chapter"),
  });

  return (
    <SafeAreaView style={styles.safe} edges={["top"]}>
      <Stack.Screen options={{ headerShown: false }} />
      <ScrollView contentContainerStyle={styles.container}>
        <Pressable onPress={() => router.back()} hitSlop={8}>
          <Text style={styles.back}>‹ Back</Text>
        </Pressable>
        <Text style={styles.title}>{subject?.name ?? "Subject"}</Text>
        <Text style={styles.subtitle}>Add chapters by photographing your textbook pages.</Text>

        <Card>
          <Text style={styles.cardTitle}>New chapter</Text>
          <Field label="Chapter title" value={title} onChangeText={setTitle} placeholder="e.g. Chapter 1: Animals" />
          <ErrorText>{error}</ErrorText>
          <Button
            title="Create chapter"
            loading={createChapter.isPending}
            disabled={title.trim().length === 0}
            onPress={() => {
              setError(null);
              createChapter.mutate();
            }}
          />
        </Card>

        <Text style={styles.sectionTitle}>Chapters</Text>
        {chapters.isLoading && <ActivityIndicator color={theme.colors.primary} />}
        {chapters.data && chapters.data.length === 0 && (
          <Text style={styles.empty}>No chapters yet. Create your first one above.</Text>
        )}
        {chapters.data?.map((c) => (
          <Pressable key={c.chapterId} onPress={() => router.push(`/chapter/${c.chapterId}`)}>
            <Card>
              <Text style={styles.chapterTitle}>{c.title}</Text>
              <Text style={styles.chapterMeta}>Tap to add pages and ask questions ›</Text>
            </Card>
          </Pressable>
        ))}
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: theme.colors.bg },
  container: { padding: 20, gap: 12 },
  back: { color: theme.colors.primary, fontSize: 16, fontWeight: "700" },
  title: { fontSize: 26, fontWeight: "800", color: theme.colors.text, marginTop: 4 },
  subtitle: { fontSize: 14, color: theme.colors.muted, marginBottom: 6 },
  cardTitle: { fontSize: 16, fontWeight: "700", color: theme.colors.text },
  sectionTitle: { fontSize: 18, fontWeight: "700", color: theme.colors.text, marginTop: 10 },
  empty: { color: theme.colors.muted, fontSize: 14 },
  chapterTitle: { fontSize: 17, fontWeight: "700", color: theme.colors.text },
  chapterMeta: { fontSize: 13, color: theme.colors.muted },
});
