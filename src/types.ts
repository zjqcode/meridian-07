export interface SpatialBeacon {
  id: string;
  label: string;
  value: string;
  worldPos: [number, number, number];
  visible: boolean;
}

export interface SpecimenSpec {
  id: number;
  name: string;
  idx: string;
  temp: string;
  mass: string;
}

export const SPECIMENS: SpecimenSpec[] = [
  { id: 0, name: '01 ARK-09 LEVIATHAN', idx: '18.6 KM', temp: '4.20 K', mass: '6.4×10⁹ T' },
  { id: 1, name: '02 HELIOS DYSON', idx: '1.4×10⁶ KM', temp: '5,778 K', mass: '1.9×10²⁶ T' },
  { id: 2, name: '03 SOLARIS RINGWORLD', idx: 'Ø 320 KM', temp: '288 K', mass: '8.2×10¹³ T' },
  { id: 3, name: '04 QUANTUM STARGATE', idx: 'Ø 48.0 KM', temp: '2.71 K', mass: '9.6×10¹⁰ T' },
];

export interface ArtifactSpec {
  id: number;
  code: string;
  name: string;
  cnName: string;
  mass: string;
  temp: string;
  cls: string;
}

export const ARTIFACTS: ArtifactSpec[] = [
  { id: 0, code: '01 / 04', name: 'GARGANTUA BLACK HOLE', cnName: '卡冈图雅实时光线步进黑洞 · 真实引力透镜', mass: '4.2×10⁶ M☉', temp: '0.00 K', cls: 'RAYMARCHED' },
  { id: 1, code: '02 / 04', name: 'ARK-09 LEVIATHAN', cnName: '利维坦号 · 分体悬浮反重力曲率方舟', mass: '6.4×10⁹ T', temp: '4.20 K', cls: 'WARP ARK' },
  { id: 2, code: '03 / 04', name: 'HELIOS DYSON ARRAY', cnName: '赫利俄斯日冕弧光戴森恒星穹顶', mass: '1.9×10²⁶ T', temp: '5,778 K', cls: 'SOLAR SHELL' },
  { id: 3, code: '04 / 04', name: 'EINSTEIN-ROSEN GATE', cnName: '爱因斯坦-罗森十二爪高维星门引擎', mass: '9.6×10¹⁰ T', temp: '2.71 K', cls: 'WORMHOLE' },
];

export interface WorkCase {
  id: number;
  code: string;
  title: string;
  tags: string;
  desc: string;
  labTab: number;
  specs: { label: string; value: string }[];
}

export const WORKS_DATA: WorkCase[] = [
  {
    id: 0,
    code: 'ARCHIVE // 01',
    title: 'DYSON REACTOR CORE',
    tags: 'WEBGL2 / 24 FINS + HDR BLOOM / 2026',
    desc: '三轴钛金属万向环外加装 24 片可张合装甲散热鳍片，包裹双折射低温石英奇点核心，长按蓄能发射 3D 谐波冲击波。',
    labTab: 0,
    specs: [
      { label: 'RENDERER', value: 'WebGL2 + HDR' },
      { label: 'FINS', value: '24 ACTUATED' },
      { label: 'SHADER', value: 'GYROID FBM' },
      { label: 'AUDIO', value: 'FM SYNTHESIS' },
    ],
  },
  {
    id: 1,
    code: 'ARCHIVE // 02',
    title: 'GRAVITY WAVE BASIN',
    tags: 'HEXAGONAL ARRAY / FWIDTH / 2026',
    desc: '160×160 细分干涉液面环绕六座轨道遥测扫描塔与悬空扫描环，指针滑过与点击投放探针即时生成多波源叠加场。',
    labTab: 1,
    specs: [
      { label: 'MESH GRID', value: '160×160 SUBDIV' },
      { label: 'PERIMETER', value: '6 ORBITAL PYLONS' },
      { label: 'CONTOURS', value: 'FWIDTH DERIVATIVE' },
      { label: 'PROBES', value: '8 RING BUFFERS' },
    ],
  },
  {
    id: 2,
    code: 'ARCHIVE // 03',
    title: 'LEVIATHAN & DYSON VAULT',
    tags: 'EXTRUDE HULL + MACH PLUMES / 2026',
    desc: '分体式反重力曲率方舟、日冕弧光戴森球、索拉里斯环状世界与十二爪高维星门，支持 360° 拖拽与矢量拆解。',
    labTab: 2,
    specs: [
      { label: 'SHIP', value: 'ARK-09 LEVIATHAN' },
      { label: 'DISASSEMBLY', value: 'VECTOR EXPLODE' },
      { label: 'EXHAUST', value: 'MACH DIAMONDS' },
      { label: 'SHIELD', value: 'HEX FRESNEL' },
    ],
  },
  {
    id: 3,
    code: 'ARCHIVE // 04',
    title: 'PHOTON 28K COLLIDER',
    tags: 'GPU VERTEX MORPH / MAGNETIC CORE / 2025',
    desc: '28,000 枚光子环绕中心磁约束对撞塔尖在四种几何拓扑间形变，实时响应光标磁斥与引力漩涡。',
    labTab: 3,
    specs: [
      { label: 'PARTICLES', value: '28,000 GPU NODES' },
      { label: 'CORE', value: 'MAGNETIC SPIRE' },
      { label: 'BLENDING', value: 'ADAPTIVE DARK/LIGHT' },
      { label: 'FIELD', value: 'REPEL / ATTRACT' },
    ],
  },
  {
    id: 4,
    code: 'ARCHIVE // 05',
    title: 'HORIZON CANNON 12',
    tags: '12-BLADE IRIS / 3 FOCUS RINGS / 2025',
    desc: '二十四块装甲炮座外环与十二片倾斜机械光圈叶片，配合三道同轴磁聚焦环向前方射出体积菲涅尔光柱。',
    labTab: 4,
    specs: [
      { label: 'BLADES', value: '12 + 24 TURRET' },
      { label: 'FOCUS', value: '3 COAXIAL RINGS' },
      { label: 'BEAM', value: 'FRESNEL VOLUMETRIC' },
      { label: 'UPLINK', value: 'SIGNAL SYNC' },
    ],
  },
];
