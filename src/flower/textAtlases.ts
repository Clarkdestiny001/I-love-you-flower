import * as THREE from "three";
import { LOVE_PHRASES, type LovePhrase } from "../data/languages";
import { createSeededRandom } from "./geometryMath";

export interface PhraseAtlasLayout {
  cols: number;
  rows: number;
  cellCount: number;
}

export const PHRASE_ATLAS_LAYOUT: PhraseAtlasLayout = {
  cols: 8,
  rows: 15,
  cellCount: 120,
};

function fontStackForHint(font: string): string {
  switch (font) {
    case "devanagari":
      return '"Noto Serif Devanagari", "Noto Serif", "Kohinoor Devanagari", Georgia, serif';
    case "bengali":
      return '"Noto Serif Bengali", "Noto Serif", "Kohinoor Bangla", Georgia, serif';
    case "jp":
      return '"Noto Serif JP", "Noto Serif", "Hiragino Mincho ProN", "Yu Mincho", serif';
    case "kr":
      return '"Noto Serif KR", "Noto Serif", "AppleMyungjo", "Batang", serif';
    case "sc":
      return '"Noto Serif SC", "Noto Serif", "Songti SC", "STSong", serif';
    case "tc":
      return '"Noto Serif SC", "Noto Serif", "Songti TC", "PMingLiU", serif';
    case "arabic":
      return '"Noto Serif", "Geeza Pro", "Amiri", "Times New Roman", serif';
    case "cyrillic":
    case "greek":
    case "latin":
      return '"Cormorant Garamond", "Noto Serif", Georgia, "Times New Roman", serif';
    default:
      return '"Noto Serif", "Cormorant Garamond", Georgia, serif';
  }
}

function drawDenseTextAtlas(
  canvas: HTMLCanvasElement,
  phrases: LovePhrase[],
  seed: number
): void {
  const width = canvas.width;
  const height = canvas.height;
  const ctx = canvas.getContext("2d");
  if (!ctx) return;

  ctx.clearRect(0, 0, width, height);
  ctx.textBaseline = "alphabetic";
  ctx.textAlign = "left";

  const rand = createSeededRandom(seed);
  const shuffled = [...phrases];
  const getNextPhrase = (() => {
    let cursor = 0;
    const shuffle = () => {
      for (let i = shuffled.length - 1; i > 0; i--) {
        const j = Math.floor(rand() * (i + 1));
        const tmp = shuffled[i];
        shuffled[i] = shuffled[j];
        shuffled[j] = tmp;
      }
    };
    shuffle();
    return (): LovePhrase => {
      const p = shuffled[cursor++];
      if (cursor >= shuffled.length) {
        cursor = 0;
        shuffle();
      }
      return p;
    };
  })();

  // Balanced crisp resolution for instant mobile load & razor-sharp readable glyphs
  const baseLineHeight = 42;
  let y = 30;

  while (y < height + 6) {
    let x = -Math.floor(rand() * 70);
    while (x < width + 10) {
      const phrase = getNextPhrase();
      const fontSize = 20 + Math.floor(rand() * 4); // 20..23px crisp serif on 1024 atlas
      const alpha = 0.94 + rand() * 0.06;
      const weight = rand() > 0.35 ? "600" : "500";

      ctx.font = `${weight} ${fontSize}px ${fontStackForHint(phrase.font)}`;
      ctx.fillStyle = `rgba(255, 255, 255, ${alpha.toFixed(3)})`;
      ctx.fillText(phrase.text, x, y);

      const measured = ctx.measureText(phrase.text).width;
      if (x + measured > width) {
        ctx.fillText(phrase.text, x - width, y);
      } else if (x < 0) {
        ctx.fillText(phrase.text, x + width, y);
      }

      x += measured + 28 + Math.floor(rand() * 20);
    }
    y += baseLineHeight;
  }
}

function drawPhraseSpriteAtlas(
  canvas: HTMLCanvasElement,
  phrases: LovePhrase[]
): void {
  const { cols, rows } = PHRASE_ATLAS_LAYOUT;
  const width = canvas.width;
  const height = canvas.height;
  const cellW = width / cols;
  const cellH = height / rows;

  const ctx = canvas.getContext("2d");
  if (!ctx) return;

  ctx.clearRect(0, 0, width, height);
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";

  for (let i = 0; i < phrases.length && i < cols * rows; i++) {
    const phrase = phrases[i];
    const col = i % cols;
    const row = Math.floor(i / cols);
    const cx = col * cellW + cellW * 0.5;
    const cy = row * cellH + cellH * 0.5;

    let fontSize = 18;
    const stack = fontStackForHint(phrase.font);
    ctx.font = `500 ${fontSize}px ${stack}`;
    const maxW = cellW * 0.88;
    const w = ctx.measureText(phrase.text).width;
    if (w > maxW) {
      fontSize = Math.max(10, Math.floor((fontSize * maxW) / w));
      ctx.font = `500 ${fontSize}px ${stack}`;
    }

    ctx.fillStyle = "rgba(255, 255, 255, 0.98)";
    ctx.fillText(phrase.text, cx, cy);
  }
}

export interface TextAtlasBundle {
  denseTexture: THREE.CanvasTexture;
  phraseTexture: THREE.CanvasTexture;
  rebake: () => void;
  dispose: () => void;
}

export function createTextAtlases(renderer: THREE.WebGLRenderer): TextAtlasBundle {
  const denseCanvas = document.createElement("canvas");
  denseCanvas.width = 1024;
  denseCanvas.height = 1024;
  drawDenseTextAtlas(denseCanvas, LOVE_PHRASES, 1170214);

  const phraseCanvas = document.createElement("canvas");
  phraseCanvas.width = 1024;
  phraseCanvas.height = 512;
  drawPhraseSpriteAtlas(phraseCanvas, LOVE_PHRASES);

  const maxAniso = Math.min(4, renderer.capabilities.getMaxAnisotropy());

  const denseTexture = new THREE.CanvasTexture(denseCanvas);
  denseTexture.wrapS = THREE.RepeatWrapping;
  denseTexture.wrapT = THREE.RepeatWrapping;
  denseTexture.colorSpace = THREE.SRGBColorSpace;
  denseTexture.anisotropy = maxAniso;
  denseTexture.generateMipmaps = true;
  denseTexture.minFilter = THREE.LinearMipmapLinearFilter;
  denseTexture.magFilter = THREE.LinearFilter;
  denseTexture.needsUpdate = true;

  const phraseTexture = new THREE.CanvasTexture(phraseCanvas);
  phraseTexture.wrapS = THREE.ClampToEdgeWrapping;
  phraseTexture.wrapT = THREE.ClampToEdgeWrapping;
  phraseTexture.colorSpace = THREE.SRGBColorSpace;
  phraseTexture.anisotropy = maxAniso;
  phraseTexture.generateMipmaps = true;
  phraseTexture.minFilter = THREE.LinearMipmapLinearFilter;
  phraseTexture.magFilter = THREE.LinearFilter;
  phraseTexture.needsUpdate = true;

  const rebake = () => {
    drawDenseTextAtlas(denseCanvas, LOVE_PHRASES, 1170214);
    drawPhraseSpriteAtlas(phraseCanvas, LOVE_PHRASES);
    denseTexture.needsUpdate = true;
    phraseTexture.needsUpdate = true;
  };

  const dispose = () => {
    denseTexture.dispose();
    phraseTexture.dispose();
  };

  return { denseTexture, phraseTexture, rebake, dispose };
}
