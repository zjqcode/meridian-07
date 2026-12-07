export type StyleId = 'cobalt' | 'eclipse' | 'acid' | 'nebula';

export interface ArtStyleConfig {
  id: StyleId;
  label: string;
  code: string;
  accentCss: string;
  secondaryCss: string;
  bgCss: string;
  flipBgCss: string;
  sceneBgHex: number;
  accentHex: number;
  secondaryHex: number;
  hotHex: number;
  inkHex: number;
  isLight: boolean;
}

export const ART_STYLES: Record<StyleId, ArtStyleConfig> = {
  cobalt: {
    id: 'cobalt',
    label: 'COBALT',
    code: '01 COBALT // AZURE',
    accentCss: '#2B8CFF',
    secondaryCss: '#5CF2FF',
    bgCss: '#040814',
    flipBgCss: '#1E70FF',
    sceneBgHex: 0x040814,
    accentHex: 0x2b8cff,
    secondaryHex: 0x5cf2ff,
    hotHex: 0xeaf8ff,
    inkHex: 0xeef5ff,
    isLight: false,
  },
  eclipse: {
    id: 'eclipse',
    label: 'ECLIPSE',
    code: '02 ECLIPSE // SOLAR',
    accentCss: '#FF5B2E',
    secondaryCss: '#38A4FF',
    bgCss: '#0C0605',
    flipBgCss: '#FF5B2E',
    sceneBgHex: 0x0b0504,
    accentHex: 0xff5b2e,
    secondaryHex: 0x38a4ff,
    hotHex: 0xffebd6,
    inkHex: 0xfff3eb,
    isLight: false,
  },
  acid: {
    id: 'acid',
    label: 'ACID',
    code: '03 ACID // CYBER',
    accentCss: '#1EFF36',
    secondaryCss: '#A855F7',
    bgCss: '#050907',
    flipBgCss: '#1EFF36',
    sceneBgHex: 0x050806,
    accentHex: 0x1eff36,
    secondaryHex: 0xa855f7,
    hotHex: 0xeaffef,
    inkHex: 0xf5f8f6,
    isLight: false,
  },
  nebula: {
    id: 'nebula',
    label: 'NEBULA',
    code: '04 NEBULA // QUANTUM',
    accentCss: '#C84BFF',
    secondaryCss: '#00F5FF',
    bgCss: '#070414',
    flipBgCss: '#B43CFF',
    sceneBgHex: 0x070414,
    accentHex: 0xc84bff,
    secondaryHex: 0x00f5ff,
    hotHex: 0xffeaff,
    inkHex: 0xf4ebff,
    isLight: false,
  },
};

export const STYLE_ORDER: StyleId[] = ['cobalt', 'eclipse', 'acid', 'nebula'];
