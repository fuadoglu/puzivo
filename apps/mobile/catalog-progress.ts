import { offlineCatalog } from "../../assets/starter/catalog";

export const activeCatalogKey = "puzivo-active-catalog";

export function restoreCatalogPhoto(key: string | null) {
  return offlineCatalog.find((photo) => photo.progressKey === key);
}
