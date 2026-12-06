import {
  canDecodePhoto,
  maxPhotoBytes,
  type PhotoDimensions,
} from "@puzivo/first-play/local-photo";
import { PhotoInputError } from "@puzivo/localization";
import { File, Paths } from "expo-file-system";
import { ImageManipulator, SaveFormat } from "expo-image-manipulator";
import * as ImagePicker from "expo-image-picker";

export type LocalImage = Readonly<PhotoDimensions & { uri: string }>;

const supportedPhotos = new Set([
  "image/jpeg",
  "image/png",
  "image/heic",
  "image/heif",
  "image/webp",
]);

function isAppCacheCopy(uri: string) {
  const directory = Paths.cache.uri.replace(/\/+$/, "") + "/";
  if (!uri.startsWith(directory)) return false;
  try {
    return decodeURIComponent(uri.slice(directory.length))
      .split("/")
      .every(
        (part) =>
          part.length > 0 &&
          part !== "." &&
          part !== ".." &&
          !part.includes("\\"),
      );
  } catch {
    return false;
  }
}

export function removePhotoCopy(uri: string) {
  if (!isAppCacheCopy(uri)) return;
  try {
    const file = new File(uri);
    if (file.exists) file.delete();
  } catch {
    console.warn("Could not remove a temporary photo cache file.");
  }
}

export async function chooseLocalImage(): Promise<LocalImage | null> {
  const result = await ImagePicker.launchImageLibraryAsync({
    mediaTypes: ["images"],
    allowsEditing: false,
    allowsMultipleSelection: false,
    exif: false,
    base64: false,
    shouldDownloadFromNetwork: false,
    preferredAssetRepresentationMode:
      ImagePicker.UIImagePickerPreferredAssetRepresentationMode.Compatible,
  });
  const photo = result.assets?.[0];
  if (!photo) return null;
  try {
    if (!isAppCacheCopy(photo.uri) || !canDecodePhoto(photo))
      throw new PhotoInputError("nativePhotoDimensionLimit");
    const file = new File(photo.uri);
    if (!file.exists || file.size <= 0 || file.size > maxPhotoBytes)
      throw new PhotoInputError("nativePhotoSizeLimit");
    if (photo.mimeType && !supportedPhotos.has(photo.mimeType))
      throw new PhotoInputError("nativePhotoFormatLimit");
    return { uri: photo.uri, width: photo.width, height: photo.height };
  } catch (error) {
    removePhotoCopy(photo.uri);
    throw error;
  }
}

export async function cropLocalImage(
  image: LocalImage,
  crop: Readonly<{ x: number; y: number; width: number; height: number }>,
  { columns, rows }: Readonly<{ columns: number; rows: number }>,
) {
  const operation = ImageManipulator.manipulate(image.uri);
  try {
    operation.crop({
      originX: crop.x,
      originY: crop.y,
      width: crop.width,
      height: crop.height,
    });
    if (crop.height > 1536) {
      const cell = Math.floor(1536 / rows);
      operation.resize({ width: columns * cell, height: rows * cell });
    }
    const rendered = await operation.renderAsync();
    try {
      return (
        await rendered.saveAsync({ format: SaveFormat.JPEG, compress: 0.9 })
      ).uri;
    } finally {
      rendered.release();
    }
  } finally {
    operation.release();
  }
}
