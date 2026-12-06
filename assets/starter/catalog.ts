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
import pack from "./pack.json";

const sources: Record<string, typeof tipsooLake> = {
  "tipsoo-lake": tipsooLake,
  "acadia-01": acadia01,
  "acadia-02": acadia02,
  "acadia-06": acadia06,
  "acadia-07": acadia07,
  "rainier-00": rainier00,
  "rainier-01": rainier01,
  "rainier-09": rainier09,
  "rainier-16": rainier16,
  "rainier-20": rainier20,
  "rainier-26": rainier26,
  "rainier-31": rainier31,
  "yellowstone-19": yellowstone19,
  "yellowstone-31": yellowstone31,
  "yellowstone-39": yellowstone39,
  "zion-00": zion00,
  "zion-03": zion03,
  "zion-09": zion09,
  "zion-17": zion17,
  "zion-23": zion23,
  "zion-28": zion28,
  "zion-32": zion32,
  "zion-33": zion33,
};

export const offlineCatalog = pack.photos.map(
  ({ id, title, alt, source, portrait }) => {
    const image = sources[id];
    if (!image) throw new Error(`Missing bundled portrait: ${id}`);
    return {
      id,
      title,
      alt,
      credit: `${source.credit} · ${pack.publisher}`,
      image,
      progressKey: `catalog:${id}:${portrait.sha256}`,
      seed: Number.parseInt(portrait.sha256.slice(0, 8), 16) || 1,
    };
  },
);

export type CatalogPhoto = (typeof offlineCatalog)[number];
