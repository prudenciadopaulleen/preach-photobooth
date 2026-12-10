// Visual Identity & Raspberry Red Color Palette
export const PALETTE = {
  offWhite: '#F4F3F1',
  oxblood: '#7A0A16',
  crimson: '#9A292F',
  scarlet: '#DF322E',
  blushRose: '#E96867'
};

export const TIMERS = [3, 5, 10];
export const DEFAULT_TIMER = 5;
export const DEFAULT_LAYOUT_ID = 'layout-b';
export const DEFAULT_FRAME_ID = 'frame-1';

// 6 real-time HTML5 Canvas ctx.filter presets
export const FILTERS = [
  {
    id: 'original',
    name: 'Original',
    cssFilter: 'none',
    swatchBg: 'linear-gradient(135deg, #f7d9d8 0%, #9a292f 100%)'
  },
  {
    id: 'bw-editorial',
    name: 'B&W Editorial',
    cssFilter: 'grayscale(100%) contrast(120%)',
    swatchBg: 'linear-gradient(135deg, #ededed 0%, #1d1d1d 100%)'
  },
  {
    id: 'bright-clean',
    name: 'Bright & Clean',
    cssFilter: 'brightness(115%) saturate(110%)',
    swatchBg: 'linear-gradient(135deg, #ffffff 0%, #e96867 100%)'
  },
  {
    id: 'warm-film',
    name: 'Warm Film',
    cssFilter: 'sepia(22%) brightness(105%) saturate(125%)',
    swatchBg: 'linear-gradient(135deg, #f6e1c4 0%, #b44b3c 100%)'
  },
  {
    id: 'moody-contrast',
    name: 'Moody Contrast',
    cssFilter: 'contrast(122%) brightness(90%) saturate(85%)',
    swatchBg: 'linear-gradient(135deg, #875055 0%, #2a070c 100%)'
  },
  {
    id: 'soft-glow',
    name: 'Soft Glow',
    cssFilter: 'brightness(108%) contrast(92%)',
    swatchBg: 'linear-gradient(135deg, #fff6f5 0%, #ed908f 100%)'
  }
];

// 5 Pure Photo Geometry Layouts (decoupled from Frame styles)
// 2x6 Strips = 600x1800 px (300 DPI); 4x6 Prints = 1200x1800 px (300 DPI)
export const LAYOUTS = [
  {
    id: 'layout-a',
    code: 'Layout A',
    title: 'Layout A',
    sizeLabel: '2x6 Strip',
    posesLabel: '3 Poses',
    width: 600,
    height: 1800,
    poseCount: 3,
    fileTag: 'LayoutA3Poses',
    slots: [
      { photoIndex: 0, x: 74, y: 132, w: 452, h: 430 },
      { photoIndex: 1, x: 74, y: 606, w: 452, h: 430 },
      { photoIndex: 2, x: 74, y: 1080, w: 452, h: 430 }
    ]
  },
  {
    id: 'layout-b',
    code: 'Layout B',
    title: 'Layout B',
    sizeLabel: '2x6 Strip',
    posesLabel: '4 Poses',
    isDefault: true,
    width: 600,
    height: 1800,
    poseCount: 4,
    fileTag: 'LayoutB4Poses',
    slots: [
      { photoIndex: 0, x: 74, y: 118, w: 452, h: 326, label: 'Lights' },
      { photoIndex: 1, x: 74, y: 492, w: 452, h: 326, label: 'Camera' },
      { photoIndex: 2, x: 74, y: 866, w: 452, h: 326, label: 'Action!' },
      { photoIndex: 3, x: 74, y: 1240, w: 452, h: 326, label: 'TAG' }
    ]
  },
  {
    id: 'layout-c',
    code: 'Layout C',
    title: 'Layout C',
    sizeLabel: '4x6 Grid',
    posesLabel: '4 Poses (2x2)',
    width: 1200,
    height: 1800,
    poseCount: 4,
    fileTag: 'LayoutC4x6Grid',
    slots: [
      { photoIndex: 0, x: 92, y: 162, w: 492, h: 660, label: 'Lights' },
      { photoIndex: 1, x: 616, y: 162, w: 492, h: 660, label: 'Camera' },
      { photoIndex: 2, x: 92, y: 866, w: 492, h: 660, label: 'Action!' },
      { photoIndex: 3, x: 616, y: 866, w: 492, h: 660, label: 'TAG' }
    ]
  },
  {
    id: 'layout-d',
    code: 'Layout D',
    title: 'Layout D',
    sizeLabel: '4x6 Single',
    posesLabel: '1 Large Pose',
    width: 1200,
    height: 1800,
    poseCount: 1,
    fileTag: 'LayoutD4x6Single',
    slots: [
      { photoIndex: 0, x: 92, y: 170, w: 1016, h: 1360 }
    ]
  },
  {
    id: 'layout-e',
    code: 'Layout E',
    title: 'Layout E',
    sizeLabel: '4x6 Split',
    posesLabel: '2 Poses (Stacked)',
    width: 1200,
    height: 1800,
    poseCount: 2,
    fileTag: 'LayoutE4x6Split',
    slots: [
      { photoIndex: 0, x: 92, y: 162, w: 1016, h: 660 },
      { photoIndex: 1, x: 92, y: 866, w: 1016, h: 660 }
    ]
  }
];

// 3 Independent Youth-Oriented Frame Designs compatible with ALL 5 Layouts
export const FRAMES = [
  {
    id: 'frame-1',
    title: 'Frame 1 · Classic TAG Card',
    subtitle: '"The Anointed Generation" · Cut-Corner & Crimson Stars',
    isDefault: true,
    fileTag: 'ClassicCard'
  },
  {
    id: 'frame-2',
    title: 'Frame 2 · Scrapbook Gingham',
    subtitle: '"TAG Youth Night" · Red Gingham, Stitches & Hearts',
    fileTag: 'ScrapbookGingham'
  },
  {
    id: 'frame-3',
    title: 'Frame 3 · Vintage Cinema Film',
    subtitle: '"Dec 12, 2026" · Film Strip, Sprockets & Reels',
    fileTag: 'VintageFilm'
  },
  {
    id: 'frame-4',
    title: 'Frame 4 · Youth Night',
    subtitle: '"December 12, 2026" · Matte Black, Barcode & Editorial Serif',
    fileTag: 'YouthNight'
  },
  {
    id: 'frame-5',
    title: 'Frame 5 · EXALT Set List',
    subtitle: '"EXALT, Set List" · Iridescent Prism Glow & Tracklist',
    fileTag: 'ExaltSetList'
  }
];

export function getLayoutById(id) {
  return LAYOUTS.find((l) => l.id === id) || LAYOUTS[1];
}

export function getFrameById(id) {
  return FRAMES.find((f) => f.id === id) || FRAMES[0];
}

export function getFilterById(id) {
  return FILTERS.find((f) => f.id === id) || FILTERS[0];
}
