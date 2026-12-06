import { startLocalPhoto } from "@puzivo/first-play/local-photo";
import { createPuzzleSession } from "@puzivo/first-play/session";
import { useLocalSearchParams, useRouter } from "expo-router";
import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import {
  FlatList,
  Image,
  Pressable,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { playerTouchTarget } from "../../../assets/design/player-palette";
import {
  type CatalogPhoto,
  offlineCatalog,
} from "../../../assets/starter/catalog";
import { playerStyleVariants, usePlayerAppearance } from "../player-appearance";
import { usePlayerText } from "../player-text";
import { catalogProgress, openProgress } from "../progress";
import { StarterRound } from "../starter-round";

export default function OfflinePack() {
  const styles = stylesByAppearance[usePlayerAppearance()];
  const { messages } = usePlayerText();
  const router = useRouter();
  const { id } = useLocalSearchParams<{ id?: string }>();
  const photo = offlineCatalog.find(
    (entry) => entry.id === id && entry.id !== "tipsoo-lake",
  );
  const changing = useRef(false);
  const mounted = useRef(true);
  const [busy, setBusy] = useState(false);
  const resumeUnavailable = useSyncExternalStore(
    catalogProgress.subscribe,
    catalogProgress.getSnapshot,
  );
  const status = resumeUnavailable ? messages.catalogResumeUnavailable : "";
  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);

  async function change(next: CatalogPhoto | null, starter = false) {
    if (changing.current) return;
    changing.current = true;
    setBusy(true);
    try {
      await catalogProgress.remember(next?.progressKey ?? null);
      if (!mounted.current) return;
      if (starter) router.dismissTo("/");
      else router.setParams({ id: next?.id ?? "" });
    } finally {
      changing.current = false;
      if (mounted.current) setBusy(false);
    }
  }

  if (photo) {
    return (
      <CatalogRound
        key={photo.progressKey}
        photo={photo}
        status={status}
        busy={busy}
        onBack={() => void change(null)}
      />
    );
  }

  return (
    <SafeAreaView style={styles.screen}>
      <FlatList
        data={offlineCatalog}
        keyExtractor={(item) => item.id}
        numColumns={2}
        initialNumToRender={4}
        windowSize={3}
        columnWrapperStyle={styles.row}
        contentContainerStyle={styles.content}
        ListHeaderComponent={
          <View style={styles.header}>
            <Text accessibilityRole="header" style={styles.title}>
              {messages.offlineCatalog}
            </Text>
            <Pressable
              accessibilityRole="button"
              style={styles.button}
              disabled={busy}
              onPress={() => void change(null, true)}
            >
              <Text style={styles.label}>{messages.backToStarter}</Text>
            </Pressable>
            {status ? (
              <Text accessibilityRole="alert" style={styles.label}>
                {status}
              </Text>
            ) : null}
          </View>
        }
        renderItem={({ item }) => (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={item.title}
            testID={`catalog-${item.id}`}
            disabled={busy}
            style={[styles.button, styles.photo]}
            onPress={() =>
              void (item.id === "tipsoo-lake"
                ? change(null, true)
                : change(item))
            }
          >
            <Image
              source={item.thumbnail}
              accessible={false}
              resizeMethod="resize"
              style={styles.cover}
            />
            <Text style={styles.label}>{item.title}</Text>
          </Pressable>
        )}
      />
    </SafeAreaView>
  );
}

function CatalogRound({
  photo,
  busy,
  status,
  onBack,
}: {
  photo: CatalogPhoto;
  busy: boolean;
  status: string;
  onBack: () => void;
}) {
  const { messages } = usePlayerText();
  const restart = () => startLocalPhoto("2x3", photo.seed);
  const [session] = useState(() =>
    createPuzzleSession(restart(), () => openProgress(photo.progressKey)),
  );
  return (
    <StarterRound
      photo={photo}
      session={session}
      restart={restart}
      status={status}
      actions={[
        {
          id: "back-to-offline-catalog",
          title: messages.backToCatalog,
          press: onBack,
          disabled: busy,
        },
      ]}
    />
  );
}

const stylesByAppearance = playerStyleVariants((palette) =>
  StyleSheet.create({
    screen: { flex: 1, backgroundColor: palette.background },
    content: { padding: 16, width: "100%", maxWidth: 464, alignSelf: "center" },
    row: { gap: 8, marginBottom: 8 },
    header: { gap: 12, marginBottom: 16, alignItems: "flex-start" },
    title: { color: palette.foreground, fontSize: 27, fontWeight: "700" },
    button: {
      borderWidth: 1,
      borderColor: palette.border,
      borderRadius: 10,
      backgroundColor: palette.surface,
      minHeight: playerTouchTarget,
      minWidth: playerTouchTarget,
      padding: 8,
      justifyContent: "center",
    },
    photo: { flex: 1, maxWidth: "49%", gap: 8, justifyContent: "flex-start" },
    cover: { width: "100%", aspectRatio: 2 / 3 },
    label: { color: palette.foreground, fontSize: 14, fontWeight: "600" },
  }),
);
