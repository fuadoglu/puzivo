import { createPlayerText, resolveLocale } from "@puzivo/localization";

export const webLocale = resolveLocale({ deviceLocales: navigator.languages });
export const playerText = createPlayerText(webLocale);
