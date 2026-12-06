type MotionSettings = {
  isReduceMotionEnabled(): Promise<boolean>;
  addEventListener(
    name: "reduceMotionChanged",
    listener: (reduceMotion: boolean) => void,
  ): { remove(): void };
};

export function observeReducedMotion(
  settings: MotionSettings,
  onChange: (reduceMotion: boolean) => void,
) {
  let active = true;
  let receivedUpdate = false;
  const subscription = settings.addEventListener(
    "reduceMotionChanged",
    (value) => {
      receivedUpdate = true;
      if (active) onChange(value);
    },
  );
  function applyInitialPreference(value: boolean) {
    if (active && !receivedUpdate) onChange(value);
  }
  void settings
    .isReduceMotionEnabled()
    .then(applyInitialPreference, () => applyInitialPreference(true));
  return () => {
    active = false;
    subscription.remove();
  };
}
