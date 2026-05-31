import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import * as ImagePicker from "expo-image-picker";
import { Stack, useLocalSearchParams, useRouter } from "expo-router";
import { useState } from "react";
import {
  ActivityIndicator,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";

import { Button, Card, ErrorText, Field } from "../../components/ui";
import { api, type ChapterDetail } from "../../lib/api";
import { prepareImageForUpload, uploadToPresignedUrl } from "../../lib/image";
import { theme } from "../../lib/theme";

export default function ChapterScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const chapterId = String(id);
  const router = useRouter();
  const qc = useQueryClient();
  const [question, setQuestion] = useState("");
  const [error, setError] = useState<string | null>(null);

  const chapter = useQuery<ChapterDetail>({
    queryKey: ["chapter", chapterId],
    queryFn: () => api.getChapter(chapterId),
  });

  const qa = useQuery({ queryKey: ["qa", chapterId], queryFn: () => api.listQa(chapterId) });

  const ingest = useMutation({
    mutationFn: async (source: "camera" | "library") => {
      const picker =
        source === "camera"
          ? ImagePicker.launchCameraAsync
          : ImagePicker.launchImageLibraryAsync;
      if (source === "camera") {
        const perm = await ImagePicker.requestCameraPermissionsAsync();
        if (!perm.granted) throw new Error("Camera permission is required to capture pages.");
      }
      const result = await picker({ quality: 1, mediaTypes: ImagePicker.MediaTypeOptions.Images });
      if (result.canceled || !result.assets?.[0]) return null;

      const prepared = await prepareImageForUpload(result.assets[0].uri);
      const { pageId, imageKey, uploadUrl } = await api.requestUploadUrl(
        chapterId,
        prepared.contentType,
      );
      await uploadToPresignedUrl(uploadUrl, prepared.blob, prepared.contentType);
      return api.ingestPage(chapterId, pageId, imageKey);
    },
    onSuccess: (page) => {
      if (!page) return;
      qc.invalidateQueries({ queryKey: ["chapter", chapterId] });
      qc.invalidateQueries({ queryKey: ["enrollments"] });
    },
    onError: (e) => setError(e instanceof Error ? e.message : "Could not add page"),
  });

  const ask = useMutation({
    mutationFn: () => api.askQuestion(chapterId, question.trim()),
    onSuccess: () => {
      setQuestion("");
      qc.invalidateQueries({ queryKey: ["qa", chapterId] });
      qc.invalidateQueries({ queryKey: ["enrollments"] });
    },
    onError: (e) => setError(e instanceof Error ? e.message : "Could not get an answer"),
  });

  const pages = chapter.data?.pages ?? [];
  const hasContent = pages.some((p) => p.status === "done" && p.ocrText);

  return (
    <SafeAreaView style={styles.safe} edges={["top"]}>
      <Stack.Screen options={{ headerShown: false }} />
      <ScrollView contentContainerStyle={styles.container} keyboardShouldPersistTaps="handled">
        <Pressable onPress={() => router.back()} hitSlop={8}>
          <Text style={styles.back}>‹ Back</Text>
        </Pressable>
        <Text style={styles.title}>{chapter.data?.title ?? "Chapter"}</Text>

        <Card>
          <Text style={styles.cardTitle}>Add a page</Text>
          <Text style={styles.cardHint}>
            Photograph a textbook page and we&apos;ll extract the text for you.
          </Text>
          <View style={styles.actionsRow}>
            {Platform.OS !== "web" && (
              <View style={{ flex: 1 }}>
                <Button title="Camera" onPress={() => { setError(null); ingest.mutate("camera"); }} />
              </View>
            )}
            <View style={{ flex: 1 }}>
              <Button
                title={Platform.OS === "web" ? "Upload image" : "Gallery"}
                variant="secondary"
                onPress={() => { setError(null); ingest.mutate("library"); }}
              />
            </View>
          </View>
          {ingest.isPending && (
            <View style={styles.workingRow}>
              <ActivityIndicator color={theme.colors.primary} />
              <Text style={styles.working}>Extracting text…</Text>
            </View>
          )}
          <ErrorText>{error}</ErrorText>
        </Card>

        <Text style={styles.sectionTitle}>Chapter content</Text>
        {chapter.isLoading && <ActivityIndicator color={theme.colors.primary} />}
        {!chapter.isLoading && pages.length === 0 && (
          <Text style={styles.empty}>No pages yet. Add one above to build this chapter.</Text>
        )}
        {pages.map((p, i) => (
          <Card key={p.pageId}>
            <Text style={styles.pageLabel}>Page {i + 1}</Text>
            {p.status === "error" ? (
              <Text style={styles.pageError}>
                Couldn&apos;t read this page. Try retaking it with better lighting.
              </Text>
            ) : (
              <Text style={styles.pageText}>{p.ocrText ?? "Processing…"}</Text>
            )}
          </Card>
        ))}

        <Text style={styles.sectionTitle}>Ask about this chapter</Text>
        <Card>
          <Field
            label="Your question"
            value={question}
            onChangeText={setQuestion}
            placeholder={hasContent ? "What is this chapter about?" : "Add a page first"}
            editable={hasContent}
            multiline
          />
          <Button
            title="Ask"
            loading={ask.isPending}
            disabled={!hasContent || question.trim().length === 0}
            onPress={() => { setError(null); ask.mutate(); }}
          />
        </Card>

        {qa.data?.map((entry, idx) => (
          <View key={idx} style={styles.qaBlock}>
            <View style={styles.questionBubble}>
              <Text style={styles.questionText}>{entry.question}</Text>
            </View>
            <View style={styles.answerBubble}>
              <Text style={styles.answerText}>{entry.answer}</Text>
            </View>
          </View>
        ))}
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: theme.colors.bg },
  container: { padding: 20, gap: 12 },
  back: { color: theme.colors.primary, fontSize: 16, fontWeight: "700" },
  title: { fontSize: 26, fontWeight: "800", color: theme.colors.text, marginTop: 4, marginBottom: 4 },
  cardTitle: { fontSize: 16, fontWeight: "700", color: theme.colors.text },
  cardHint: { fontSize: 13, color: theme.colors.muted },
  actionsRow: { flexDirection: "row", gap: 10, marginTop: 4 },
  workingRow: { flexDirection: "row", alignItems: "center", gap: 8, marginTop: 4 },
  working: { color: theme.colors.muted, fontSize: 14 },
  sectionTitle: { fontSize: 18, fontWeight: "700", color: theme.colors.text, marginTop: 10 },
  empty: { color: theme.colors.muted, fontSize: 14 },
  pageLabel: { fontSize: 13, fontWeight: "700", color: theme.colors.primary },
  pageText: { fontSize: 15, color: theme.colors.text, lineHeight: 22 },
  pageError: { fontSize: 14, color: theme.colors.danger },
  qaBlock: { gap: 6 },
  questionBubble: {
    alignSelf: "flex-end",
    backgroundColor: theme.colors.primary,
    borderRadius: theme.radius.md,
    borderBottomRightRadius: 4,
    padding: 12,
    maxWidth: "90%",
  },
  questionText: { color: "#fff", fontSize: 15 },
  answerBubble: {
    alignSelf: "flex-start",
    backgroundColor: theme.colors.surface,
    borderWidth: 1,
    borderColor: theme.colors.border,
    borderRadius: theme.radius.md,
    borderBottomLeftRadius: 4,
    padding: 12,
    maxWidth: "95%",
  },
  answerText: { color: theme.colors.text, fontSize: 15, lineHeight: 22 },
});
