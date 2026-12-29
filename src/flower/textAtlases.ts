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
  // Create a shuffled pool so all 117 languages appear evenly across the atlas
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

  // Pack crisp dense rows of serif text edge-to-edge so tiling wraps seamlessly
  const baseLineHeight = 46;
  let y = 38;

  while (y < height + 10) {
    let x = -Math.floor(rand() * 140);
    while (x < width + 20) {
      const phrase = getNextPhrase();
      const fontSize = 32 + Math.floor(rand() * 8); // 32..39px crisp varied serif scale
      const alpha = 0.84 + rand() * 0.16;
      const weight = rand() > 0.45 ? "500" : "400";

      ctx.font = `${weight} ${fontSize}px ${fontStackForHint(phrase.font)}`;
      ctx.fillStyle = `rgba(255, 255, 255, ${alpha.toFixed(3)})`;
      ctx.fillText(phrase.text, x, y);

      // Wrap seamlessly across left/right edges for clean RepeatWrapping
      const measured = ctx.measureText(phrase.text).width;
      if (x + measured > width) {
        ctx.fillText(phrase.text, x - width, y);
      } else if (x < 0) {
        ctx.fillText(phrase.text, x + width, y);
      }

      x += measured + 26 + Math.floor(rand() * 24);
    }
    y += baseLineHeight;
  }

  // Fill a subtle bottom-to-top echo if near bottom seam
  ctx.globalCompositeOperation = "source-over";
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

    // Fit phrase cleanly inside its cell with generous padding
    let fontSize = 30;
    const stack = fontStackForHint(phrase.font);
    ctx.font = `400 ${fontSize}px ${stack}`;
    const maxW = cellW * 0.88;
    let w = ctx.measureText(phrase.text).width;
    if (w > maxW) {
      fontSize = Math.max(15, Math.floor((fontSize * maxW) / w));
      ctx.font = `400 ${fontSize}px ${stack}`;
    }

    // Soft whisper halo behind each floating phrase for intro readability
    ctx.fillStyle = "rgba(255, 255, 255, 0.96)";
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
  denseCanvas.width = 2048;
  denseCanvas.height = 2048;
  drawDenseTextAtlas(denseCanvas, LOVE_PHRASES, 1170214);

  const phraseCanvas = document.createElement("canvas");
  phraseCanvas.width = 2048;
  phraseCanvas.height = 1024;
  drawPhraseSpriteAtlas(phraseCanvas, LOVE_PHRASES);

  const maxAniso = Math.min(8, renderer.capabilities.getMaxAnisotropy());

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
