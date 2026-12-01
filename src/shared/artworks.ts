import { registerBespokeLayers, type ArtPrim, type BespokeLayerDef } from './artGeometry.ts';
import type { CutoutShapeId, PaperMaterial, PaperSheet, PigmentBit, RotationSteps } from './types.ts';

export type IllustratedSheetSpec = {
  layerId: string;
  label: string;
  prims: readonly ArtPrim[];
  fallbackShape?: CutoutShapeId;
  pigment: PigmentBit;
  material: PaperMaterial;
  rotation: RotationSteps;
  flipped?: boolean;
  inverted?: boolean;
};

export type IllustratedArtwork = {
  id: string;
  title: string;
  artMovement: string;
  curatorNote: string;
  chapterLabel?: string;
  parMoves: number;
  allowFlip: boolean;
  allowInvert: boolean;
  allowColorSwap: boolean;
  sheets: readonly IllustratedSheetSpec[];
};

export function materializeArtworkSheets(art: IllustratedArtwork): PaperSheet[] {
  return art.sheets.map((s, idx) => ({
    id: `sheet-${idx + 1}`,
    shape: s.fallbackShape ?? 'half-disc',
    customLayerId: s.layerId,
    layerLabel: s.label,
    pigment: s.pigment,
    material: s.material,
    rotation: s.rotation,
    flipped: Boolean(s.flipped),
    inverted: Boolean(s.inverted),
  }));
}

/**
 * 18 Permanent-Collection Hand-Illustrated Paper-Cut Masterworks (Studio Series · 3 Galleries)
 * Styled after Charley Harper, Henri Matisse Cut-Outs, Bauhaus & Japanese Woodblocks.
 */
export const STUDIO_ARTWORKS: readonly IllustratedArtwork[] = [
  // ═══════════════════════════════════════════════════════════════════════
  // GALLERY I · NATURE & TRAVEL (01–06)
  // ═══════════════════════════════════════════════════════════════════════
  {
    id: 'studio-01',
    chapterLabel: 'I · Nature & Travel',
    title: 'Desert Saguaro',
    artMovement: 'Mid-Century Southwest · 01',
    curatorNote: 'Overlap golden desert sun and cobalt cactus silhouette to grow emerald arms above red dunes.',
    parMoves: 4,
    allowFlip: false,
    allowInvert: false,
    allowColorSwap: false,
    sheets: [
      {
        layerId: 's01-sun',
        label: 'Desert Sun',
        pigment: 1,
        material: 'vellum',
        rotation: 0,
        prims: [
          { t: 'circle', cx: 0.56, cy: 0.38, r: 0.27 },
          { t: 'rect', x: 0.08, y: 0.68, w: 0.84, h: 0.22 },
        ],
      },
      {
        layerId: 's01-cactus',
        label: 'Saguaro Cactus',
        pigment: 2,
        material: 'vellum',
        rotation: 0,
        prims: [
          // Tall central trunk (anchored cleanly inside red mesa dunes)
          { t: 'capsule', x1: 0.46, y1: 0.24, x2: 0.46, y2: 0.8, r: 0.068 },
          // Left raised elbow arm
          { t: 'capsule', x1: 0.25, y1: 0.54, x2: 0.46, y2: 0.54, r: 0.048 },
          { t: 'capsule', x1: 0.25, y1: 0.36, x2: 0.25, y2: 0.54, r: 0.048 },
          // Right higher elbow arm
          { t: 'capsule', x1: 0.46, y1: 0.44, x2: 0.68, y2: 0.44, r: 0.046 },
          { t: 'capsule', x1: 0.68, y1: 0.27, x2: 0.68, y2: 0.44, r: 0.046 },
        ],
      },
      {
        layerId: 's01-dunes',
        label: 'Red Mesa Dunes',
        pigment: 4,
        material: 'card',
        rotation: 0,
        prims: [
          {
            t: 'poly',
            pts: [
              [0.08, 0.9],
              [0.08, 0.78],
              [0.24, 0.72],
              [0.39, 0.82],
              [0.64, 0.71],
              [0.82, 0.74],
              [0.92, 0.8],
              [0.92, 0.9],
            ],
          },
        ],
      },
    ],
  },

  {
    id: 'studio-02',
    chapterLabel: 'I · Nature & Travel',
    title: 'Red Torii at Miyajima',
    artMovement: 'Ukiyo-e Paper Cut · 02',
    curatorNote: 'Carve Mount Fuji’s snowy peak from twilight cobalt behind the iconic crimson Shinto Torii gate.',
    parMoves: 5,
    allowFlip: false,
    allowInvert: false,
    allowColorSwap: false,
    sheets: [
      {
        layerId: 's02-fuji',
        label: 'Fuji & Bay',
        pigment: 2,
        material: 'vellum',
        rotation: 0,
        prims: [
          {
            t: 'poly',
            pts: [
              [0.12, 0.72],
              [0.41, 0.24],
              [0.59, 0.24],
              [0.88, 0.72],
            ],
          },
          { t: 'rect', x: 0.08, y: 0.76, w: 0.84, h: 0.14 },
        ],
      },
      {
        layerId: 's02-snow',
        label: 'Snowcap & Ripples',
        pigment: 0,
        material: 'cutout',
        rotation: 0,
        prims: [
          {
            t: 'poly',
            pts: [
              [0.41, 0.23],
              [0.59, 0.23],
              [0.67, 0.39],
              [0.57, 0.35],
              [0.5, 0.41],
              [0.43, 0.35],
              [0.33, 0.39],
            ],
          },
          { t: 'rect', x: 0.16, y: 0.81, w: 0.24, h: 0.03 },
          { t: 'rect', x: 0.56, y: 0.84, w: 0.28, h: 0.03 },
        ],
      },
      {
        layerId: 's02-torii',
        label: 'Shinto Torii Gate',
        pigment: 4,
        material: 'card',
        rotation: 0,
        prims: [
          // Curved sweeping top kasagi lintel
          {
            t: 'poly',
            pts: [
              [0.13, 0.38],
              [0.24, 0.42],
              [0.76, 0.42],
              [0.87, 0.38],
              [0.85, 0.47],
              [0.15, 0.47],
            ],
          },
          // Lower nuki crossbar
          { t: 'rect', x: 0.2, y: 0.53, w: 0.6, h: 0.055 },
          // Center tablet strut
          { t: 'rect', x: 0.465, y: 0.46, w: 0.07, h: 0.08 },
          // Twin pillars
          { t: 'rect', x: 0.29, y: 0.46, w: 0.075, h: 0.44 },
          { t: 'rect', x: 0.635, y: 0.46, w: 0.075, h: 0.44 },
        ],
      },
    ],
  },

  {
    id: 'studio-03',
    chapterLabel: 'I · Nature & Travel',
    title: 'Botanical Monstera',
    artMovement: 'After Matisse · Cut-Outs · 03',
    curatorNote: 'Overlap translucent amber and cobalt leaves into lush emerald foliage above a terracotta pot.',
    parMoves: 5,
    allowFlip: false,
    allowInvert: false,
    allowColorSwap: false,
    sheets: [
      {
        layerId: 's03-amber-leaves',
        label: 'Sunlit Fronds',
        pigment: 1,
        material: 'vellum',
        rotation: 0,
        prims: [
          { t: 'circle', cx: 0.32, cy: 0.38, r: 0.21 },
          { t: 'circle', cx: 0.68, cy: 0.34, r: 0.19 },
          { t: 'ellipse', cx: 0.5, cy: 0.25, rx: 0.15, ry: 0.17 },
          { t: 'capsule', x1: 0.36, y1: 0.48, x2: 0.47, y2: 0.66, r: 0.025 },
          { t: 'capsule', x1: 0.64, y1: 0.44, x2: 0.53, y2: 0.66, r: 0.025 },
        ],
      },
      {
        layerId: 's03-cobalt-leaves',
        label: 'Monstera Canopy',
        pigment: 2,
        material: 'vellum',
        rotation: 0,
        prims: [
          // Left notched monstera leaf
          { t: 'ellipse', cx: 0.33, cy: 0.41, rx: 0.18, ry: 0.16 },
          // Right notched monstera leaf
          { t: 'ellipse', cx: 0.67, cy: 0.37, rx: 0.17, ry: 0.15 },
          // Center upper crown leaf
          { t: 'circle', cx: 0.5, cy: 0.26, r: 0.13 },
          // Pot rim shadow band
          { t: 'rect', x: 0.31, y: 0.61, w: 0.38, h: 0.065 },
        ],
      },
      {
        layerId: 's03-pot',
        label: 'Terracotta Pot',
        pigment: 4,
        material: 'vellum',
        rotation: 0,
        prims: [
          // Flared rim
          { t: 'rect', x: 0.28, y: 0.6, w: 0.44, h: 0.075 },
          // Tapered ceramic body
          {
            t: 'poly',
            pts: [
              [0.32, 0.675],
              [0.68, 0.675],
              [0.61, 0.9],
              [0.39, 0.9],
            ],
          },
          // Warm sunlit wall beam upper-left
          { t: 'semi', cx: 0.5, cy: 0.12, r: 0.12, dir: 'down' },
        ],
      },
      {
        layerId: 's03-slits',
        label: 'Leaf Fenestrations',
        pigment: 0,
        material: 'cutout',
        rotation: 0,
        prims: [
          // Characteristic Matisse monstera slits!
          { t: 'capsule', x1: 0.17, y1: 0.38, x2: 0.28, y2: 0.41, r: 0.022 },
          { t: 'capsule', x1: 0.21, y1: 0.49, x2: 0.31, y2: 0.47, r: 0.022 },
          { t: 'capsule', x1: 0.72, y1: 0.34, x2: 0.83, y2: 0.31, r: 0.022 },
          { t: 'capsule', x1: 0.71, y1: 0.44, x2: 0.82, y2: 0.45, r: 0.022 },
          { t: 'circle', cx: 0.5, cy: 0.25, r: 0.036 },
        ],
      },
    ],
  },

  {
    id: 'studio-04',
    chapterLabel: 'I · Nature & Travel',
    title: 'The Red Fox',
    artMovement: 'After Charley Harper · 04',
    curatorNote: 'Blend amber undercoat and vermilion ears into a curled persimmon fox beneath twilight cobalt pines.',
    parMoves: 6,
    allowFlip: false,
    allowInvert: false,
    allowColorSwap: false,
    sheets: [
      {
        layerId: 's04-fox-body',
        label: 'Fox Body & Tail',
        pigment: 1,
        material: 'vellum',
        rotation: 0,
        prims: [
          // Seated fox chest/body + huge sweeping curved tail
          {
            t: 'poly',
            pts: [
              [0.18, 0.86],
              [0.24, 0.52],
              [0.52, 0.52],
              [0.64, 0.7],
              [0.86, 0.52],
              [0.89, 0.74],
              [0.74, 0.88],
              [0.18, 0.88],
            ],
          },
          // Head base glow
          {
            t: 'poly',
            pts: [
              [0.18, 0.38],
              [0.56, 0.38],
              [0.37, 0.62],
            ],
          },
        ],
      },
      {
        layerId: 's04-fox-ears',
        label: 'Ears & Russet Coat',
        pigment: 4,
        material: 'vellum',
        rotation: 0,
        prims: [
          // Left tall pointed ear
          {
            t: 'poly',
            pts: [
              [0.2, 0.38],
              [0.24, 0.16],
              [0.35, 0.34],
            ],
          },
          // Right tall pointed ear
          {
            t: 'poly',
            pts: [
              [0.39, 0.34],
              [0.5, 0.16],
              [0.54, 0.38],
            ],
          },
          // Fox face diamond
          {
            t: 'poly',
            pts: [
              [0.17, 0.39],
              [0.37, 0.32],
              [0.57, 0.39],
              [0.37, 0.61],
            ],
          },
          // Bushy tail upper flame
          {
            t: 'poly',
            pts: [
              [0.54, 0.74],
              [0.86, 0.5],
              [0.88, 0.74],
              [0.66, 0.86],
            ],
          },
        ],
      },
      {
        layerId: 's04-pines',
        label: 'Pine Grove & Nose',
        pigment: 2,
        material: 'vellum',
        rotation: 0,
        prims: [
          // Tall right pine tree (tucked neatly above tail)
          {
            t: 'poly',
            pts: [
              [0.77, 0.12],
              [0.9, 0.36],
              [0.64, 0.36],
            ],
          },
          {
            t: 'poly',
            pts: [
              [0.77, 0.24],
              [0.92, 0.52],
              [0.62, 0.52],
            ],
          },
          // Crisp obsidian fox nose tip (overlaps amber + vermilion!)
          { t: 'circle', cx: 0.37, cy: 0.585, r: 0.042 },
          // Dark paws base
          { t: 'rect', x: 0.2, y: 0.83, w: 0.32, h: 0.06 },
        ],
      },
      {
        layerId: 's04-cheeks',
        label: 'Cheeks & Tail Tip',
        pigment: 0,
        material: 'cutout',
        rotation: 0,
        prims: [
          // Left white fox cheek wedge
          {
            t: 'poly',
            pts: [
              [0.16, 0.4],
              [0.33, 0.48],
              [0.33, 0.61],
            ],
          },
          // Right white fox cheek wedge
          {
            t: 'poly',
            pts: [
              [0.58, 0.4],
              [0.41, 0.48],
              [0.41, 0.61],
            ],
          },
          // Snowy white tail tip!
          {
            t: 'poly',
            pts: [
              [0.74, 0.56],
              [0.88, 0.48],
              [0.9, 0.72],
            ],
          },
          // Crisp white pine snow highlight
          {
            t: 'poly',
            pts: [
              [0.77, 0.12],
              [0.83, 0.24],
              [0.71, 0.24],
            ],
          },
        ],
      },
    ],
  },

  {
    id: 'studio-05',
    chapterLabel: 'I · Nature & Travel',
    title: 'Coastal Lighthouse',
    artMovement: 'Maritime Travel Poster · 05',
    curatorNote: 'Sweep a golden searchlight across midnight cobalt behind a red-and-white striped beacon.',
    parMoves: 6,
    allowFlip: false,
    allowInvert: false,
    allowColorSwap: false,
    sheets: [
      {
        layerId: 's05-sea-sky',
        label: 'Night Sky & Sea',
        pigment: 2,
        material: 'vellum',
        rotation: 0,
        prims: [
          { t: 'rect', x: 0.08, y: 0.1, w: 0.84, h: 0.36 },
          { t: 'semi', cx: 0.26, cy: 0.88, r: 0.18, dir: 'up' },
          { t: 'semi', cx: 0.58, cy: 0.88, r: 0.18, dir: 'up' },
          { t: 'semi', cx: 0.82, cy: 0.88, r: 0.12, dir: 'up' },
        ],
      },
      {
        layerId: 's05-beam',
        label: 'Searchlight Beam',
        pigment: 1,
        material: 'vellum',
        rotation: 0,
        prims: [
          // Sweeping searchlight cone pouring right from lantern!
          {
            t: 'poly',
            pts: [
              [0.36, 0.27],
              [0.92, 0.12],
              [0.92, 0.5],
              [0.36, 0.36],
            ],
          },
          // Moonlit headland glow
          { t: 'rect', x: 0.08, y: 0.74, w: 0.44, h: 0.16 },
        ],
      },
      {
        layerId: 's05-tower',
        label: 'Lighthouse Tower',
        pigment: 4,
        material: 'card',
        rotation: 0,
        prims: [
          // Domed lantern cupola roof
          {
            t: 'poly',
            pts: [
              [0.24, 0.24],
              [0.33, 0.13],
              [0.42, 0.24],
            ],
          },
          // Gallery deck balcony
          { t: 'rect', x: 0.22, y: 0.35, w: 0.22, h: 0.045 },
          // Tapered lighthouse shaft
          {
            t: 'poly',
            pts: [
              [0.26, 0.24],
              [0.4, 0.24],
              [0.45, 0.88],
              [0.21, 0.88],
            ],
          },
        ],
      },
      {
        layerId: 's05-stripes',
        label: 'Stripes & Lantern',
        pigment: 0,
        material: 'cutout',
        rotation: 0,
        prims: [
          // Glowing white lantern room window
          { t: 'rect', x: 0.28, y: 0.255, w: 0.1, h: 0.09 },
          // Iconic white horizontal lighthouse stripes!
          { t: 'rect', x: 0.23, y: 0.47, w: 0.2, h: 0.095 },
          { t: 'rect', x: 0.21, y: 0.67, w: 0.24, h: 0.095 },
          // Two night stars
          { t: 'circle', cx: 0.72, cy: 0.19, r: 0.032 },
          { t: 'circle', cx: 0.83, cy: 0.31, r: 0.025 },
        ],
      },
    ],
  },

  {
    id: 'studio-06',
    chapterLabel: 'I · Nature & Travel',
    title: 'Koi in the Lotus Pond',
    artMovement: 'Japanese Woodblock · 06',
    curatorNote: 'Overlap sunlit pads and indigo water into emerald lily pads beneath a curving crimson Koi.',
    parMoves: 6,
    allowFlip: false,
    allowInvert: false,
    allowColorSwap: false,
    sheets: [
      {
        layerId: 's06-pads',
        label: 'Lily Pads',
        pigment: 1,
        material: 'vellum',
        rotation: 0,
        prims: [
          { t: 'circle', cx: 0.26, cy: 0.28, r: 0.16 },
          { t: 'circle', cx: 0.76, cy: 0.74, r: 0.15 },
          { t: 'circle', cx: 0.22, cy: 0.76, r: 0.1 },
          { t: 'circle', cx: 0.78, cy: 0.24, r: 0.09 },
        ],
      },
      {
        layerId: 's06-pond',
        label: 'Indigo Pond',
        pigment: 2,
        material: 'vellum',
        rotation: 0,
        prims: [
          { t: 'circle', cx: 0.5, cy: 0.5, r: 0.41 },
        ],
      },
      {
        layerId: 's06-koi',
        label: 'Crimson Koi',
        pigment: 4,
        material: 'card',
        rotation: 0,
        prims: [
          // Plump Koi head & curved S-body
          { t: 'ellipse', cx: 0.52, cy: 0.36, rx: 0.12, ry: 0.16 },
          { t: 'capsule', x1: 0.52, y1: 0.38, x2: 0.42, y2: 0.64, r: 0.088 },
          // Pectoral side fins
          {
            t: 'poly',
            pts: [
              [0.42, 0.35],
              [0.28, 0.46],
              [0.44, 0.49],
            ],
          },
          {
            t: 'poly',
            pts: [
              [0.62, 0.36],
              [0.74, 0.49],
              [0.57, 0.5],
            ],
          },
          // Flowing forked tail fin!
          {
            t: 'poly',
            pts: [
              [0.42, 0.64],
              [0.34, 0.85],
              [0.49, 0.77],
              [0.62, 0.87],
              [0.5, 0.65],
            ],
          },
        ],
      },
      {
        layerId: 's06-spots',
        label: 'Calico & Notches',
        pigment: 0,
        material: 'cutout',
        rotation: 0,
        prims: [
          // Calico spots on Koi back
          { t: 'circle', cx: 0.52, cy: 0.33, r: 0.048 },
          { t: 'circle', cx: 0.44, cy: 0.54, r: 0.042 },
          // Lily pad notches & pond bubbles
          {
            t: 'poly',
            pts: [
              [0.26, 0.28],
              [0.1, 0.22],
              [0.14, 0.36],
            ],
          },
          {
            t: 'poly',
            pts: [
              [0.76, 0.74],
              [0.9, 0.68],
              [0.88, 0.82],
            ],
          },
          { t: 'circle', cx: 0.66, cy: 0.24, r: 0.028 },
        ],
      },
    ],
  },

  // ═══════════════════════════════════════════════════════════════════════
  // GALLERY II · APERTURES, REFLECTIONS & CRAFT (07–12)
  // ═══════════════════════════════════════════════════════════════════════
  {
    id: 'studio-07',
    chapterLabel: 'II · Apertures',
    title: 'Kyoto Moon-Gate Pagoda',
    artMovement: 'Archival Window Mat · 07',
    curatorNote: 'Invert the cobalt wall into a circular Moon-Gate framing a four-tiered autumn pagoda.',
    parMoves: 6,
    allowFlip: false,
    allowInvert: true,
    allowColorSwap: false,
    sheets: [
      {
        layerId: 's07-glow',
        label: 'Dusk Lantern Glow',
        pigment: 1,
        material: 'vellum',
        rotation: 0,
        prims: [
          { t: 'circle', cx: 0.44, cy: 0.44, r: 0.24 },
          { t: 'rect', x: 0.34, y: 0.66, w: 0.32, h: 0.2 },
        ],
      },
      {
        layerId: 's07-pagoda',
        label: 'Four-Tier Pagoda',
        pigment: 4,
        material: 'vellum',
        rotation: 0,
        prims: [
          // Spire finial
          { t: 'rect', x: 0.485, y: 0.16, w: 0.03, h: 0.13 },
          // Tier 1 top roof
          {
            t: 'poly',
            pts: [
              [0.37, 0.34],
              [0.5, 0.25],
              [0.63, 0.34],
            ],
          },
          // Tier 2 roof
          {
            t: 'poly',
            pts: [
              [0.31, 0.48],
              [0.5, 0.38],
              [0.69, 0.48],
            ],
          },
          // Tier 3 roof
          {
            t: 'poly',
            pts: [
              [0.25, 0.63],
              [0.5, 0.52],
              [0.75, 0.63],
            ],
          },
          // Tier 4 wide ground roof
          {
            t: 'poly',
            pts: [
              [0.2, 0.78],
              [0.5, 0.66],
              [0.8, 0.78],
            ],
          },
          // Central core tower
          { t: 'rect', x: 0.42, y: 0.33, w: 0.16, h: 0.53 },
        ],
      },
      {
        layerId: 's07-moongate',
        label: 'Moon-Gate Wall',
        pigment: 2,
        material: 'vellum',
        rotation: 0,
        inverted: true,
        prims: [
          // Single clean non-overlapping circular aperture (off-center slightly so rotation matters!)
          { t: 'circle', cx: 0.5, cy: 0.52, r: 0.36 },
        ],
      },
      {
        layerId: 's07-snow',
        label: 'Moon & Snowfall',
        pigment: 0,
        material: 'cutout',
        rotation: 0,
        prims: [
          // Crisp carved crescent moon overlapping cobalt corner + golden sky!
          { t: 'crescent', cx1: 0.24, cy1: 0.24, r1: 0.1, cx2: 0.29, cy2: 0.21, r2: 0.084 },
          // Corner snow stars in cobalt wall + glowing pagoda doorway
          { t: 'circle', cx: 0.8, cy: 0.2, r: 0.042 },
          { t: 'circle', cx: 0.82, cy: 0.78, r: 0.036 },
          { t: 'circle', cx: 0.18, cy: 0.78, r: 0.036 },
          { t: 'rect', x: 0.46, y: 0.74, w: 0.08, h: 0.12 },
        ],
      },
    ],
  },

  {
    id: 'studio-08',
    chapterLabel: 'II · Apertures',
    title: 'Morning Espresso',
    artMovement: 'Parisian Café Poster · 08',
    curatorNote: 'Swap pigments to pour obsidian coffee into a cobalt cup beside a golden croissant and curling steam.',
    parMoves: 7,
    allowFlip: false,
    allowInvert: false,
    allowColorSwap: true,
    sheets: [
      {
        layerId: 's08-table',
        label: 'Café Table & Croissant',
        pigment: 1,
        material: 'vellum',
        rotation: 0,
        prims: [
          // Warm café tabletop
          { t: 'rect', x: 0.08, y: 0.68, w: 0.84, h: 0.22 },
          // Curved golden croissant resting on right!
          { t: 'crescent', cx1: 0.75, cy1: 0.76, r1: 0.13, cx2: 0.75, cy2: 0.84, r2: 0.1 },
          // Warm sunlit window behind cup
          { t: 'rect', x: 0.14, y: 0.14, w: 0.56, h: 0.44 },
        ],
      },
      {
        layerId: 's08-cup',
        label: 'Espresso Cup & Saucer',
        pigment: 2,
        material: 'vellum',
        rotation: 0,
        prims: [
          // Wide rounded cup bowl
          { t: 'rect', x: 0.22, y: 0.44, w: 0.36, h: 0.12 },
          { t: 'semi', cx: 0.4, cy: 0.56, r: 0.18, dir: 'down' },
          // Curved D-handle on right of cup
          { t: 'ring', cx: 0.59, cy: 0.54, rOut: 0.095, rIn: 0.05 },
          // Flat ceramic saucer
          {
            t: 'poly',
            pts: [
              [0.14, 0.74],
              [0.66, 0.74],
              [0.58, 0.81],
              [0.22, 0.81],
            ],
          },
        ],
      },
      {
        layerId: 's08-crema',
        label: 'Dark Roast & Wall',
        pigment: 4,
        material: 'vellum',
        rotation: 0,
        prims: [
          // Dark roasted coffee interior rim (blends Amber+Cobalt+Vermilion -> Obsidian!)
          { t: 'ellipse', cx: 0.4, cy: 0.45, rx: 0.16, ry: 0.055 },
          // Warm café bistro backdrop right
          { t: 'rect', x: 0.52, y: 0.14, w: 0.38, h: 0.54 },
        ],
      },
      {
        layerId: 's08-steam',
        label: 'Rising Steam',
        pigment: 0,
        material: 'cutout',
        rotation: 0,
        prims: [
          // Three graceful curling steam wisps above the espresso!
          { t: 'capsule', x1: 0.31, y1: 0.36, x2: 0.34, y2: 0.2, r: 0.022 },
          { t: 'capsule', x1: 0.42, y1: 0.34, x2: 0.39, y2: 0.15, r: 0.022 },
          { t: 'capsule', x1: 0.51, y1: 0.37, x2: 0.54, y2: 0.22, r: 0.022 },
          // Glossy ceramic cup reflection
          { t: 'capsule', x1: 0.28, y1: 0.52, x2: 0.3, y2: 0.64, r: 0.02 },
        ],
      },
    ],
  },

  {
    id: 'studio-09',
    chapterLabel: 'II · Apertures',
    title: 'The Blue Whale',
    artMovement: 'Nordic Printmaking · 09',
    curatorNote: 'Flip the breaching cobalt whale and its water spout over rolling emerald waves beneath sunset gold.',
    parMoves: 7,
    allowFlip: true,
    allowInvert: false,
    allowColorSwap: false,
    sheets: [
      {
        layerId: 's09-sun',
        label: 'Sunset & Sea Glow',
        pigment: 1,
        material: 'vellum',
        rotation: 0,
        prims: [
          { t: 'circle', cx: 0.72, cy: 0.3, r: 0.18 },
          { t: 'rect', x: 0.08, y: 0.66, w: 0.84, h: 0.22 },
        ],
      },
      {
        layerId: 's09-whale',
        label: 'Breaching Whale',
        pigment: 2,
        material: 'vellum',
        rotation: 0,
        flipped: true,
        prims: [
          // Broad arched whale head & body
          { t: 'semi', cx: 0.4, cy: 0.62, r: 0.26, dir: 'up' },
          { t: 'rect', x: 0.14, y: 0.6, w: 0.52, h: 0.12 },
          // Sweeping tail stalk + forked tail fluke on right (chiral!)
          {
            t: 'poly',
            pts: [
              [0.6, 0.56],
              [0.79, 0.48],
              [0.76, 0.68],
              [0.62, 0.72],
            ],
          },
          {
            t: 'poly',
            pts: [
              [0.76, 0.5],
              [0.9, 0.36],
              [0.85, 0.53],
              [0.92, 0.62],
              [0.74, 0.56],
            ],
          },
          // Lower ocean waves
          { t: 'semi', cx: 0.22, cy: 0.88, r: 0.14, dir: 'up' },
          { t: 'semi', cx: 0.5, cy: 0.88, r: 0.15, dir: 'up' },
          { t: 'semi', cx: 0.78, cy: 0.88, r: 0.14, dir: 'up' },
        ],
      },
      {
        layerId: 's09-buoy',
        label: 'Sunset Band & Buoy',
        pigment: 4,
        material: 'card',
        rotation: 0,
        prims: [
          // Crisp red lighthouse buoy bobbing on the wave
          {
            t: 'poly',
            pts: [
              [0.14, 0.76],
              [0.2, 0.56],
              [0.26, 0.76],
            ],
          },
          { t: 'rect', x: 0.08, y: 0.83, w: 0.84, h: 0.07 },
        ],
      },
      {
        layerId: 's09-spout',
        label: 'Water Spout & Eye',
        pigment: 0,
        material: 'cutout',
        rotation: 0,
        flipped: true,
        prims: [
          // Bright whale eye
          { t: 'circle', cx: 0.26, cy: 0.54, r: 0.036 },
          // Belly grooves
          { t: 'rect', x: 0.16, y: 0.64, w: 0.26, h: 0.03 },
          // Water fountain spray arcs above forehead!
          { t: 'capsule', x1: 0.38, y1: 0.35, x2: 0.32, y2: 0.17, r: 0.022 },
          { t: 'capsule', x1: 0.42, y1: 0.35, x2: 0.5, y2: 0.19, r: 0.022 },
        ],
      },
    ],
  },

  {
    id: 'studio-10',
    chapterLabel: 'II · Apertures',
    title: 'Hot Air Balloon Over Alps',
    artMovement: 'Swiss Travel Stamp · 10',
    curatorNote: 'Invert the archival cream passe-partout frame to crop a striped balloon drifting over alpine peaks.',
    parMoves: 7,
    allowFlip: false,
    allowInvert: true,
    allowColorSwap: false,
    sheets: [
      {
        layerId: 's10-balloon',
        label: 'Balloon Envelope',
        pigment: 1,
        material: 'vellum',
        rotation: 0,
        prims: [
          { t: 'circle', cx: 0.5, cy: 0.38, r: 0.22 },
          {
            t: 'poly',
            pts: [
              [0.33, 0.48],
              [0.67, 0.48],
              [0.57, 0.65],
              [0.43, 0.65],
            ],
          },
          // Sunlit valley glow behind peaks
          { t: 'rect', x: 0.1, y: 0.68, w: 0.8, h: 0.22 },
        ],
      },
      {
        layerId: 's10-alps',
        label: 'Alpine Peaks & Gores',
        pigment: 2,
        material: 'vellum',
        rotation: 0,
        prims: [
          // Vertical balloon stripes
          { t: 'ellipse', cx: 0.5, cy: 0.4, rx: 0.085, ry: 0.23 },
          // Twin Alpine peaks along bottom!
          {
            t: 'poly',
            pts: [
              [0.08, 0.9],
              [0.3, 0.58],
              [0.52, 0.9],
            ],
          },
          {
            t: 'poly',
            pts: [
              [0.44, 0.9],
              [0.72, 0.54],
              [0.92, 0.9],
            ],
          },
        ],
      },
      {
        layerId: 's10-basket',
        label: 'Crown & Wicker Basket',
        pigment: 4,
        material: 'vellum',
        rotation: 0,
        prims: [
          // Horizontal equator band across balloon
          { t: 'rect', x: 0.28, y: 0.34, w: 0.44, h: 0.095 },
          // Wicker gondola basket underneath!
          { t: 'rect', x: 0.43, y: 0.68, w: 0.14, h: 0.1 },
          // Twin suspension ropes
          { t: 'rect', x: 0.445, y: 0.63, w: 0.02, h: 0.06 },
          { t: 'rect', x: 0.535, y: 0.63, w: 0.02, h: 0.06 },
        ],
      },
      {
        layerId: 's10-frame',
        label: 'Arch Passe-Partout',
        pigment: 0,
        material: 'cutout',
        rotation: 0,
        inverted: true,
        prims: [
          // Clean arched gallery stamp window (slightly offset so rotation matters!)
          {
            t: 'poly',
            pts: [
              [0.16, 0.88],
              [0.16, 0.34],
              [0.26, 0.18],
              [0.42, 0.12],
              [0.58, 0.12],
              [0.74, 0.18],
              [0.84, 0.34],
              [0.84, 0.88],
            ],
          },
        ],
      },
    ],
  },

  {
    id: 'studio-11',
    chapterLabel: 'II · Apertures',
    title: 'The Jazz Saxophone',
    artMovement: 'After Matisse · Jazz (1947) · 11',
    curatorNote: 'Flip the gleaming brass saxophone and swap pigments to set crimson eighth-notes swinging across indigo.',
    parMoves: 8,
    allowFlip: true,
    allowInvert: false,
    allowColorSwap: true,
    sheets: [
      {
        layerId: 's11-stage',
        label: 'Blue Note Stage',
        pigment: 2,
        material: 'vellum',
        rotation: 0,
        prims: [
          { t: 'rect', x: 0.1, y: 0.1, w: 0.44, h: 0.8 },
          { t: 'semi', cx: 0.54, cy: 0.52, r: 0.34, dir: 'right' },
        ],
      },
      {
        layerId: 's11-sax',
        label: 'Brass Saxophone',
        pigment: 1,
        material: 'vellum',
        rotation: 0,
        flipped: true,
        prims: [
          // Curved mouthpiece neck
          { t: 'capsule', x1: 0.24, y1: 0.22, x2: 0.36, y2: 0.16, r: 0.03 },
          // Main slanted brass body tube
          { t: 'capsule', x1: 0.36, y1: 0.17, x2: 0.42, y2: 0.72, r: 0.056 },
          // Curved bottom J-bow
          { t: 'semi', cx: 0.52, cy: 0.72, r: 0.16, dir: 'down' },
          // Flared brass bell opening upward-right!
          {
            t: 'poly',
            pts: [
              [0.56, 0.72],
              [0.58, 0.46],
              [0.78, 0.42],
              [0.7, 0.74],
            ],
          },
        ],
      },
      {
        layerId: 's11-notes',
        label: 'Crimson Music Notes',
        pigment: 4,
        material: 'card',
        rotation: 0,
        flipped: true,
        prims: [
          // Musical note 1 (upper right)
          { t: 'circle', cx: 0.72, cy: 0.32, r: 0.052 },
          { t: 'rect', x: 0.75, y: 0.14, w: 0.032, h: 0.18 },
          { t: 'rect', x: 0.75, y: 0.14, w: 0.12, h: 0.045 },
          // Musical note 2 (mid right)
          { t: 'circle', cx: 0.83, cy: 0.3, r: 0.046 },
          { t: 'rect', x: 0.85, y: 0.14, w: 0.032, h: 0.16 },
          // Accent brass key buttons
          { t: 'circle', cx: 0.4, cy: 0.44, r: 0.034 },
          { t: 'circle', cx: 0.41, cy: 0.56, r: 0.034 },
        ],
      },
      {
        layerId: 's11-shine',
        label: 'Bell Rim & Stars',
        pigment: 0,
        material: 'cutout',
        rotation: 0,
        flipped: true,
        prims: [
          // Hollow inside of J-bow & flared brass bell sheen + bright Blue Note stars
          { t: 'circle', cx: 0.52, cy: 0.71, r: 0.056 },
          { t: 'ellipse', cx: 0.68, cy: 0.46, rx: 0.085, ry: 0.034 },
          { t: 'circle', cx: 0.22, cy: 0.48, r: 0.046 },
          { t: 'circle', cx: 0.24, cy: 0.72, r: 0.038 },
          { t: 'circle', cx: 0.78, cy: 0.64, r: 0.036 },
        ],
      },
    ],
  },

  {
    id: 'studio-12',
    chapterLabel: 'II · Apertures',
    title: 'The Midnight Cat',
    artMovement: 'Nocturne Silhouette · 12',
    curatorNote: 'Frame a persimmon cat inside an inverted cobalt arched window with glowing moonlit almond eyes.',
    parMoves: 8,
    allowFlip: true,
    allowInvert: true,
    allowColorSwap: false,
    sheets: [
      {
        layerId: 's12-room',
        label: 'Moonlit Pane',
        pigment: 1,
        material: 'vellum',
        rotation: 0,
        prims: [
          { t: 'rect', x: 0.14, y: 0.16, w: 0.72, h: 0.68 },
          { t: 'rect', x: 0.08, y: 0.82, w: 0.84, h: 0.08 },
        ],
      },
      {
        layerId: 's12-window',
        label: 'Arched Window Wall',
        pigment: 2,
        material: 'vellum',
        rotation: 0,
        inverted: true,
        prims: [
          // Clean arched window opening (slightly tall so orientation matters!)
          {
            t: 'poly',
            pts: [
              [0.2, 0.82],
              [0.2, 0.36],
              [0.28, 0.22],
              [0.42, 0.15],
              [0.58, 0.15],
              [0.72, 0.22],
              [0.8, 0.36],
              [0.8, 0.82],
            ],
          },
        ],
      },
      {
        layerId: 's12-cat',
        label: 'Seated Cat',
        pigment: 4,
        material: 'vellum',
        rotation: 0,
        flipped: true,
        prims: [
          // Cat round head
          { t: 'circle', cx: 0.44, cy: 0.42, r: 0.115 },
          // Pointed cat ears
          {
            t: 'poly',
            pts: [
              [0.33, 0.39],
              [0.34, 0.23],
              [0.43, 0.33],
            ],
          },
          {
            t: 'poly',
            pts: [
              [0.45, 0.33],
              [0.54, 0.23],
              [0.55, 0.39],
            ],
          },
          // Sleek seated body
          {
            t: 'poly',
            pts: [
              [0.35, 0.5],
              [0.54, 0.5],
              [0.62, 0.82],
              [0.28, 0.82],
            ],
          },
          // Upright curving S-tail sweeping right (strictly chiral!)
          { t: 'capsule', x1: 0.59, y1: 0.78, x2: 0.73, y2: 0.64, r: 0.04 },
          { t: 'capsule', x1: 0.73, y1: 0.64, x2: 0.71, y2: 0.45, r: 0.036 },
        ],
      },
      {
        layerId: 's12-eyes',
        label: 'Cat Eyes & Moon',
        pigment: 0,
        material: 'cutout',
        rotation: 0,
        flipped: true,
        prims: [
          // Glowing pair of alert almond cat eyes!
          { t: 'ellipse', cx: 0.39, cy: 0.415, rx: 0.038, ry: 0.028 },
          { t: 'ellipse', cx: 0.49, cy: 0.415, rx: 0.038, ry: 0.028 },
          // Crescent moon outside the window upper-right!
          { t: 'crescent', cx1: 0.68, cy1: 0.28, r1: 0.088, cx2: 0.73, cy2: 0.24, r2: 0.072 },
          // Starlit sill highlights in cobalt wall corners
          { t: 'circle', cx: 0.14, cy: 0.16, r: 0.036 },
          { t: 'circle', cx: 0.86, cy: 0.16, r: 0.036 },
          { t: 'rect', x: 0.24, y: 0.84, w: 0.52, h: 0.032 },
        ],
      },
    ],
  },

  // ═══════════════════════════════════════════════════════════════════════
  // GALLERY III · COLLECTOR MASTERWORKS (13–18 — Five-Sheet Showstoppers!)
  // ═══════════════════════════════════════════════════════════════════════
  {
    id: 'studio-13',
    chapterLabel: 'III · Masterworks',
    title: 'Toucan in the Canopy',
    artMovement: 'After Charley Harper · 13',
    curatorNote: 'Five-sheet color separation: amber beak, cobalt plumage, scarlet tip, and emerald jungle fronds.',
    parMoves: 9,
    allowFlip: false,
    allowInvert: false,
    allowColorSwap: false,
    sheets: [
      {
        layerId: 's13-beak-leaf',
        label: 'Beak & Tropical Leaf',
        pigment: 1,
        material: 'vellum',
        rotation: 0,
        prims: [
          // Iconic giant sweeping Toucan beak curving right!
          {
            t: 'poly',
            pts: [
              [0.44, 0.2],
              [0.74, 0.2],
              [0.86, 0.34],
              [0.82, 0.41],
              [0.44, 0.38],
            ],
          },
          // Sunlit breast bib + broad lower banana leaf
          { t: 'ellipse', cx: 0.44, cy: 0.44, rx: 0.11, ry: 0.13 },
          { t: 'ellipse', cx: 0.24, cy: 0.26, rx: 0.14, ry: 0.11 },
          { t: 'ellipse', cx: 0.74, cy: 0.76, rx: 0.18, ry: 0.11 },
        ],
      },
      {
        layerId: 's13-body',
        label: 'Toucan Plumage',
        pigment: 2,
        material: 'vellum',
        rotation: 0,
        prims: [
          // Toucan head & rounded back
          { t: 'circle', cx: 0.4, cy: 0.3, r: 0.12 },
          {
            t: 'poly',
            pts: [
              [0.29, 0.34],
              [0.5, 0.36],
              [0.52, 0.68],
              [0.26, 0.66],
            ],
          },
          // Long tapered tail hanging below perch
          {
            t: 'poly',
            pts: [
              [0.27, 0.64],
              [0.41, 0.66],
              [0.35, 0.9],
              [0.21, 0.88],
            ],
          },
          // Overlapping jungle leaves -> Botanical Emerald!
          { t: 'circle', cx: 0.22, cy: 0.26, r: 0.11 },
          { t: 'ellipse', cx: 0.76, cy: 0.76, rx: 0.15, ry: 0.09 },
        ],
      },
      {
        layerId: 's13-scarlet',
        label: 'Scarlet Tip & Wing',
        pigment: 4,
        material: 'vellum',
        rotation: 0,
        prims: [
          // Fiery beak tip (blends Amber+Vermilion -> Persimmon gradient!)
          {
            t: 'poly',
            pts: [
              [0.64, 0.2],
              [0.74, 0.2],
              [0.86, 0.34],
              [0.82, 0.41],
              [0.64, 0.39],
            ],
          },
          // Deep obsidian folded wing overlay (overlaps Cobalt!)
          { t: 'ellipse', cx: 0.36, cy: 0.52, rx: 0.09, ry: 0.15 },
          // Scarlet throat collar
          { t: 'rect', x: 0.36, y: 0.54, w: 0.16, h: 0.05 },
        ],
      },
      {
        layerId: 's13-branch',
        label: 'Sunlit Branch',
        pigment: 1,
        material: 'card',
        rotation: 0,
        prims: [
          { t: 'capsule', x1: 0.1, y1: 0.72, x2: 0.9, y2: 0.62, r: 0.036 },
        ],
      },
      {
        layerId: 's13-eye',
        label: 'Cheek & Eye Ring',
        pigment: 0,
        material: 'cutout',
        rotation: 0,
        prims: [
          // Crisp Charley Harper white cheek & eye ring!
          { t: 'circle', cx: 0.43, cy: 0.29, r: 0.056 },
          // Glossy beak highlight bar
          { t: 'capsule', x1: 0.52, y1: 0.245, x2: 0.74, y2: 0.265, r: 0.018 },
          // Carved tropical leaf notches
          { t: 'capsule', x1: 0.12, y1: 0.26, x2: 0.23, y2: 0.26, r: 0.02 },
          { t: 'capsule', x1: 0.73, y1: 0.76, x2: 0.86, y2: 0.76, r: 0.02 },
        ],
      },
    ],
  },

  {
    id: 'studio-14',
    chapterLabel: 'III · Masterworks',
    title: 'The Paper Crane',
    artMovement: 'Origami Modernism · 14',
    curatorNote: 'Flip the faceted origami wings and neck to soar across a blazing Japanese crimson sun.',
    parMoves: 9,
    allowFlip: true,
    allowInvert: false,
    allowColorSwap: false,
    sheets: [
      {
        layerId: 's14-sun',
        label: 'Crimson Sun',
        pigment: 4,
        material: 'vellum',
        rotation: 0,
        prims: [
          { t: 'circle', cx: 0.5, cy: 0.46, r: 0.31 },
        ],
      },
      {
        layerId: 's14-backwing',
        label: 'Upper Origami Wing',
        pigment: 1,
        material: 'vellum',
        rotation: 0,
        flipped: true,
        prims: [
          // Tall soaring origami back wing
          {
            t: 'poly',
            pts: [
              [0.38, 0.54],
              [0.52, 0.12],
              [0.64, 0.48],
            ],
          },
          // Extended slender origami crane neck & head pointing left!
          {
            t: 'poly',
            pts: [
              [0.36, 0.62],
              [0.18, 0.32],
              [0.09, 0.37],
              [0.2, 0.42],
              [0.32, 0.7],
            ],
          },
        ],
      },
      {
        layerId: 's14-tail',
        label: 'Faceted Tail & Shadow',
        pigment: 2,
        material: 'vellum',
        rotation: 0,
        flipped: true,
        prims: [
          // Geometric folded underbody & soaring tail spire right!
          {
            t: 'poly',
            pts: [
              [0.3, 0.66],
              [0.62, 0.5],
              [0.88, 0.24],
              [0.7, 0.66],
              [0.48, 0.78],
            ],
          },
          // Lower cloud band
          { t: 'rect', x: 0.1, y: 0.82, w: 0.8, h: 0.07 },
        ],
      },
      {
        layerId: 's14-frontwing',
        label: 'Foreground Wing',
        pigment: 1,
        material: 'card',
        rotation: 0,
        flipped: true,
        prims: [
          // Crisp sweeping downward-angled foreground origami wing with 3D shadow!
          {
            t: 'poly',
            pts: [
              [0.36, 0.56],
              [0.68, 0.48],
              [0.82, 0.8],
              [0.44, 0.72],
            ],
          },
        ],
      },
      {
        layerId: 's14-creases',
        label: 'Origami Crease & Mist',
        pigment: 0,
        material: 'cutout',
        rotation: 0,
        flipped: true,
        prims: [
          // Crisp white diamond chest fold
          {
            t: 'poly',
            pts: [
              [0.44, 0.56],
              [0.54, 0.53],
              [0.56, 0.64],
              [0.46, 0.65],
            ],
          },
          // Cloud streaks
          { t: 'capsule', x1: 0.14, y1: 0.85, x2: 0.36, y2: 0.85, r: 0.02 },
          { t: 'circle', cx: 0.2, cy: 0.355, r: 0.018 },
        ],
      },
    ],
  },

  {
    id: 'studio-15',
    chapterLabel: 'III · Masterworks',
    title: 'The Great Horned Owl',
    artMovement: 'Geometric Bestiary · 15',
    curatorNote: 'A perched nocturnal owl built from vaulted wings, twin ear tufts, glowing discs, and golden beak.',
    parMoves: 10,
    allowFlip: false,
    allowInvert: false,
    allowColorSwap: true,
    sheets: [
      {
        layerId: 's15-torso',
        label: 'Owl Torso & Perch',
        pigment: 1,
        material: 'vellum',
        rotation: 0,
        prims: [
          // Rounded oval owl torso
          { t: 'ellipse', cx: 0.5, cy: 0.54, rx: 0.25, ry: 0.29 },
          // Branch perch across bottom
          { t: 'capsule', x1: 0.1, y1: 0.84, x2: 0.9, y2: 0.84, r: 0.04 },
        ],
      },
      {
        layerId: 's15-wings',
        label: 'Ear Tufts & Wings',
        pigment: 2,
        material: 'vellum',
        rotation: 0,
        prims: [
          // Iconic left & right horned ear tufts!
          {
            t: 'poly',
            pts: [
              [0.28, 0.34],
              [0.23, 0.14],
              [0.42, 0.26],
            ],
          },
          {
            t: 'poly',
            pts: [
              [0.58, 0.26],
              [0.77, 0.14],
              [0.72, 0.34],
            ],
          },
          // Left & right folded scalloped wings!
          { t: 'semi', cx: 0.3, cy: 0.58, r: 0.16, dir: 'left' },
          { t: 'semi', cx: 0.7, cy: 0.58, r: 0.16, dir: 'right' },
          // Mossy branch overlap -> Botanical Emerald!
          { t: 'rect', x: 0.18, y: 0.8, w: 0.64, h: 0.08 },
        ],
      },
      {
        layerId: 's15-plumage',
        label: 'Crown & Chest Plumage',
        pigment: 4,
        material: 'vellum',
        rotation: 0,
        prims: [
          // Broad brow & head silhouette
          { t: 'ellipse', cx: 0.5, cy: 0.36, rx: 0.22, ry: 0.15 },
          // Layered feather chevron belly
          {
            t: 'poly',
            pts: [
              [0.34, 0.58],
              [0.5, 0.74],
              [0.66, 0.58],
              [0.62, 0.8],
              [0.38, 0.8],
            ],
          },
        ],
      },
      {
        layerId: 's15-eyes',
        label: 'Facial Eye Discs',
        pigment: 0,
        material: 'cutout',
        rotation: 0,
        prims: [
          // Iconic huge twin owl eye discs!
          { t: 'circle', cx: 0.39, cy: 0.37, r: 0.092 },
          { t: 'circle', cx: 0.61, cy: 0.37, r: 0.092 },
          // Two belly feather scallops
          { t: 'circle', cx: 0.44, cy: 0.68, r: 0.032 },
          { t: 'circle', cx: 0.56, cy: 0.68, r: 0.032 },
        ],
      },
      {
        layerId: 's15-beak',
        label: 'Golden Beak & Pupils',
        pigment: 1,
        material: 'card',
        rotation: 0,
        prims: [
          // Crisp diamond owl beak!
          {
            t: 'poly',
            pts: [
              [0.45, 0.44],
              [0.55, 0.44],
              [0.5, 0.56],
            ],
          },
          // Glowing golden pupils
          { t: 'circle', cx: 0.39, cy: 0.37, r: 0.042 },
          { t: 'circle', cx: 0.61, cy: 0.37, r: 0.042 },
          // Perched talons
          { t: 'rect', x: 0.38, y: 0.8, w: 0.06, h: 0.075 },
          { t: 'rect', x: 0.56, y: 0.8, w: 0.06, h: 0.075 },
        ],
      },
    ],
  },

  {
    id: 'studio-16',
    chapterLabel: 'III · Masterworks',
    title: 'The Retro Rocket',
    artMovement: 'Space-Age Mid-Century · 16',
    curatorNote: 'Invert the cobalt cosmos porthole around a crimson space-age rocket blasting off in amber flame.',
    parMoves: 10,
    allowFlip: false,
    allowInvert: true,
    allowColorSwap: false,
    sheets: [
      {
        layerId: 's16-flame',
        label: 'Exhaust Flame',
        pigment: 1,
        material: 'vellum',
        rotation: 0,
        prims: [
          // Blazing rocket exhaust plume!
          {
            t: 'poly',
            pts: [
              [0.4, 0.69],
              [0.6, 0.69],
              [0.5, 0.92],
            ],
          },
          // Distant ringed amber planet upper-right
          { t: 'circle', cx: 0.78, cy: 0.26, r: 0.085 },
        ],
      },
      {
        layerId: 's16-cosmos',
        label: 'Cobalt Cosmos Frame',
        pigment: 2,
        material: 'vellum',
        rotation: 0,
        inverted: true,
        prims: [
          // Clean circular spacecraft window looking onto launch!
          { t: 'circle', cx: 0.5, cy: 0.48, r: 0.37 },
        ],
      },
      {
        layerId: 's16-rocket',
        label: 'Rocket Fuselage',
        pigment: 4,
        material: 'card',
        rotation: 0,
        prims: [
          // Sleek Tintin-style fuselage & pointed nosecone
          {
            t: 'poly',
            pts: [
              [0.5, 0.13],
              [0.61, 0.32],
              [0.62, 0.66],
              [0.56, 0.72],
              [0.44, 0.72],
              [0.38, 0.66],
              [0.39, 0.32],
            ],
          },
          // Left & right swept aerodynamic fins!
          {
            t: 'poly',
            pts: [
              [0.39, 0.5],
              [0.24, 0.72],
              [0.32, 0.76],
              [0.42, 0.66],
            ],
          },
          {
            t: 'poly',
            pts: [
              [0.61, 0.5],
              [0.76, 0.72],
              [0.68, 0.76],
              [0.58, 0.66],
            ],
          },
        ],
      },
      {
        layerId: 's16-stripes',
        label: 'Nose Band & Stars',
        pigment: 1,
        material: 'vellum',
        rotation: 0,
        prims: [
          // Glowing persimmon noseband & lower hull stripe
          { t: 'rect', x: 0.38, y: 0.28, w: 0.24, h: 0.065 },
          { t: 'rect', x: 0.38, y: 0.6, w: 0.24, h: 0.06 },
          // Star cluster left
          { t: 'circle', cx: 0.22, cy: 0.34, r: 0.036 },
        ],
      },
      {
        layerId: 's16-porthole',
        label: 'Porthole & Sparks',
        pigment: 0,
        material: 'cutout',
        rotation: 0,
        prims: [
          // Iconic round cabin porthole!
          { t: 'circle', cx: 0.5, cy: 0.46, r: 0.072 },
          // Inner white exhaust core
          {
            t: 'poly',
            pts: [
              [0.46, 0.73],
              [0.54, 0.73],
              [0.5, 0.85],
            ],
          },
          // Crisp star pips in cobalt frame
          { t: 'circle', cx: 0.17, cy: 0.18, r: 0.032 },
          { t: 'circle', cx: 0.82, cy: 0.8, r: 0.035 },
        ],
      },
    ],
  },

  {
    id: 'studio-17',
    chapterLabel: 'III · Masterworks',
    title: 'Mediterranean Villa',
    artMovement: 'Coastal Bauhaus · 17',
    curatorNote: 'Flip the terracotta villa roofs and whitewashed walls inside an inverted cobalt coastal arch.',
    parMoves: 10,
    allowFlip: true,
    allowInvert: true,
    allowColorSwap: false,
    sheets: [
      {
        layerId: 's17-sun-hills',
        label: 'Coastal Sun & Hills',
        pigment: 1,
        material: 'vellum',
        rotation: 0,
        prims: [
          { t: 'circle', cx: 0.34, cy: 0.3, r: 0.14 },
          { t: 'semi', cx: 0.38, cy: 0.88, r: 0.31, dir: 'up' },
          { t: 'semi', cx: 0.69, cy: 0.88, r: 0.24, dir: 'up' },
        ],
      },
      {
        layerId: 's17-arch',
        label: 'Cobalt Courtyard Arch',
        pigment: 2,
        material: 'vellum',
        rotation: 0,
        inverted: true,
        prims: [
          // Full-height arched coastal doorway opening!
          {
            t: 'poly',
            pts: [
              [0.18, 0.88],
              [0.18, 0.38],
              [0.28, 0.2],
              [0.44, 0.13],
              [0.56, 0.13],
              [0.72, 0.2],
              [0.82, 0.38],
              [0.82, 0.88],
            ],
          },
        ],
      },
      {
        layerId: 's17-roofs',
        label: 'Terracotta Roofs & Dome',
        pigment: 4,
        material: 'vellum',
        rotation: 0,
        flipped: true,
        prims: [
          // Pitched villa roof left
          {
            t: 'poly',
            pts: [
              [0.2, 0.58],
              [0.4, 0.42],
              [0.6, 0.58],
            ],
          },
          // Domed bell chapel right (chiral layout!)
          { t: 'semi', cx: 0.68, cy: 0.5, r: 0.11, dir: 'up' },
          { t: 'rect', x: 0.57, y: 0.5, w: 0.22, h: 0.34 },
          { t: 'rect', x: 0.24, y: 0.58, w: 0.34, h: 0.28 },
        ],
      },
      {
        layerId: 's17-walls',
        label: 'Whitewashed Facade',
        pigment: 0,
        material: 'cutout',
        rotation: 0,
        flipped: true,
        prims: [
          // Crisp sunlit white plaster front wall + arched doorway!
          { t: 'rect', x: 0.27, y: 0.6, w: 0.28, h: 0.22 },
          { t: 'semi', cx: 0.68, cy: 0.66, r: 0.06, dir: 'up' },
          { t: 'rect', x: 0.62, y: 0.66, w: 0.12, h: 0.14 },
        ],
      },
      {
        layerId: 's17-awning',
        label: 'Sunlit Cypress & Boat',
        pigment: 1,
        material: 'card',
        rotation: 0,
        flipped: true,
        prims: [
          // Tall sunlit cypress spire + warm harbor balcony rail
          {
            t: 'poly',
            pts: [
              [0.22, 0.84],
              [0.26, 0.46],
              [0.3, 0.84],
            ],
          },
          { t: 'rect', x: 0.18, y: 0.82, w: 0.64, h: 0.07 },
        ],
      },
    ],
  },

  {
    id: 'studio-18',
    chapterLabel: 'III · Masterworks',
    title: 'The Vintage Bicycle',
    artMovement: 'Grand Exhibition Finale · 18',
    curatorNote: 'All skills united: invert the evening arch, flip the diamond frame, and swap pigments to ride at dusk.',
    parMoves: 11,
    allowFlip: true,
    allowInvert: true,
    allowColorSwap: true,
    sheets: [
      {
        layerId: 's18-sunset',
        label: 'Evening Sun & Road',
        pigment: 1,
        material: 'vellum',
        rotation: 0,
        prims: [
          // Sunset sun tucked upper-left so yellow bicycle frame pops against cream sky!
          { t: 'circle', cx: 0.34, cy: 0.28, r: 0.145 },
          { t: 'rect', x: 0.08, y: 0.76, w: 0.84, h: 0.14 },
        ],
      },
      {
        layerId: 's18-arch',
        label: 'Cobalt Bridge Frame',
        pigment: 2,
        material: 'vellum',
        rotation: 0,
        inverted: true,
        prims: [
          // Clean circular evening park frame!
          { t: 'circle', cx: 0.5, cy: 0.52, r: 0.38 },
        ],
      },
      {
        layerId: 's18-wheels',
        label: 'Twin Bicycle Wheels',
        pigment: 4,
        material: 'vellum',
        rotation: 0,
        flipped: true,
        prims: [
          // Rear wheel ring
          { t: 'ring', cx: 0.28, cy: 0.66, rOut: 0.155, rIn: 0.105 },
          // Front wheel ring
          { t: 'ring', cx: 0.72, cy: 0.66, rOut: 0.155, rIn: 0.105 },
          // Front wicker handlebar basket (makes wheels chiral!)
          { t: 'rect', x: 0.68, y: 0.35, w: 0.14, h: 0.11 },
        ],
      },
      {
        layerId: 's18-frame',
        label: 'Diamond Frame & Bars',
        pigment: 1,
        material: 'card',
        rotation: 0,
        flipped: true,
        prims: [
          // Classic bicycle diamond frame tubes!
          { t: 'capsule', x1: 0.28, y1: 0.66, x2: 0.48, y2: 0.66, r: 0.022 },
          { t: 'capsule', x1: 0.28, y1: 0.66, x2: 0.4, y2: 0.44, r: 0.022 },
          { t: 'capsule', x1: 0.48, y1: 0.66, x2: 0.4, y2: 0.44, r: 0.022 },
          { t: 'capsule', x1: 0.4, y1: 0.44, x2: 0.63, y2: 0.44, r: 0.022 },
          { t: 'capsule', x1: 0.48, y1: 0.66, x2: 0.63, y2: 0.44, r: 0.022 },
          // Front fork & handlebar stem
          { t: 'capsule', x1: 0.72, y1: 0.66, x2: 0.6, y2: 0.33, r: 0.022 },
          { t: 'capsule', x1: 0.56, y1: 0.33, x2: 0.68, y2: 0.33, r: 0.024 },
          // Saddle!
          { t: 'capsule', x1: 0.33, y1: 0.4, x2: 0.44, y2: 0.4, r: 0.026 },
        ],
      },
      {
        layerId: 's18-hubs',
        label: 'Wheel Hubs & Moon',
        pigment: 0,
        material: 'cutout',
        rotation: 0,
        flipped: true,
        prims: [
          // Bright wheel hub discs + evening stars & road dashes in cobalt frame!
          { t: 'circle', cx: 0.28, cy: 0.66, r: 0.054 },
          { t: 'circle', cx: 0.72, cy: 0.66, r: 0.054 },
          { t: 'crescent', cx1: 0.22, cy1: 0.22, r1: 0.085, cx2: 0.27, cy2: 0.19, r2: 0.07 },
          { t: 'circle', cx: 0.84, cy: 0.16, r: 0.036 },
          { t: 'rect', x: 0.26, y: 0.82, w: 0.48, h: 0.032 },
        ],
      },
    ],
  },
];

/**
 * 12 Additional Daily-Exclusive Hand-Illustrated Masterworks (bringing our bespoke illustrated library to 30!).
 * Paired with selected Studio masterpieces across all 6 Daily tiers so every Daily Exhibition is 100% iconic art!
 */
export const DAILY_EXTRA_ARTWORKS: Record<string, IllustratedArtwork> = {
  'd-sailboat': {
    id: 'd-sailboat',
    title: 'Harbor Sailboat',
    artMovement: 'Bauhaus Maritime Print',
    curatorNote: 'Overlap amber sun and cobalt waves into emerald swells beneath a twin-sail crimson yacht.',
    parMoves: 4,
    allowFlip: false,
    allowInvert: false,
    allowColorSwap: false,
    sheets: [
      {
        layerId: 'dx-sail-sun',
        label: 'Harbor Sun',
        pigment: 1,
        material: 'vellum',
        rotation: 0,
        prims: [
          { t: 'circle', cx: 0.7, cy: 0.32, r: 0.2 },
          { t: 'rect', x: 0.08, y: 0.7, w: 0.84, h: 0.2 },
        ],
      },
      {
        layerId: 'dx-sail-sea',
        label: 'Waves & Jib Sail',
        pigment: 2,
        material: 'vellum',
        rotation: 0,
        prims: [
          // Small triangular foresail (blends emerald where sun hits!)
          {
            t: 'poly',
            pts: [
              [0.54, 0.24],
              [0.78, 0.62],
              [0.54, 0.62],
            ],
          },
          // Rolling cobalt sea waves
          { t: 'semi', cx: 0.22, cy: 0.88, r: 0.16, dir: 'up' },
          { t: 'semi', cx: 0.5, cy: 0.88, r: 0.17, dir: 'up' },
          { t: 'semi', cx: 0.78, cy: 0.88, r: 0.16, dir: 'up' },
        ],
      },
      {
        layerId: 'dx-sail-hull',
        label: 'Mainsail & Hull',
        pigment: 4,
        material: 'card',
        rotation: 0,
        prims: [
          // Tall dramatic mainsail
          {
            t: 'poly',
            pts: [
              [0.49, 0.14],
              [0.49, 0.63],
              [0.18, 0.63],
            ],
          },
          // Sleek yacht hull!
          {
            t: 'poly',
            pts: [
              [0.14, 0.67],
              [0.84, 0.67],
              [0.72, 0.81],
              [0.24, 0.81],
            ],
          },
        ],
      },
    ],
  },

  'd-umbrella': {
    id: 'd-umbrella',
    title: 'Red Umbrella in Rain',
    artMovement: 'Parisian Rain Study',
    curatorNote: 'Layer golden streetlamp reflections and diagonal cobalt rain beneath a crimson umbrella.',
    parMoves: 4,
    allowFlip: false,
    allowInvert: false,
    allowColorSwap: false,
    sheets: [
      {
        layerId: 'dx-umb-glow',
        label: 'Streetlamp Puddles',
        pigment: 1,
        material: 'vellum',
        rotation: 0,
        prims: [
          { t: 'circle', cx: 0.26, cy: 0.24, r: 0.15 },
          { t: 'ellipse', cx: 0.5, cy: 0.84, rx: 0.38, ry: 0.08 },
        ],
      },
      {
        layerId: 'dx-umb-rain',
        label: 'Slanting Rain',
        pigment: 2,
        material: 'vellum',
        rotation: 0,
        prims: [
          { t: 'capsule', x1: 0.22, y1: 0.14, x2: 0.14, y2: 0.44, r: 0.022 },
          { t: 'capsule', x1: 0.42, y1: 0.12, x2: 0.34, y2: 0.4, r: 0.022 },
          { t: 'capsule', x1: 0.64, y1: 0.14, x2: 0.56, y2: 0.44, r: 0.022 },
          { t: 'capsule', x1: 0.84, y1: 0.16, x2: 0.74, y2: 0.54, r: 0.022 },
          { t: 'capsule', x1: 0.26, y1: 0.58, x2: 0.18, y2: 0.84, r: 0.022 },
          { t: 'capsule', x1: 0.8, y1: 0.62, x2: 0.72, y2: 0.86, r: 0.022 },
        ],
      },
      {
        layerId: 'dx-umb-canopy',
        label: 'Crimson Umbrella',
        pigment: 4,
        material: 'card',
        rotation: 0,
        prims: [
          // Umbrella dome canopy
          { t: 'semi', cx: 0.5, cy: 0.54, r: 0.34, dir: 'up' },
          // Tip finial
          { t: 'rect', x: 0.482, y: 0.14, w: 0.036, h: 0.08 },
          // Shaft & J-curved handle!
          { t: 'rect', x: 0.482, y: 0.54, w: 0.036, h: 0.28 },
          { t: 'arch', cx: 0.43, cy: 0.81, rOut: 0.088, rIn: 0.052, dir: 'down' },
        ],
      },
    ],
  },

  'd-windmill': {
    id: 'd-windmill',
    title: 'Windmill on the Hill',
    artMovement: 'Dutch Modernist Poster',
    curatorNote: 'Overlap sunset gold and cobalt meadow into an emerald hill behind turning crimson windmill blades.',
    parMoves: 4,
    allowFlip: false,
    allowInvert: false,
    allowColorSwap: false,
    sheets: [
      {
        layerId: 'dx-wm-sun',
        label: 'Meadow Sun',
        pigment: 1,
        material: 'vellum',
        rotation: 0,
        prims: [
          { t: 'circle', cx: 0.28, cy: 0.3, r: 0.18 },
          { t: 'semi', cx: 0.5, cy: 0.9, r: 0.42, dir: 'up' },
        ],
      },
      {
        layerId: 'dx-wm-tower',
        label: 'Mill & Meadow',
        pigment: 2,
        material: 'vellum',
        rotation: 0,
        prims: [
          // Tapered Dutch mill tower
          {
            t: 'poly',
            pts: [
              [0.42, 0.34],
              [0.58, 0.34],
              [0.66, 0.88],
              [0.34, 0.88],
            ],
          },
          { t: 'semi', cx: 0.5, cy: 0.34, r: 0.085, dir: 'up' },
          // Green rolling hill base
          { t: 'rect', x: 0.08, y: 0.74, w: 0.84, h: 0.16 },
        ],
      },
      {
        layerId: 'dx-wm-blades',
        label: 'Windmill Sails',
        pigment: 4,
        material: 'card',
        rotation: 0,
        prims: [
          // 4 iconic crossed Dutch windmill blades!
          { t: 'capsule', x1: 0.24, y1: 0.16, x2: 0.76, y2: 0.64, r: 0.036 },
          { t: 'capsule', x1: 0.76, y1: 0.16, x2: 0.24, y2: 0.64, r: 0.036 },
          // Hub disc
          { t: 'circle', cx: 0.5, cy: 0.4, r: 0.055 },
        ],
      },
    ],
  },

  'd-cabin': {
    id: 'd-cabin',
    title: 'A-Frame Forest Cabin',
    artMovement: 'Nordic Woodblock Print',
    curatorNote: 'Overlap moonlit amber and cobalt evergreens into emerald pines flanking a cozy crimson A-frame.',
    parMoves: 4,
    allowFlip: false,
    allowInvert: false,
    allowColorSwap: false,
    sheets: [
      {
        layerId: 'dx-cab-moon',
        label: 'Harvest Moon & Glow',
        pigment: 1,
        material: 'vellum',
        rotation: 0,
        prims: [
          { t: 'circle', cx: 0.74, cy: 0.26, r: 0.16 },
          { t: 'rect', x: 0.08, y: 0.66, w: 0.84, h: 0.24 },
        ],
      },
      {
        layerId: 'dx-cab-pines',
        label: 'Evergreen Pines',
        pigment: 2,
        material: 'vellum',
        rotation: 0,
        prims: [
          // Left tall layered pine
          {
            t: 'poly',
            pts: [
              [0.2, 0.2],
              [0.34, 0.58],
              [0.08, 0.58],
            ],
          },
          {
            t: 'poly',
            pts: [
              [0.2, 0.42],
              [0.36, 0.86],
              [0.08, 0.86],
            ],
          },
          // Right pine
          {
            t: 'poly',
            pts: [
              [0.8, 0.3],
              [0.92, 0.86],
              [0.66, 0.86],
            ],
          },
        ],
      },
      {
        layerId: 'dx-cab-house',
        label: 'A-Frame Cabin',
        pigment: 4,
        material: 'card',
        rotation: 0,
        prims: [
          // Chimney
          { t: 'rect', x: 0.58, y: 0.36, w: 0.075, h: 0.2 },
          // Iconic steep A-frame gable roof & cabin walls!
          {
            t: 'poly',
            pts: [
              [0.5, 0.28],
              [0.78, 0.88],
              [0.22, 0.88],
            ],
          },
        ],
      },
    ],
  },

  'd-teapot': {
    id: 'd-teapot',
    title: 'The Bauhaus Teapot',
    artMovement: 'Weimar Metalwork Study',
    curatorNote: 'Carve rising white steam behind a bold crimson Bauhaus teapot with curved spout and ring handle.',
    parMoves: 5,
    allowFlip: false,
    allowInvert: false,
    allowColorSwap: false,
    sheets: [
      {
        layerId: 'dx-tp-bg',
        label: 'Cobalt Wall & Mat',
        pigment: 2,
        material: 'vellum',
        rotation: 0,
        prims: [
          { t: 'rect', x: 0.1, y: 0.12, w: 0.8, h: 0.44 },
          { t: 'rect', x: 0.1, y: 0.78, w: 0.8, h: 0.12 },
        ],
      },
      {
        layerId: 'dx-tp-steam',
        label: 'Steam & Highlights',
        pigment: 0,
        material: 'cutout',
        rotation: 0,
        prims: [
          // Rising steam clouds from spout!
          { t: 'circle', cx: 0.21, cy: 0.26, r: 0.068 },
          { t: 'circle', cx: 0.31, cy: 0.2, r: 0.058 },
          { t: 'circle', cx: 0.24, cy: 0.38, r: 0.044 },
          // Table stripe reflection
          { t: 'rect', x: 0.18, y: 0.82, w: 0.64, h: 0.032 },
        ],
      },
      {
        layerId: 'dx-tp-pot',
        label: 'Bauhaus Teapot',
        pigment: 4,
        material: 'card',
        rotation: 0,
        prims: [
          // Round geometric teapot body
          { t: 'circle', cx: 0.52, cy: 0.62, r: 0.22 },
          // Flat lid knob finial
          { t: 'circle', cx: 0.52, cy: 0.37, r: 0.048 },
          // Sleek pouring spout on left!
          {
            t: 'poly',
            pts: [
              [0.34, 0.58],
              [0.14, 0.44],
              [0.18, 0.39],
              [0.38, 0.52],
            ],
          },
          // Ring handle on right!
          { t: 'ring', cx: 0.76, cy: 0.6, rOut: 0.12, rIn: 0.068 },
        ],
      },
    ],
  },

  'd-ramen': {
    id: 'd-ramen',
    title: 'Ramen & Chopsticks',
    artMovement: 'Tokyo Diner Woodblock',
    curatorNote: 'Carve steaming noodle waves and naruto fishcake from cobalt night behind a crimson ramen bowl.',
    parMoves: 5,
    allowFlip: false,
    allowInvert: false,
    allowColorSwap: false,
    sheets: [
      {
        layerId: 'dx-rm-bg',
        label: 'Indigo Noren Curtain',
        pigment: 2,
        material: 'vellum',
        rotation: 0,
        prims: [
          { t: 'rect', x: 0.08, y: 0.1, w: 0.84, h: 0.46 },
          { t: 'rect', x: 0.12, y: 0.82, w: 0.76, h: 0.08 },
        ],
      },
      {
        layerId: 'dx-rm-steam',
        label: 'Steam & Naruto',
        pigment: 0,
        material: 'cutout',
        rotation: 0,
        prims: [
          // Rising ramen steam ribbons
          { t: 'capsule', x1: 0.28, y1: 0.44, x2: 0.31, y2: 0.18, r: 0.028 },
          { t: 'capsule', x1: 0.48, y1: 0.42, x2: 0.45, y2: 0.14, r: 0.028 },
          { t: 'capsule', x1: 0.66, y1: 0.44, x2: 0.69, y2: 0.2, r: 0.028 },
          // Round white naruto fishcake disc peeking from bowl!
          { t: 'circle', cx: 0.34, cy: 0.51, r: 0.078 },
        ],
      },
      {
        layerId: 'dx-rm-bowl',
        label: 'Ramen Bowl & Sticks',
        pigment: 4,
        material: 'card',
        rotation: 0,
        prims: [
          // Bold ceramic ramen bowl hemisphere + foot ring
          { t: 'semi', cx: 0.5, cy: 0.54, r: 0.33, dir: 'down' },
          { t: 'rect', x: 0.36, y: 0.82, w: 0.28, h: 0.075 },
          // Iconic pair of diagonal chopsticks lifting noodles!
          { t: 'capsule', x1: 0.48, y1: 0.54, x2: 0.9, y2: 0.28, r: 0.018 },
          { t: 'capsule', x1: 0.48, y1: 0.54, x2: 0.9, y2: 0.38, r: 0.018 },
        ],
      },
    ],
  },

  'd-swan': {
    id: 'd-swan',
    title: 'Swan on Mirror Lake',
    artMovement: 'Matisse Paper Cut-Out',
    curatorNote: 'Carve a graceful ivory swan out of a deep cobalt lagoon beneath a glowing crimson sun.',
    parMoves: 5,
    allowFlip: false,
    allowInvert: false,
    allowColorSwap: false,
    sheets: [
      {
        layerId: 'dx-sw-lake',
        label: 'Mirror Lagoon',
        pigment: 2,
        material: 'vellum',
        rotation: 0,
        prims: [
          { t: 'rect', x: 0.08, y: 0.26, w: 0.84, h: 0.64 },
        ],
      },
      {
        layerId: 'dx-sw-swan',
        label: 'Ivory Swan',
        pigment: 0,
        material: 'cutout',
        rotation: 0,
        prims: [
          // Plump floating swan body & arched tail
          { t: 'semi', cx: 0.46, cy: 0.72, r: 0.26, dir: 'up' },
          {
            t: 'poly',
            pts: [
              [0.14, 0.62],
              [0.34, 0.58],
              [0.24, 0.72],
            ],
          },
          // Graceful curved S-neck rising to head!
          { t: 'capsule', x1: 0.64, y1: 0.66, x2: 0.66, y2: 0.34, r: 0.044 },
          { t: 'circle', cx: 0.72, cy: 0.32, r: 0.068 },
          // Water ripple line
          { t: 'rect', x: 0.16, y: 0.79, w: 0.66, h: 0.036 },
        ],
      },
      {
        layerId: 'dx-sw-sun',
        label: 'Sun & Swan Beak',
        pigment: 4,
        material: 'card',
        rotation: 0,
        prims: [
          // Crimson rising sun upper-left
          { t: 'circle', cx: 0.28, cy: 0.24, r: 0.14 },
          // Sharp crimson swan beak!
          {
            t: 'poly',
            pts: [
              [0.76, 0.29],
              [0.89, 0.35],
              [0.76, 0.37],
            ],
          },
        ],
      },
    ],
  },

  'd-camera': {
    id: 'd-camera',
    title: 'Vintage Rangefinder',
    artMovement: 'Bauhaus Industrial Poster',
    curatorNote: 'Stack amber flash, cobalt rangefinder body, and vermilion rings to build a Leica lens in obsidian.',
    parMoves: 6,
    allowFlip: false,
    allowInvert: false,
    allowColorSwap: false,
    sheets: [
      {
        layerId: 'dx-cam-glow',
        label: 'Flash & Grip',
        pigment: 1,
        material: 'vellum',
        rotation: 0,
        prims: [
          // Top metallic deck plate & camera flash glow
          { t: 'rect', x: 0.12, y: 0.26, w: 0.76, h: 0.16 },
          { t: 'circle', cx: 0.52, cy: 0.58, r: 0.21 },
          // Top flash shoe
          { t: 'rect', x: 0.42, y: 0.16, w: 0.2, h: 0.11 },
        ],
      },
      {
        layerId: 'dx-cam-body',
        label: 'Camera Body',
        pigment: 2,
        material: 'vellum',
        rotation: 0,
        prims: [
          // Main camera rectangle body
          { t: 'rect', x: 0.12, y: 0.36, w: 0.76, h: 0.46 },
          // Viewfinder rectangle window upper-left
          { t: 'rect', x: 0.18, y: 0.22, w: 0.16, h: 0.14 },
        ],
      },
      {
        layerId: 'dx-cam-lens',
        label: 'Lens Barrel & Shutter',
        pigment: 4,
        material: 'vellum',
        rotation: 0,
        prims: [
          // Iconic red shutter release button!
          { t: 'rect', x: 0.7, y: 0.19, w: 0.12, h: 0.08 },
          // Outer lens barrel (overlaps Amber+Cobalt -> Obsidian ring!)
          { t: 'circle', cx: 0.52, cy: 0.58, r: 0.185 },
        ],
      },
      {
        layerId: 'dx-cam-glass',
        label: 'Golden Lens Aperture',
        pigment: 1,
        material: 'card',
        rotation: 0,
        prims: [
          // Concentric brass aperture ring & Leica badge dot!
          { t: 'ring', cx: 0.52, cy: 0.58, rOut: 0.12, rIn: 0.065 },
          { t: 'circle', cx: 0.25, cy: 0.48, r: 0.045 },
        ],
      },
    ],
  },

  'd-piano': {
    id: 'd-piano',
    title: 'The Grand Piano',
    artMovement: 'After Paul Klee · Polyphony',
    curatorNote: 'Overlap warm spotlight, cobalt soundboard, and crimson curtains into an obsidian grand piano.',
    parMoves: 6,
    allowFlip: false,
    allowInvert: false,
    allowColorSwap: false,
    sheets: [
      {
        layerId: 'dx-pn-spot',
        label: 'Concert Spotlight',
        pigment: 1,
        material: 'vellum',
        rotation: 0,
        prims: [
          {
            t: 'poly',
            pts: [
              [0.34, 0.1],
              [0.68, 0.1],
              [0.9, 0.88],
              [0.12, 0.88],
            ],
          },
        ],
      },
      {
        layerId: 'dx-pn-body',
        label: 'Grand Piano Wing',
        pigment: 2,
        material: 'vellum',
        rotation: 0,
        prims: [
          // Sweeping lifted grand piano lid!
          {
            t: 'poly',
            pts: [
              [0.16, 0.52],
              [0.56, 0.2],
              [0.84, 0.48],
              [0.16, 0.56],
            ],
          },
          // Piano rim case & three tapered concert legs!
          { t: 'rect', x: 0.16, y: 0.54, w: 0.68, h: 0.14 },
          { t: 'rect', x: 0.2, y: 0.68, w: 0.065, h: 0.22 },
          { t: 'rect', x: 0.74, y: 0.68, w: 0.065, h: 0.22 },
          { t: 'rect', x: 0.46, y: 0.68, w: 0.065, h: 0.2 },
        ],
      },
      {
        layerId: 'dx-pn-curtain',
        label: 'Stage Velvet & Prop',
        pigment: 4,
        material: 'vellum',
        rotation: 0,
        prims: [
          // Velvet stage curtain upper-left & deep piano case overlay
          { t: 'rect', x: 0.08, y: 0.1, w: 0.22, h: 0.66 },
          { t: 'rect', x: 0.16, y: 0.54, w: 0.68, h: 0.12 },
        ],
      },
      {
        layerId: 'dx-pn-keys',
        label: 'Ivory Keys & Music',
        pigment: 1,
        material: 'card',
        rotation: 0,
        prims: [
          // Keyboard row + lid prop stick!
          { t: 'rect', x: 0.18, y: 0.57, w: 0.44, h: 0.065 },
          { t: 'capsule', x1: 0.72, y1: 0.54, x2: 0.62, y2: 0.34, r: 0.016 },
          // Floating golden note
          { t: 'circle', cx: 0.78, cy: 0.26, r: 0.048 },
          { t: 'rect', x: 0.805, y: 0.12, w: 0.026, h: 0.14 },
        ],
      },
    ],
  },

  'd-submarine': {
    id: 'd-submarine',
    title: 'Submarine Porthole',
    artMovement: 'Deep-Sea Aperture Print',
    curatorNote: 'Invert the cobalt steel hull into a submarine porthole spying emerald kelp and a crimson reef fish.',
    parMoves: 7,
    allowFlip: false,
    allowInvert: true,
    allowColorSwap: false,
    sheets: [
      {
        layerId: 'dx-sub-kelp',
        label: 'Sunlit Kelp',
        pigment: 1,
        material: 'vellum',
        rotation: 0,
        prims: [
          { t: 'capsule', x1: 0.26, y1: 0.88, x2: 0.3, y2: 0.36, r: 0.045 },
          { t: 'capsule', x1: 0.72, y1: 0.88, x2: 0.68, y2: 0.44, r: 0.042 },
          { t: 'circle', cx: 0.46, cy: 0.24, r: 0.14 },
        ],
      },
      {
        layerId: 'dx-sub-hull',
        label: 'Porthole Hull',
        pigment: 2,
        material: 'vellum',
        rotation: 0,
        inverted: true,
        prims: [
          { t: 'circle', cx: 0.5, cy: 0.5, r: 0.34 },
        ],
      },
      {
        layerId: 'dx-sub-fish',
        label: 'Reef Fish',
        pigment: 4,
        material: 'card',
        rotation: 0,
        prims: [
          // Plump geometric reef fish swimming left!
          { t: 'ellipse', cx: 0.47, cy: 0.54, rx: 0.15, ry: 0.11 },
          {
            t: 'poly',
            pts: [
              [0.6, 0.54],
              [0.76, 0.42],
              [0.74, 0.66],
            ],
          },
          // Dorsal fin
          {
            t: 'poly',
            pts: [
              [0.42, 0.44],
              [0.54, 0.34],
              [0.56, 0.45],
            ],
          },
        ],
      },
      {
        layerId: 'dx-sub-bubbles',
        label: 'Bubbles & Rivets',
        pigment: 0,
        material: 'cutout',
        rotation: 0,
        prims: [
          // Fish eye + stripe + rising bubbles + crisp steel hull rivets!
          { t: 'circle', cx: 0.38, cy: 0.52, r: 0.034 },
          { t: 'rect', x: 0.48, y: 0.46, w: 0.036, h: 0.15 },
          { t: 'circle', cx: 0.27, cy: 0.44, r: 0.038 },
          { t: 'circle', cx: 0.15, cy: 0.15, r: 0.044 },
          { t: 'circle', cx: 0.85, cy: 0.15, r: 0.044 },
          { t: 'circle', cx: 0.15, cy: 0.85, r: 0.044 },
          { t: 'circle', cx: 0.85, cy: 0.85, r: 0.044 },
        ],
      },
    ],
  },

  'd-flamingo': {
    id: 'd-flamingo',
    title: 'Flamingo in Lagoon',
    artMovement: 'After Charley Harper · Tropical',
    curatorNote: 'Flip the graceful S-necked crimson flamingo standing poised above emerald lagoon ripples.',
    parMoves: 8,
    allowFlip: true,
    allowInvert: false,
    allowColorSwap: false,
    sheets: [
      {
        layerId: 'dx-fl-water',
        label: 'Lagoon Ripples',
        pigment: 2,
        material: 'vellum',
        rotation: 0,
        prims: [
          { t: 'rect', x: 0.08, y: 0.72, w: 0.84, h: 0.18 },
          { t: 'semi', cx: 0.26, cy: 0.74, r: 0.14, dir: 'up' },
          { t: 'semi', cx: 0.74, cy: 0.74, r: 0.14, dir: 'up' },
        ],
      },
      {
        layerId: 'dx-fl-bird',
        label: 'Standing Flamingo',
        pigment: 4,
        material: 'vellum',
        rotation: 0,
        flipped: true,
        prims: [
          // Plump oval flamingo body
          { t: 'ellipse', cx: 0.44, cy: 0.48, rx: 0.18, ry: 0.12 },
          // Sweeping slender S-neck rising to curved head & hooked beak!
          { t: 'capsule', x1: 0.58, y1: 0.46, x2: 0.64, y2: 0.22, r: 0.034 },
          { t: 'circle', cx: 0.68, cy: 0.2, r: 0.056 },
          {
            t: 'poly',
            pts: [
              [0.72, 0.18],
              [0.84, 0.27],
              [0.74, 0.27],
            ],
          },
          // One straight standing leg + one folded triangle leg!
          { t: 'rect', x: 0.44, y: 0.58, w: 0.032, h: 0.3 },
          { t: 'capsule', x1: 0.45, y1: 0.6, x2: 0.31, y2: 0.71, r: 0.018 },
          { t: 'capsule', x1: 0.31, y1: 0.71, x2: 0.46, y2: 0.74, r: 0.018 },
        ],
      },
      {
        layerId: 'dx-fl-sun',
        label: 'Tropical Sunrise',
        pigment: 1,
        material: 'card',
        rotation: 0,
        prims: [
          // Positioned on RIGHT so flipped flamingo head & curved beak shine against crisp sky on LEFT!
          { t: 'circle', cx: 0.76, cy: 0.26, r: 0.135 },
          { t: 'rect', x: 0.08, y: 0.83, w: 0.84, h: 0.07 },
        ],
      },
      {
        layerId: 'dx-fl-wing',
        label: 'Plume & Water Sheen',
        pigment: 0,
        material: 'cutout',
        rotation: 0,
        flipped: true,
        prims: [
          { t: 'crescent', cx1: 0.42, cy1: 0.48, r1: 0.11, cx2: 0.47, cy2: 0.42, r2: 0.09 },
          { t: 'rect', x: 0.16, y: 0.77, w: 0.24, h: 0.03 },
          { t: 'rect', x: 0.58, y: 0.77, w: 0.24, h: 0.03 },
        ],
      },
    ],
  },

  'd-polarbear': {
    id: 'd-polarbear',
    title: 'Polar Bear & Aurora',
    artMovement: 'Arctic Woodblock Finale',
    curatorNote: 'Invert the polar sky arch over emerald aurora ribbons as an ivory polar bear strides across dusk ice.',
    parMoves: 10,
    allowFlip: true,
    allowInvert: true,
    allowColorSwap: false,
    sheets: [
      {
        layerId: 'dx-pb-aurora',
        label: 'Aurora Ribbon',
        pigment: 1,
        material: 'vellum',
        rotation: 0,
        prims: [
          // Sweeping glowing aurora ribbon across arctic sky!
          {
            t: 'poly',
            pts: [
              [0.12, 0.42],
              [0.42, 0.18],
              [0.68, 0.32],
              [0.9, 0.16],
              [0.9, 0.36],
              [0.66, 0.48],
              [0.4, 0.36],
              [0.12, 0.56],
            ],
          },
        ],
      },
      {
        layerId: 'dx-pb-sky',
        label: 'Arctic Sky Arch',
        pigment: 2,
        material: 'vellum',
        rotation: 0,
        inverted: true,
        prims: [
          // Clean arch opening framing polar horizon!
          {
            t: 'poly',
            pts: [
              [0.14, 0.88],
              [0.14, 0.44],
              [0.24, 0.24],
              [0.42, 0.16],
              [0.58, 0.16],
              [0.76, 0.24],
              [0.86, 0.44],
              [0.86, 0.88],
            ],
          },
        ],
      },
      {
        layerId: 'dx-pb-ice',
        label: 'Dusk Ice Floe',
        pigment: 4,
        material: 'vellum',
        rotation: 0,
        prims: [
          // Glowing twilight horizon & ice sheet behind bear!
          { t: 'rect', x: 0.12, y: 0.48, w: 0.76, h: 0.38 },
        ],
      },
      {
        layerId: 'dx-pb-bear',
        label: 'Striding Polar Bear',
        pigment: 0,
        material: 'cutout',
        rotation: 0,
        flipped: true,
        prims: [
          // Sleek majestic Polar Bear silhouette (sloping neck, tapered muzzle, striding legs!)
          { t: 'ellipse', cx: 0.44, cy: 0.63, rx: 0.18, ry: 0.1 },
          // Extended polar bear neck + tapered snout
          {
            t: 'poly',
            pts: [
              [0.54, 0.56],
              [0.69, 0.58],
              [0.78, 0.63],
              [0.76, 0.68],
              [0.56, 0.69],
            ],
          },
          // Small upright rounded polar bear ear
          { t: 'circle', cx: 0.62, cy: 0.555, r: 0.026 },
          // Four crisp striding legs!
          { t: 'rect', x: 0.29, y: 0.68, w: 0.062, h: 0.14 },
          { t: 'rect', x: 0.39, y: 0.7, w: 0.056, h: 0.12 },
          { t: 'rect', x: 0.52, y: 0.68, w: 0.062, h: 0.14 },
          { t: 'rect', x: 0.6, y: 0.7, w: 0.052, h: 0.12 },
          // Small tail tuft
          { t: 'circle', cx: 0.26, cy: 0.6, r: 0.026 },
        ],
      },
      {
        layerId: 'dx-pb-bergs',
        label: 'Golden Icebergs',
        pigment: 1,
        material: 'card',
        rotation: 0,
        prims: [
          {
            t: 'poly',
            pts: [
              [0.14, 0.88],
              [0.24, 0.78],
              [0.78, 0.79],
              [0.86, 0.88],
            ],
          },
        ],
      },
    ],
  },
};

// Register every bespoke layer automatically into artGeometry O(1) lookup map!
const ALL_ARTWORKS: readonly IllustratedArtwork[] = [
  ...STUDIO_ARTWORKS,
  ...Object.values(DAILY_EXTRA_ARTWORKS),
];

const ALL_BESPOKE_DEFS: BespokeLayerDef[] = [];
for (const art of ALL_ARTWORKS) {
  for (const s of art.sheets) {
    ALL_BESPOKE_DEFS.push({ id: s.layerId, label: s.label, prims: s.prims });
  }
}
registerBespokeLayers(ALL_BESPOKE_DEFS);
