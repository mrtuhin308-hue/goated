import { PersistedPlanetRecord } from '../types/study';

/**
 * Exact, permanent, unlimited planet-generation rule:
 *   Every 3 hours (10,800 seconds) of valid cumulative lifetime Focus Study time
 *   generates exactly ONE new planet orbiting the central Sun.
 *   There is NO maximum planet count and NO final completion state.
 */
export const PLANET_UNLOCK_INTERVAL_SECONDS = 3 * 3600; // 10,800 seconds

export type PlanetCategory =
  | 'rocky'
  | 'ocean'
  | 'desert'
  | 'ice'
  | 'gas_giant'
  | 'ice_giant'
  | 'volcanic'
  | 'atmospheric'
  | 'ringed'
  | 'exotic';

export type CosmicStageId =
  | 'ignition'
  | 'inner_system'
  | 'exoplanet_belt'
  | 'outer_frontier'
  | 'deep_cosmos'
  | 'infinite_expanse';

export interface ProceduralPlanet {
  id: string;
  planetNumber: number;
  name: string;
  seed: number;
  category: PlanetCategory;
  categoryLabel: string;
  subtitle: string;
  description: string;
  unlockHours: number;
  unlockSeconds: number;
  isCoreSolarSystem: boolean;
  /** Visual 3D properties (deterministic from seed) */
  primaryColor: string;
  secondaryColor: string;
  accentColor: string;
  atmosphereColor: string;
  cloudColor: string;
  cloudOpacity: number;
  hasClouds: boolean;
  hasRings: boolean;
  ringColor: string;
  ringSecondaryColor: string;
  ringInnerScale: number;
  ringOuterScale: number;
  ringTilt: number;
  hasMoon: boolean;
  moonColor: string;
  glowIntensity: number;
  roughness: number;
  /** 3D orbital parameters around the single central Sun (0, 0, 0) */
  orbitZone: number;
  orbitZoneLabel: string;
  radius: number;
  orbitRadiusX: number;
  orbitRadiusZ: number;
  inclination: number;
  orbitSpeed: number;
  initialAngle: number;
  rotationSpeed: number;
  axialTilt: number;
}

export interface CosmicStageDefinition {
  stageNumber: number;
  id: CosmicStageId;
  name: string;
  subtitle: string;
  minPlanets: number;
  minHours: number;
  description: string;
}

/** Deterministic PRNG (mulberry32) so every planet keeps identical identity across refreshes */
export function createSeededRng(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function hashPlanetNumber(n: number): number {
  let x = (Math.imul(n, 0x9e3779b1) ^ 0x85ebca6b) >>> 0;
  x = Math.imul(x ^ (x >>> 16), 0x7feb352d) >>> 0;
  x = Math.imul(x ^ (x >>> 15), 0x846ca68b) >>> 0;
  return (x ^ (x >>> 16)) >>> 0;
}

const CORE_PLANET_SPECS: Array<{
  name: string;
  category: PlanetCategory;
  categoryLabel: string;
  subtitle: string;
  description: string;
  primaryColor: string;
  secondaryColor: string;
  accentColor: string;
  atmosphereColor: string;
  cloudColor: string;
  cloudOpacity: number;
  hasClouds: boolean;
  hasRings: boolean;
  ringColor: string;
  ringSecondaryColor: string;
  ringInnerScale: number;
  ringOuterScale: number;
  ringTilt: number;
  hasMoon: boolean;
  moonColor: string;
  glowIntensity: number;
  roughness: number;
  radius: number;
  orbitRadiusX: number;
  orbitRadiusZ: number;
  inclination: number;
  orbitSpeed: number;
  initialAngle: number;
  rotationSpeed: number;
  axialTilt: number;
}> = [
  {
    name: 'Mercury',
    category: 'rocky',
    categoryLabel: 'Rocky World',
    subtitle: 'Sun-Scorched Inner World',
    description: 'Fast, cratered metallic-slate world skimming closest to the central Sun.',
    primaryColor: '#9C9690',
    secondaryColor: '#5B5651',
    accentColor: '#C6BEB5',
    atmosphereColor: '#D6D3D1',
    cloudColor: '#FFFFFF',
    cloudOpacity: 0,
    hasClouds: false,
    hasRings: false,
    ringColor: '#C8B9A6',
    ringSecondaryColor: '#8A7B69',
    ringInnerScale: 1.4,
    ringOuterScale: 2.0,
    ringTilt: 0.1,
    hasMoon: false,
    moonColor: '#CBD5E1',
    glowIntensity: 0.14,
    roughness: 0.92,
    radius: 1.05,
    orbitRadiusX: 11.2,
    orbitRadiusZ: 10.6,
    inclination: 0.04,
    orbitSpeed: 0.56,
    initialAngle: 0.45,
    rotationSpeed: 0.22,
    axialTilt: 0.03,
  },
  {
    name: 'Venus',
    category: 'atmospheric',
    categoryLabel: 'Atmospheric World',
    subtitle: 'Golden Clouded World',
    description: 'Shrouded in thick swirling sulfuric clouds illuminated to warm amber gold.',
    primaryColor: '#DFB676',
    secondaryColor: '#9E6E38',
    accentColor: '#F6DEB2',
    atmosphereColor: '#FCD34D',
    cloudColor: '#FFF3D4',
    cloudOpacity: 0.52,
    hasClouds: true,
    hasRings: false,
    ringColor: '#E5CFA8',
    ringSecondaryColor: '#A88C5D',
    ringInnerScale: 1.4,
    ringOuterScale: 2.0,
    ringTilt: 0.12,
    hasMoon: false,
    moonColor: '#CBD5E1',
    glowIntensity: 0.42,
    roughness: 0.72,
    radius: 1.42,
    orbitRadiusX: 15.6,
    orbitRadiusZ: 15.0,
    inclination: -0.03,
    orbitSpeed: 0.42,
    initialAngle: 2.35,
    rotationSpeed: -0.14,
    axialTilt: 0.06,
  },
  {
    name: 'Earth',
    category: 'ocean',
    categoryLabel: 'Ocean World',
    subtitle: 'The Living Blue World',
    description: 'Sapphire oceans, emerald continents, swirling cloud cover, cyan limb halo, and a rocky moon.',
    primaryColor: '#1E5FA8',
    secondaryColor: '#2E7D4F',
    accentColor: '#BFA77A',
    atmosphereColor: '#60C5FF',
    cloudColor: '#F4F9FF',
    cloudOpacity: 0.58,
    hasClouds: true,
    hasRings: false,
    ringColor: '#A5F3FC',
    ringSecondaryColor: '#38BDF8',
    ringInnerScale: 1.4,
    ringOuterScale: 2.0,
    ringTilt: 0.2,
    hasMoon: true,
    moonColor: '#CBD5E1',
    glowIntensity: 0.58,
    roughness: 0.58,
    radius: 1.62,
    orbitRadiusX: 20.6,
    orbitRadiusZ: 19.8,
    inclination: 0.02,
    orbitSpeed: 0.31,
    initialAngle: -0.82,
    rotationSpeed: 0.54,
    axialTilt: 0.41,
  },
  {
    name: 'Mars',
    category: 'desert',
    categoryLabel: 'Desert World',
    subtitle: 'The Crimson Frontier',
    description: 'Iron-oxide plains, dark basalt canyons, bright polar ice caps, and rusty dust haze.',
    primaryColor: '#C45B38',
    secondaryColor: '#752D19',
    accentColor: '#E5946B',
    atmosphereColor: '#FB923C',
    cloudColor: '#FED7AA',
    cloudOpacity: 0.14,
    hasClouds: false,
    hasRings: false,
    ringColor: '#FDBA74',
    ringSecondaryColor: '#9A3412',
    ringInnerScale: 1.4,
    ringOuterScale: 2.0,
    ringTilt: 0.15,
    hasMoon: false,
    moonColor: '#CBD5E1',
    glowIntensity: 0.28,
    roughness: 0.88,
    radius: 1.28,
    orbitRadiusX: 25.4,
    orbitRadiusZ: 24.1,
    inclination: -0.05,
    orbitSpeed: 0.24,
    initialAngle: 3.72,
    rotationSpeed: 0.48,
    axialTilt: 0.44,
  },
  {
    name: 'Jupiter',
    category: 'gas_giant',
    categoryLabel: 'Gas Giant',
    subtitle: 'Colossal Banded Giant',
    description: 'Towering ammonia cloud belts, cream and rust jet streams, and an ancient crimson storm eye.',
    primaryColor: '#CFA377',
    secondaryColor: '#8B5030',
    accentColor: '#F0DEC5',
    atmosphereColor: '#FBBF24',
    cloudColor: '#FFF0D8',
    cloudOpacity: 0.28,
    hasClouds: false,
    hasRings: false,
    ringColor: '#D6B087',
    ringSecondaryColor: '#8C6239',
    ringInnerScale: 1.4,
    ringOuterScale: 1.85,
    ringTilt: 0.06,
    hasMoon: true,
    moonColor: '#EAB308',
    glowIntensity: 0.34,
    roughness: 0.68,
    radius: 3.15,
    orbitRadiusX: 33.4,
    orbitRadiusZ: 31.8,
    inclination: 0.03,
    orbitSpeed: 0.145,
    initialAngle: 1.15,
    rotationSpeed: 0.72,
    axialTilt: 0.05,
  },
  {
    name: 'Saturn',
    category: 'ringed',
    categoryLabel: 'Ringed Giant',
    subtitle: 'Jewel of the Solar System',
    description: 'Pale golden gas giant crowned by broad translucent ice-and-dust rings with a crisp Cassini division.',
    primaryColor: '#DEC08A',
    secondaryColor: '#9E7D4A',
    accentColor: '#F7E9C8',
    atmosphereColor: '#FDE68A',
    cloudColor: '#FEF9C3',
    cloudOpacity: 0.2,
    hasClouds: false,
    hasRings: true,
    ringColor: '#E6D2A8',
    ringSecondaryColor: '#9A835C',
    ringInnerScale: 1.38,
    ringOuterScale: 2.52,
    ringTilt: 0.46,
    hasMoon: true,
    moonColor: '#FDE68A',
    glowIntensity: 0.35,
    roughness: 0.66,
    radius: 2.55,
    orbitRadiusX: 43.2,
    orbitRadiusZ: 40.9,
    inclination: -0.04,
    orbitSpeed: 0.105,
    initialAngle: -2.05,
    rotationSpeed: 0.64,
    axialTilt: 0.47,
  },
  {
    name: 'Uranus',
    category: 'ice_giant',
    categoryLabel: 'Ice Giant',
    subtitle: 'Tilted Aquamarine World',
    description: 'Luminous pale cyan ice giant spinning dramatically on its side with a delicate ring.',
    primaryColor: '#7AD3DE',
    secondaryColor: '#3C889A',
    accentColor: '#CFFAFE',
    atmosphereColor: '#67E8F9',
    cloudColor: '#ECFEFF',
    cloudOpacity: 0.22,
    hasClouds: false,
    hasRings: true,
    ringColor: '#A5F3FC',
    ringSecondaryColor: '#22D3EE',
    ringInnerScale: 1.52,
    ringOuterScale: 1.92,
    ringTilt: 1.38,
    hasMoon: false,
    moonColor: '#BAE6FD',
    glowIntensity: 0.44,
    roughness: 0.52,
    radius: 1.95,
    orbitRadiusX: 50.8,
    orbitRadiusZ: 48.2,
    inclination: 0.05,
    orbitSpeed: 0.078,
    initialAngle: 2.95,
    rotationSpeed: -0.45,
    axialTilt: 1.38,
  },
  {
    name: 'Neptune',
    category: 'ice_giant',
    categoryLabel: 'Ice Giant',
    subtitle: 'Electric Sapphire Giant',
    description: 'Deep cobalt-blue world swept by supersonic high-altitude methane clouds and violet limb light.',
    primaryColor: '#2B5AD4',
    secondaryColor: '#132B78',
    accentColor: '#7AB6FF',
    atmosphereColor: '#60A5FA',
    cloudColor: '#DBEAFE',
    cloudOpacity: 0.3,
    hasClouds: true,
    hasRings: false,
    ringColor: '#93C5FD',
    ringSecondaryColor: '#1D4ED8',
    ringInnerScale: 1.4,
    ringOuterScale: 1.8,
    ringTilt: 0.32,
    hasMoon: false,
    moonColor: '#CBD5E1',
    glowIntensity: 0.52,
    roughness: 0.48,
    radius: 1.88,
    orbitRadiusX: 57.6,
    orbitRadiusZ: 54.4,
    inclination: -0.06,
    orbitSpeed: 0.062,
    initialAngle: -0.25,
    rotationSpeed: 0.5,
    axialTilt: 0.49,
  },
];

const CURATED_EXOPLANET_NAMES = [
  'Aether',
  'Lyra',
  'Novaris',
  'Velora',
  'Astraea',
  'Zephyria',
  'Elarion',
  'Caelora',
  'Solara',
  'Thalassa',
  'Nymeria',
  'Hyperia',
  'Vespera',
  'Orphion',
  'Kalypsa',
  'Aurelia',
  'Seraphis',
  'Elysia',
  'Calista',
  'Saffira',
  'Miravel',
  'Valkyra',
  'Altaira',
  'Borealis',
  'Orca',
  'Veridia',
  'Cygnara',
  'Dracona',
  'Arctura',
  'Zorya',
  'Astriel',
  'Celestia',
  'Thalorin',
  'Sylphra',
  'Ophira',
  'Veylan',
  'Kaelora',
  'Nyxora',
  'Solstice',
  'Quellion',
];

const PREFIXES = [
  'Aer', 'Ast', 'Aur', 'Bor', 'Cae', 'Cal', 'Cel', 'Cor', 'Cyg', 'Del',
  'Dra', 'Elar', 'Ely', 'Eon', 'Fae', 'Gal', 'Hel', 'Hyp', 'Ion', 'Kae',
  'Kal', 'Kry', 'Lum', 'Lyr', 'Mir', 'Myr', 'Neb', 'Nov', 'Nyx', 'Oph',
  'Ori', 'Pha', 'Pol', 'Pyr', 'Qua', 'Rho', 'Saf', 'Sel', 'Ser', 'Sol',
  'Syl', 'Tha', 'Val', 'Vel', 'Ver', 'Ves', 'Xan', 'Zep', 'Zor', 'Zy',
];

const MIDDLES = [
  'v', 'n', 'l', 'r', 's', 't', 'z', 'k', 'm', 'd', 'th', 'ph', 'dr', 'kr', 'vr', 'zl',
];

const SUFFIXES = [
  'ara', 'oria', 'ion', 'elis', 'yra', 'os', 'ea', 'una', 'axis', 'eth', 'ova', 'is', 'ura', 'yx', 'en', 'or', 'ia', 'al',
];

const DESIGNATIONS = ['Prime', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'IX', 'Alpha', 'Beta', 'Nova', 'Major'];
const RESERVED_NAMES = new Set<string>([
  ...CORE_PLANET_SPECS.map((s) => s.name),
  ...CURATED_EXOPLANET_NAMES,
]);

export function generatePlanetName(planetNumber: number): string {
  if (planetNumber >= 1 && planetNumber <= 8) {
    return CORE_PLANET_SPECS[planetNumber - 1].name;
  }
  const exoIdx = planetNumber - 9;
  if (exoIdx < CURATED_EXOPLANET_NAMES.length) {
    return CURATED_EXOPLANET_NAMES[exoIdx];
  }
  const genIdx = exoIdx - CURATED_EXOPLANET_NAMES.length;
  const pLen = PREFIXES.length;
  const mLen = MIDDLES.length;
  const sLen = SUFFIXES.length;
  const comboCount = pLen * mLen * sLen; // 50 * 16 * 18 = 14,400 unique combinations

  const localIdx = genIdx % comboCount;
  const cycle = Math.floor(genIdx / comboCount);

  const pIdx = localIdx % pLen;
  const sIdx = Math.floor(localIdx / pLen) % sLen;
  const mIdx = Math.floor(localIdx / (pLen * sLen)) % mLen;

  const p = PREFIXES[pIdx];
  const m = MIDDLES[mIdx];
  const s = SUFFIXES[sIdx];
  const base = `${p}${/[aeiou]$/i.test(p) ? '' : 'a'}${m}${s}`;
  const candidate = cycle === 0 ? base : `${base} ${cycle <= DESIGNATIONS.length ? DESIGNATIONS[cycle - 1] : `X-${cycle}`}`;
  if (RESERVED_NAMES.has(candidate)) {
    return `${candidate} II`;
  }
  return candidate;
}

interface CategoryPalettePreset {
  category: PlanetCategory;
  categoryLabel: string;
  subtitle: string;
  description: string;
  palettes: Array<{
    primary: string;
    secondary: string;
    accent: string;
    atmosphere: string;
    cloud: string;
  }>;
  roughness: number;
  cloudChance: number;
  ringChance: number;
  sizeRange: [number, number];
  glowRange: [number, number];
}

const CATEGORY_PRESETS: CategoryPalettePreset[] = [
  {
    category: 'ocean',
    categoryLabel: 'Ocean World',
    subtitle: 'Deep Pelagic Exoplanet',
    description: 'Vast turquoise and sapphire oceans crowned by luminous white storm spirals.',
    palettes: [
      { primary: '#0D4F8B', secondary: '#062B54', accent: '#38BDF8', atmosphere: '#60D5FF', cloud: '#ECFEFF' },
      { primary: '#0E7490', secondary: '#134E4A', accent: '#2DD4BF', atmosphere: '#5EEAD4', cloud: '#F0FDFA' },
      { primary: '#1D4ED8', secondary: '#1E3A8A', accent: '#818CF8', atmosphere: '#93C5FD', cloud: '#EFF6FF' },
    ],
    roughness: 0.45,
    cloudChance: 0.85,
    ringChance: 0.16,
    sizeRange: [1.3, 2.05],
    glowRange: [0.48, 0.72],
  },
  {
    category: 'gas_giant',
    categoryLabel: 'Gas Giant',
    subtitle: 'Turbulent Cloud Giant',
    description: 'Massive multi-band gas giant swept by supersonic chromatic cloud belts.',
    palettes: [
      { primary: '#D97742', secondary: '#7C2D12', accent: '#FED7AA', atmosphere: '#FB923C', cloud: '#FFEDD5' },
      { primary: '#8B5CF6', secondary: '#4C1D95', accent: '#DDD6FE', atmosphere: '#C084FC', cloud: '#F5F3FF' },
      { primary: '#C8A97E', secondary: '#6D4C2F', accent: '#F5E6CA', atmosphere: '#FBBF24', cloud: '#FFFBEB' },
    ],
    roughness: 0.62,
    cloudChance: 0.25,
    ringChance: 0.45,
    sizeRange: [2.25, 3.15],
    glowRange: [0.35, 0.56],
  },
  {
    category: 'ringed',
    categoryLabel: 'Ringed World',
    subtitle: 'Crowned Planetary Jewel',
    description: 'Graceful world encircled by sweeping crystalline dust and ice rings.',
    palettes: [
      { primary: '#DB9A6A', secondary: '#7E452A', accent: '#FCE7C8', atmosphere: '#FDBA74', cloud: '#FFF7ED' },
      { primary: '#A78BFA', secondary: '#4338CA', accent: '#E0E7FF', atmosphere: '#A5B4FC', cloud: '#EEF2FF' },
      { primary: '#38BDF8', secondary: '#0F4C81', accent: '#BAE6FD', atmosphere: '#7DD3FC', cloud: '#F0F9FF' },
    ],
    roughness: 0.54,
    cloudChance: 0.35,
    ringChance: 1.0,
    sizeRange: [1.8, 2.65],
    glowRange: [0.42, 0.66],
  },
  {
    category: 'ice',
    categoryLabel: 'Ice World',
    subtitle: 'Crystalline Glacial Sphere',
    description: 'Frozen crust veined with sapphire glaciers and sparkling frost atmosphere.',
    palettes: [
      { primary: '#BAE6FD', secondary: '#3B82A6', accent: '#FFFFFF', atmosphere: '#7DD3FC', cloud: '#F0F9FF' },
      { primary: '#C4B5FD', secondary: '#5B649E', accent: '#F5F3FF', atmosphere: '#A5F3FC', cloud: '#ECFEFF' },
    ],
    roughness: 0.36,
    cloudChance: 0.4,
    ringChance: 0.24,
    sizeRange: [1.15, 1.85],
    glowRange: [0.45, 0.68],
  },
  {
    category: 'volcanic',
    categoryLabel: 'Volcanic World',
    subtitle: 'Molten Magma Frontier',
    description: 'Dark obsidian plates laced with glowing amber-crimson tectonic lava rivers.',
    palettes: [
      { primary: '#451A13', secondary: '#1C1414', accent: '#F97316', atmosphere: '#EA580C', cloud: '#FED7AA' },
      { primary: '#581C24', secondary: '#221016', accent: '#FB7185', atmosphere: '#F43F5E', cloud: '#FECDD3' },
    ],
    roughness: 0.82,
    cloudChance: 0.2,
    ringChance: 0.1,
    sizeRange: [1.1, 1.75],
    glowRange: [0.55, 0.78],
  },
  {
    category: 'desert',
    categoryLabel: 'Desert World',
    subtitle: 'Golden Dune Exoplanet',
    description: 'Arid ochre canyons, sunlit sand seas, and warm copper dust horizons.',
    palettes: [
      { primary: '#D99B52', secondary: '#854D0E', accent: '#FDE68A', atmosphere: '#F59E0B', cloud: '#FEF3C7' },
      { primary: '#C2745A', secondary: '#6E3224', accent: '#FECACA', atmosphere: '#FB923C', cloud: '#FFEDD5' },
    ],
    roughness: 0.86,
    cloudChance: 0.22,
    ringChance: 0.15,
    sizeRange: [1.15, 1.8],
    glowRange: [0.28, 0.48],
  },
  {
    category: 'rocky',
    categoryLabel: 'Rocky World',
    subtitle: 'Ancient Mineral Core',
    description: 'Scarred silicate world bearing craters, highlands, and iron-rich basins.',
    palettes: [
      { primary: '#788496', secondary: '#334155', accent: '#CBD5E1', atmosphere: '#94A3B8', cloud: '#E2E8F0' },
      { primary: '#8F7A68', secondary: '#44362C', accent: '#D6C7BA', atmosphere: '#B8A89A', cloud: '#F5F0EB' },
    ],
    roughness: 0.92,
    cloudChance: 0.08,
    ringChance: 0.12,
    sizeRange: [0.95, 1.55],
    glowRange: [0.16, 0.3],
  },
  {
    category: 'ice_giant',
    categoryLabel: 'Ice Giant',
    subtitle: 'Deep Cryogenic Giant',
    description: 'High-pressure methane world radiating electric cyan and indigo tones.',
    palettes: [
      { primary: '#0EA5E9', secondary: '#1E3A8A', accent: '#7DD3FC', atmosphere: '#38BDF8', cloud: '#E0F2FE' },
      { primary: '#22D3EE', secondary: '#164E63', accent: '#CFFAFE', atmosphere: '#67E8F9', cloud: '#ECFEFF' },
    ],
    roughness: 0.48,
    cloudChance: 0.55,
    ringChance: 0.38,
    sizeRange: [1.85, 2.5],
    glowRange: [0.46, 0.68],
  },
  {
    category: 'atmospheric',
    categoryLabel: 'Atmospheric World',
    subtitle: 'Luminous Cloud Sphere',
    description: 'Dense stratified atmosphere catching vivid twilight scatter around its limb.',
    palettes: [
      { primary: '#8B5CF6', secondary: '#3B0764', accent: '#F0ABFC', atmosphere: '#C084FC', cloud: '#FAE8FF' },
      { primary: '#EC4899', secondary: '#701A75', accent: '#FBCFE8', atmosphere: '#F472B6', cloud: '#FDF2F8' },
      { primary: '#10B981', secondary: '#064E3B', accent: '#A7F3D0', atmosphere: '#34D399', cloud: '#ECFDF5' },
    ],
    roughness: 0.56,
    cloudChance: 0.9,
    ringChance: 0.25,
    sizeRange: [1.35, 2.1],
    glowRange: [0.56, 0.8],
  },
  {
    category: 'exotic',
    categoryLabel: 'Exotic World',
    subtitle: 'Rare Cosmic Anomaly',
    description: 'Extraordinary prism-tinted world glowing with auroral magenta, teal, and gold.',
    palettes: [
      { primary: '#6366F1', secondary: '#0F172A', accent: '#F472B6', atmosphere: '#38BDF8', cloud: '#FDE68A' },
      { primary: '#A855F7', secondary: '#1E1B4B', accent: '#2DD4BF', atmosphere: '#E879F9', cloud: '#CCFBF1' },
      { primary: '#06B6D4', secondary: '#3B0764', accent: '#FBBF24', atmosphere: '#C084FC', cloud: '#FEF9C3' },
    ],
    roughness: 0.38,
    cloudChance: 0.72,
    ringChance: 0.52,
    sizeRange: [1.45, 2.3],
    glowRange: [0.64, 0.88],
  },
];

function getOrbitZoneForPlanet(planetNumber: number): {
  zone: number;
  label: string;
} {
  if (planetNumber <= 8) return { zone: 0, label: 'Inner Solar System' };
  if (planetNumber <= 28) return { zone: 1, label: 'Near Exoplanet Belt' };
  if (planetNumber <= 80) return { zone: 2, label: 'Outer Planetary Ring' };
  if (planetNumber <= 250) return { zone: 3, label: 'Deep Orbital Shell' };
  const tier = Math.floor((planetNumber - 251) / 250) + 1;
  return { zone: 3 + tier, label: `Frontier Sector ${tier}` };
}

/**
 * Generates a fully deterministic planet object for ANY positive integer planetNumber
 * (1, 8, 9, 100, 1000, 5000, ...). Identical seed = identical appearance after refresh.
 */
export function generatePlanet(planetNumber: number): ProceduralPlanet {
  const num = Math.max(1, Math.floor(planetNumber));
  const seed = hashPlanetNumber(num);
  const { zone, label: orbitZoneLabel } = getOrbitZoneForPlanet(num);

  if (num <= 8) {
    const spec = CORE_PLANET_SPECS[num - 1];
    return {
      id: `planet_${num}`,
      planetNumber: num,
      name: spec.name,
      seed,
      category: spec.category,
      categoryLabel: spec.categoryLabel,
      subtitle: spec.subtitle,
      description: spec.description,
      unlockHours: num * 3,
      unlockSeconds: num * PLANET_UNLOCK_INTERVAL_SECONDS,
      isCoreSolarSystem: true,
      primaryColor: spec.primaryColor,
      secondaryColor: spec.secondaryColor,
      accentColor: spec.accentColor,
      atmosphereColor: spec.atmosphereColor,
      cloudColor: spec.cloudColor,
      cloudOpacity: spec.cloudOpacity,
      hasClouds: spec.hasClouds,
      hasRings: spec.hasRings,
      ringColor: spec.ringColor,
      ringSecondaryColor: spec.ringSecondaryColor,
      ringInnerScale: spec.ringInnerScale,
      ringOuterScale: spec.ringOuterScale,
      ringTilt: spec.ringTilt,
      hasMoon: spec.hasMoon,
      moonColor: spec.moonColor,
      glowIntensity: spec.glowIntensity,
      roughness: spec.roughness,
      orbitZone: zone,
      orbitZoneLabel,
      radius: spec.radius,
      orbitRadiusX: spec.orbitRadiusX,
      orbitRadiusZ: spec.orbitRadiusZ,
      inclination: spec.inclination,
      orbitSpeed: spec.orbitSpeed,
      initialAngle: spec.initialAngle,
      rotationSpeed: spec.rotationSpeed,
      axialTilt: spec.axialTilt,
    };
  }

  const rng = createSeededRng(seed);
  const preset = CATEGORY_PRESETS[Math.floor(rng() * CATEGORY_PRESETS.length)];
  const pal = preset.palettes[Math.floor(rng() * preset.palettes.length)];
  const idx = num - 9; // 0-based exoplanet index

  // Scalable multi-band radial orbital system around the SAME central Sun (0, 0, 0)
  // Golden-angle distribution prevents clumping or straight-line alignment at ANY count
  const goldenAngle = 2.399963229728653;
  let baseRadius: number;
  let inclination: number;
  let sizeScale = 1;

  if (num <= 28) {
    // Zone 1: Spacious hero exoplanet belt (r = 66 .. 122)
    baseRadius = 66 + idx * 2.95 + (rng() - 0.5) * 0.9;
    inclination = (rng() - 0.5) * 0.14;
  } else if (num <= 80) {
    // Zone 2: Expanding outer planetary rings (r = 128 .. 205)
    const t = idx - 20;
    baseRadius = 128 + t * 1.48 + (rng() - 0.5) * 1.4;
    inclination = (rng() - 0.5) * 0.22;
    sizeScale = 0.95;
  } else if (num <= 250) {
    // Zone 3: Deep orbital shell (r = 212 .. 320)
    const t = idx - 72;
    baseRadius = 212 + Math.sqrt(t) * 8.1 + (rng() - 0.5) * 2.4;
    inclination = (rng() - 0.5) * 0.3;
    sizeScale = 0.9;
  } else {
    // Zone 4+: Infinite scalable frontier shells (1,000+, 2,000+, 5,000+ planets!)
    const t = idx - 242;
    baseRadius = 326 + Math.sqrt(t) * 9.8 + (rng() - 0.5) * 3.5;
    inclination = (rng() - 0.5) * 0.36;
    sizeScale = 0.86;
  }

  const ecc = 0.91 + rng() * 0.12;
  const radius =
    (preset.sizeRange[0] + rng() * (preset.sizeRange[1] - preset.sizeRange[0])) * sizeScale;
  // Kepler-inspired independent orbital angular velocity (always clearly moving, inner faster than outer)
  const orbitSpeed = Math.max(0.016, 0.36 / Math.pow(baseRadius / 18, 0.62)) * (0.85 + rng() * 0.3);
  const initialAngle = (idx * goldenAngle + rng() * 0.35) % (Math.PI * 2);

  const hasRings = rng() < preset.ringChance;
  const hasClouds = rng() < preset.cloudChance;
  const hasMoon = !hasRings && num <= 48 && rng() < 0.28;

  return {
    id: `planet_${num}`,
    planetNumber: num,
    name: generatePlanetName(num),
    seed,
    category: preset.category,
    categoryLabel: preset.categoryLabel,
    subtitle: preset.subtitle,
    description: preset.description,
    unlockHours: num * 3,
    unlockSeconds: num * PLANET_UNLOCK_INTERVAL_SECONDS,
    isCoreSolarSystem: false,
    primaryColor: pal.primary,
    secondaryColor: pal.secondary,
    accentColor: pal.accent,
    atmosphereColor: pal.atmosphere,
    cloudColor: pal.cloud,
    cloudOpacity: hasClouds ? 0.28 + rng() * 0.3 : 0,
    hasClouds,
    hasRings,
    ringColor: pal.accent,
    ringSecondaryColor: pal.secondary,
    ringInnerScale: 1.38 + rng() * 0.16,
    ringOuterScale: 2.05 + rng() * 0.45,
    ringTilt: (rng() - 0.5) * 0.95,
    hasMoon,
    moonColor: '#D6D3D1',
    glowIntensity: preset.glowRange[0] + rng() * (preset.glowRange[1] - preset.glowRange[0]),
    roughness: preset.roughness,
    orbitZone: zone,
    orbitZoneLabel,
    radius,
    orbitRadiusX: baseRadius,
    orbitRadiusZ: baseRadius * ecc,
    inclination,
    orbitSpeed,
    initialAngle,
    rotationSpeed: (rng() < 0.15 ? -1 : 1) * (0.24 + rng() * 0.55),
    axialTilt: (rng() - 0.5) * 0.85,
  };
}

export function toPersistedPlanetRecord(
  planet: ProceduralPlanet,
  discoveredAt: string = new Date().toISOString()
): PersistedPlanetRecord {
  return {
    id: planet.id,
    planetNumber: planet.planetNumber,
    name: planet.name,
    category: planet.category,
    seed: planet.seed,
    discoveredAt,
  };
}

export const COSMIC_STAGES: CosmicStageDefinition[] = [
  {
    stageNumber: 1,
    id: 'ignition',
    name: 'Solar Ignition',
    subtitle: 'Central Star Burning Bright',
    minPlanets: 0,
    minHours: 0,
    description: 'Your living central Sun shines continuously. Every 3 hours of valid focus birth a brand-new orbiting world.',
  },
  {
    stageNumber: 2,
    id: 'inner_system',
    name: 'Expanding Solar System',
    subtitle: 'First Worlds in Orbit',
    minPlanets: 1,
    minHours: 3,
    description: 'New planets continuously join orbital paths around your central Sun — with no maximum limit.',
  },
  {
    stageNumber: 3,
    id: 'exoplanet_belt',
    name: 'Exoplanet Frontier',
    subtitle: 'Beyond the First Eight Worlds',
    minPlanets: 9,
    minHours: 27,
    description: 'Planetary discovery expands beyond Neptune into vast procedurally generated worlds.',
  },
  {
    stageNumber: 4,
    id: 'outer_frontier',
    name: 'Outer Planetary Rings',
    subtitle: 'Multi-Zone Living System',
    minPlanets: 29,
    minHours: 87,
    description: 'Dozens of diverse worlds sweep across concentric orbital zones around your Sun.',
  },
  {
    stageNumber: 5,
    id: 'deep_cosmos',
    name: 'Deep Orbital Cosmos',
    subtitle: 'Hundreds of Living Worlds',
    minPlanets: 81,
    minHours: 243,
    description: 'Your solar universe radiates outward with instanced outer orbital bands and rich nebulae.',
  },
  {
    stageNumber: 6,
    id: 'infinite_expanse',
    name: 'Infinite Living Universe',
    subtitle: 'Unbounded Cosmic Expansion',
    minPlanets: 251,
    minHours: 753,
    description: 'A vast, endlessly expanding planetary empire still orbiting one luminous central Sun.',
  },
];

export interface UniverseProgressSummary {
  totalValidSeconds: number;
  totalHours: number;
  /** Exact unlimited count: FLOOR(totalValidSeconds / 10,800) */
  totalPlanetsUnlocked: number;
  /** Next planet index (always totalPlanetsUnlocked + 1 — NEVER capped!) */
  nextPlanetNumber: number;
  /** Deterministic preview of the upcoming planet */
  nextPlanet: ProceduralPlanet;
  /** Remainder valid seconds carried forward toward the next planet (0..10799) */
  remainderSeconds: number;
  /** Valid seconds remaining until the next planet unlocks (1..10800) */
  remainingSecondsToNext: number;
  /** Continuous progress percentage (0..100) toward the NEXT planet only */
  nextPlanetProgressPct: number;
  /** Current cosmic expansion era (informational, never stops planet generation) */
  currentStage: CosmicStageDefinition;
  /** Unlocked planet IDs count matches totalPlanetsUnlocked exactly */
  unlockedPlanets: ProceduralPlanet[];
  /** Highest outer radius spanned by the system (used for smooth camera framing) */
  maxOrbitRadius: number;
  /** Visual extra universe richness (never replaces planet generation) */
  nebulaIntensity: number;
  starClusterCount: number;
  spiralGalaxyVisible: boolean;
  blackHoleVisible: boolean;
}

/**
 * Computes live, strictly unlimited universe progress from cumulative valid Focus Study seconds.
 * Note: To remain super fast even at 100,000+ hours, `generatePlanet` is pure & lightweight
 * and we generate up to `RENDER_CAP = 3000` full planet records in-memory for rendering
 * while `totalPlanetsUnlocked` ALWAYS stays 100% exact and uncapped!
 */
export const MAX_RENDERED_PLANETS = 3000;

export function computeUniverseProgress(totalValidSeconds: number): UniverseProgressSummary {
  const safeSeconds = Math.max(0, Math.floor(totalValidSeconds || 0));
  const totalHours = safeSeconds / 3600;
  const totalPlanetsUnlocked = Math.floor(safeSeconds / PLANET_UNLOCK_INTERVAL_SECONDS);
  const remainderSeconds = safeSeconds % PLANET_UNLOCK_INTERVAL_SECONDS;
  const remainingSecondsToNext = PLANET_UNLOCK_INTERVAL_SECONDS - remainderSeconds;
  const nextPlanetProgressPct = Math.min(
    100,
    Math.max(0, Math.round((remainderSeconds / PLANET_UNLOCK_INTERVAL_SECONDS) * 1000) / 10)
  );

  const nextPlanetNumber = totalPlanetsUnlocked + 1;
  const nextPlanet = generatePlanet(nextPlanetNumber);

  let currentStage = COSMIC_STAGES[0];
  for (const s of COSMIC_STAGES) {
    if (totalPlanetsUnlocked >= s.minPlanets) {
      currentStage = s;
    }
  }

  const renderCount = Math.min(MAX_RENDERED_PLANETS, totalPlanetsUnlocked);
  const unlockedPlanets: ProceduralPlanet[] = new Array(renderCount);
  let maxOrbitRadius = 22;
  for (let i = 0; i < renderCount; i++) {
    const p = generatePlanet(i + 1);
    unlockedPlanets[i] = p;
    const r = Math.max(p.orbitRadiusX, p.orbitRadiusZ);
    if (r > maxOrbitRadius) maxOrbitRadius = r;
  }

  // Secondary cosmic atmosphere layers (never replace or cap planet discovery!)
  const nebulaIntensity = Math.min(1, 0.25 + Math.log10(1 + totalHours / 12) * 0.48);
  const starClusterCount = totalHours >= 48 ? 3 : totalHours >= 24 ? 2 : 1;
  const spiralGalaxyVisible = totalHours >= 30;
  const blackHoleVisible = totalHours >= 90;

  return {
    totalValidSeconds: safeSeconds,
    totalHours,
    totalPlanetsUnlocked,
    nextPlanetNumber,
    nextPlanet,
    remainderSeconds,
    remainingSecondsToNext,
    nextPlanetProgressPct,
    currentStage,
    unlockedPlanets,
    maxOrbitRadius,
    nebulaIntensity,
    starClusterCount,
    spiralGalaxyVisible,
    blackHoleVisible,
  };
}

export function formatDiscoveryRemaining(seconds: number): string {
  const safe = Math.max(0, Math.ceil(seconds));
  if (safe === 0) return 'Unlocking...';
  const totalMinutes = Math.max(1, Math.ceil(safe / 60));
  if (totalMinutes < 60) return `${totalMinutes}m remaining`;
  const hrs = Math.floor(totalMinutes / 60);
  const mins = totalMinutes % 60;
  if (mins === 0) return `${hrs}h remaining`;
  return `${hrs}h ${mins}m remaining`;
}

/**
 * Reconciles persisted planet identity records against the authoritative planet count
 * derived strictly from valid cumulative study seconds. Never duplicates or loses data.
 */
export function reconcilePersistedPlanets(
  existing: PersistedPlanetRecord[] | undefined,
  authoritativeCount: number,
  nowIso: string = new Date().toISOString()
): { records: PersistedPlanetRecord[]; changed: boolean } {
  const targetCount = Math.max(0, Math.min(MAX_RENDERED_PLANETS, Math.floor(authoritativeCount)));
  const existingMap = new Map<number, PersistedPlanetRecord>();
  if (Array.isArray(existing)) {
    for (const item of existing) {
      if (item && typeof item.planetNumber === 'number' && item.planetNumber >= 1) {
        if (!existingMap.has(item.planetNumber)) {
          existingMap.set(item.planetNumber, item);
        }
      }
    }
  }

  let changed = !Array.isArray(existing) || existing.length !== existingMap.size;
  const records: PersistedPlanetRecord[] = [];
  for (let i = 1; i <= targetCount; i++) {
    const prev = existingMap.get(i);
    if (prev && prev.id === `planet_${i}` && prev.name) {
      records.push(prev);
    } else {
      const planet = generatePlanet(i);
      records.push(toPersistedPlanetRecord(planet, nowIso));
      changed = true;
    }
  }

  return { records, changed };
}
