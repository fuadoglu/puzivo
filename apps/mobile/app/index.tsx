import { useRouter } from "expo-router";
import { useEffect, useSyncExternalStore } from "react";
import { offlineCatalog } from "../../../assets/starter/catalog";
import { usePlayerText } from "../player-text";
import { catalogProgress, firstPlaySession } from "../progress";
import { StarterRound } from "../starter-round";

export default function Home() {
  const { messages } = usePlayerText();
  const router = useRouter();
  const resumeUnavailable = useSyncExternalStore(
    catalogProgress.subscribe,
    catalogProgress.getSnapshot,
  );
  useEffect(
    () =>
      catalogProgress.restoreOnce((key) => {
        const photo = offlineCatalog.find((entry) => entry.progressKey === key);
        if (photo && photo.id !== "tipsoo-lake") {
          router.replace({
            pathname: "/offline-pack",
            params: { id: photo.id },
          });
        }
      }),
    [router],
  );

  return (
    <StarterRound
      session={firstPlaySession}
      status={resumeUnavailable ? messages.catalogResumeUnavailable : ""}
      onInteract={catalogProgress.skipRestore}
      actions={[
        {
          id: "starter-local-photo",
          title: messages.playOwnPhoto,
          press: () => {
            catalogProgress.skipRestore();
            router.push("/local-photo");
          },
        },
        {
          id: "starter-offline-catalog",
          title: messages.offlineCatalog,
          press: () => {
            catalogProgress.skipRestore();
            router.push("/offline-pack");
          },
        },
      ]}
    />
  );
}
