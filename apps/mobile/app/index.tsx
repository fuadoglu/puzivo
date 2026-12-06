import { useRouter } from "expo-router";
import Storage from "expo-sqlite/kv-store";
import { useEffect } from "react";
import { activeCatalogKey, restoreCatalogPhoto } from "../catalog-progress";
import { usePlayerText } from "../player-text";
import { firstPlaySession } from "../progress";
import { StarterRound } from "../starter-round";

export default function Home() {
  const { messages } = usePlayerText();
  const router = useRouter();
  useEffect(() => {
    let active = true;
    Storage.getItem(activeCatalogKey).then(
      (key) => {
        const photo = restoreCatalogPhoto(key);
        if (active && photo) {
          router.replace({
            pathname: "/offline-pack",
            params: { id: photo.id },
          });
        }
      },
      () => {
        // First play uses its own storage status and remains available.
      },
    );
    return () => {
      active = false;
    };
  }, [router]);

  return (
    <StarterRound
      session={firstPlaySession}
      actions={[
        {
          id: "starter-local-photo",
          title: messages.playOwnPhoto,
          press: () => router.push("/local-photo"),
        },
        {
          id: "starter-offline-catalog",
          title: messages.offlineCatalog,
          press: () => router.push("/offline-pack"),
        },
      ]}
    />
  );
}
