import { DATA_BASE_URL } from "../../config";
import type { FoundPrinting } from "../data/foundPrintings";
import { getVerifiedArtwork } from "./printings";
import type { Card, CardImage, CardSet, Printing } from "../definitions/types";

const SET_IMAGE_BASE = `${DATA_BASE_URL}/images/sets/`;
const CARD_IMAGE_BASE = `${DATA_BASE_URL}/images/cards/`;

// An image of a card that we can actually show.
export type AvailableImage = {
  index: string;
  url: string;
};

// The master data has an image file name only if the file exists; null means show the placeholder.
function imageUrl(base: string, file: string | null): string | null {
  return file === null ? null : `${base}${encodeURIComponent(file)}`;
}

export function setImageUrl(set: CardSet): string | null {
  return imageUrl(SET_IMAGE_BASE, set.image);
}

export function cardImageUrl(image: CardImage): string | null {
  return imageUrl(CARD_IMAGE_BASE, image.file);
}

// The images of a card that exist, in the order to show them.
export function getAvailableImages(card: Card): AvailableImage[] {
  const images: AvailableImage[] = [];
  for (const image of card.images) {
    const url = cardImageUrl(image);
    if (url !== null) {
      images.push({ index: image.index, url });
    }
  }
  return images;
}

// The URL of the card's default image, or null (show the placeholder) if it has no valid image files.
export function getDefaultImageUrl(card: Card): string | null {
  const defaultImage = getAvailableImages(card)[0];
  return defaultImage === undefined ? null : defaultImage.url;
}

// The file name of the card's image with this artwork index, or null if the card has no such image
// or the image has no file.
export function getArtworkImageFile(card: Card, artwork: string): string | null {
  const image = card.images.find((candidate) => candidate.index === artwork);
  return image === undefined ? null : image.file;
}

// The URL of the card's image with this artwork index, or null if it has no available image with that index.
export function getArtworkImageUrl(card: Card, artwork: string): string | null {
  return imageUrl(CARD_IMAGE_BASE, getArtworkImageFile(card, artwork));
}

// The URL of the one image a single printing shows: its verified artwork, if the card has an image for it, otherwise the
// card's default image. null (show the placeholder) if the card has no images at all.
export function getPrintingImageUrl(card: Card, printing: Printing): string | null {
  const artwork = getVerifiedArtwork(printing);
  if (artwork !== null) {
    const artworkUrl = getArtworkImageUrl(card, artwork);
    if (artworkUrl !== null) {
      return artworkUrl;
    }
  }
  return getDefaultImageUrl(card);
}

// The image URLs of a tile that shows one image (see TileLayout): that URL, or none, which shows the placeholder, where
// the image doesn't exist (null).
export function toImageUrls(imageUrl: string | null): string[] {
  if (imageUrl === null) {
    return [];
  }
  return [imageUrl];
}

// The URLs of the images of several printings (see getPrintingImageUrl), one per printing, in the order of the printings.
// Printings that show the same image repeat it. A printing whose card has no image adds none, so this is empty (show the
// placeholder) if none of them has an image.
export function getPrintingImageUrls(foundPrintings: readonly FoundPrinting[]): string[] {
  const urls: string[] = [];
  for (const { card, printing } of foundPrintings) {
    const url = getPrintingImageUrl(card, printing);
    if (url !== null) {
      urls.push(url);
    }
  }
  return urls;
}