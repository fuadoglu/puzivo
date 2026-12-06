import tipsooLake from "./tipsoo-lake.jpg";
import acadia01 from "./pack/acadia-01.webp";
import acadia02 from "./pack/acadia-02.webp";
import acadia06 from "./pack/acadia-06.webp";
import acadia07 from "./pack/acadia-07.webp";
import rainier00 from "./pack/rainier-00.webp";
import rainier01 from "./pack/rainier-01.webp";
import rainier09 from "./pack/rainier-09.webp";
import rainier16 from "./pack/rainier-16.webp";
import rainier20 from "./pack/rainier-20.webp";
import rainier26 from "./pack/rainier-26.webp";
import rainier31 from "./pack/rainier-31.webp";
import yellowstone19 from "./pack/yellowstone-19.webp";
import yellowstone31 from "./pack/yellowstone-31.webp";
import yellowstone39 from "./pack/yellowstone-39.webp";
import zion00 from "./pack/zion-00.webp";
import zion03 from "./pack/zion-03.webp";
import zion09 from "./pack/zion-09.webp";
import zion17 from "./pack/zion-17.webp";
import zion23 from "./pack/zion-23.webp";
import zion28 from "./pack/zion-28.webp";
import zion32 from "./pack/zion-32.webp";
import zion33 from "./pack/zion-33.webp";
import tipsooLakeThumb from "./thumbs/tipsoo-lake.webp";
import acadia01Thumb from "./thumbs/acadia-01.webp";
import acadia02Thumb from "./thumbs/acadia-02.webp";
import acadia06Thumb from "./thumbs/acadia-06.webp";
import acadia07Thumb from "./thumbs/acadia-07.webp";
import rainier00Thumb from "./thumbs/rainier-00.webp";
import rainier01Thumb from "./thumbs/rainier-01.webp";
import rainier09Thumb from "./thumbs/rainier-09.webp";
import rainier16Thumb from "./thumbs/rainier-16.webp";
import rainier20Thumb from "./thumbs/rainier-20.webp";
import rainier26Thumb from "./thumbs/rainier-26.webp";
import rainier31Thumb from "./thumbs/rainier-31.webp";
import yellowstone19Thumb from "./thumbs/yellowstone-19.webp";
import yellowstone31Thumb from "./thumbs/yellowstone-31.webp";
import yellowstone39Thumb from "./thumbs/yellowstone-39.webp";
import zion00Thumb from "./thumbs/zion-00.webp";
import zion03Thumb from "./thumbs/zion-03.webp";
import zion09Thumb from "./thumbs/zion-09.webp";
import zion17Thumb from "./thumbs/zion-17.webp";
import zion23Thumb from "./thumbs/zion-23.webp";
import zion28Thumb from "./thumbs/zion-28.webp";
import zion32Thumb from "./thumbs/zion-32.webp";
import zion33Thumb from "./thumbs/zion-33.webp";
import pack from "./pack.json";

type BundledImages = Readonly<{
  image: typeof tipsooLake;
  thumbnail: typeof tipsooLake;
}>;
const sources: Record<string, BundledImages> = {
  "tipsoo-lake": { image: tipsooLake, thumbnail: tipsooLakeThumb },
  "acadia-01": { image: acadia01, thumbnail: acadia01Thumb },
  "acadia-02": { image: acadia02, thumbnail: acadia02Thumb },
  "acadia-06": { image: acadia06, thumbnail: acadia06Thumb },
  "acadia-07": { image: acadia07, thumbnail: acadia07Thumb },
  "rainier-00": { image: rainier00, thumbnail: rainier00Thumb },
  "rainier-01": { image: rainier01, thumbnail: rainier01Thumb },
  "rainier-09": { image: rainier09, thumbnail: rainier09Thumb },
  "rainier-16": { image: rainier16, thumbnail: rainier16Thumb },
  "rainier-20": { image: rainier20, thumbnail: rainier20Thumb },
  "rainier-26": { image: rainier26, thumbnail: rainier26Thumb },
  "rainier-31": { image: rainier31, thumbnail: rainier31Thumb },
  "yellowstone-19": { image: yellowstone19, thumbnail: yellowstone19Thumb },
  "yellowstone-31": { image: yellowstone31, thumbnail: yellowstone31Thumb },
  "yellowstone-39": { image: yellowstone39, thumbnail: yellowstone39Thumb },
  "zion-00": { image: zion00, thumbnail: zion00Thumb },
  "zion-03": { image: zion03, thumbnail: zion03Thumb },
  "zion-09": { image: zion09, thumbnail: zion09Thumb },
  "zion-17": { image: zion17, thumbnail: zion17Thumb },
  "zion-23": { image: zion23, thumbnail: zion23Thumb },
  "zion-28": { image: zion28, thumbnail: zion28Thumb },
  "zion-32": { image: zion32, thumbnail: zion32Thumb },
  "zion-33": { image: zion33, thumbnail: zion33Thumb },
};

export const offlineCatalog = pack.photos.map(
  ({ id, title, alt, source, portrait }) => {
    const images = sources[id];
    if (!images) throw new Error(`Missing bundled portrait: ${id}`);
    return {
      id,
      title,
      alt,
      credit: `${source.credit} · ${pack.publisher}`,
      ...images,
      progressKey: `catalog:${id}:${portrait.sha256}`,
      seed: Number.parseInt(portrait.sha256.slice(0, 8), 16) || 1,
    };
  },
);

export type CatalogPhoto = (typeof offlineCatalog)[number];
