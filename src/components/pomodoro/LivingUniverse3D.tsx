import React, { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import {
  createSeededRng,
  ProceduralPlanet,
  UniverseProgressSummary,
} from '../../constants/universe';
import {
  FlourishEnvironmentMode,
  FlourishFoliageId,
  FlourishRainEvent,
  FlourishSeasonId,
} from '../../types/study';
import {
  createCloudTexture,
  createPlanetTextures,
  createRadialGlowTexture,
  createRingTexture,
  createSharedOuterPlanetTexture,
  createSunTexture,
} from './planetTextures';

export interface PlanetBirthAnimation {
  eventId: string;
  planetNumber: number;
  triggeredAt: number;
}

export interface CameraControlApi {
  zoomIn: () => void;
  zoomOut: () => void;
  resetOverview: () => void;
  focusPlanet: (planetNumber: number) => void;
}

interface LivingUniverse3DProps {
  universe: UniverseProgressSummary;
  environmentMode: FlourishEnvironmentMode;
  foliageId: FlourishFoliageId;
  seasonId: FlourishSeasonId;
  rainEvent: FlourishRainEvent | null;
  birthEvent: PlanetBirthAnimation | null;
  focusedPlanetNumber: number | null;
  onSelectPlanet?: (planet: ProceduralPlanet | null) => void;
  onRainFinished?: () => void;
  cameraApiRef?: React.MutableRefObject<CameraControlApi | null>;
}

const HERO_PLANET_LIMIT = 36;
const RAIN_DURATION_MS = 11500;
const BIRTH_DURATION_MS = 3800;

interface EnvVisualConfig {
  bgHex: number;
  hemiSky: number;
  hemiGround: number;
  hemiIntensity: number;
  sunIntensity: number;
  nebulaOpacity: number;
  starOpacity: number;
  orbitColor: number;
  orbitOpacity: number;
}

const ENV_CONFIGS: Record<FlourishEnvironmentMode, EnvVisualConfig> = {
  night: {
    bgHex: 0x030612,
    hemiSky: 0x5c85d6,
    hemiGround: 0x221740,
    hemiIntensity: 0.56,
    sunIntensity: 3.45,
    nebulaOpacity: 0.58,
    starOpacity: 0.98,
    orbitColor: 0x7cb3ff,
    orbitOpacity: 0.25,
  },
  morning: {
    bgHex: 0x131630,
    hemiSky: 0xffcca6,
    hemiGround: 0x35284e,
    hemiIntensity: 0.78,
    sunIntensity: 3.2,
    nebulaOpacity: 0.46,
    starOpacity: 0.82,
    orbitColor: 0xf4c2a1,
    orbitOpacity: 0.26,
  },
  day: {
    bgHex: 0x0b2142,
    hemiSky: 0xa6d4ff,
    hemiGround: 0x223b66,
    hemiIntensity: 0.98,
    sunIntensity: 3.6,
    nebulaOpacity: 0.44,
    starOpacity: 0.74,
    orbitColor: 0x9ed0ff,
    orbitOpacity: 0.3,
  },
};

function createRadialRingGeometry(innerR: number, outerR: number, segments = 72): THREE.RingGeometry {
  const geom = new THREE.RingGeometry(innerR, outerR, segments, 1);
  const pos = geom.attributes.position as THREE.BufferAttribute;
  const uv = geom.attributes.uv as THREE.BufferAttribute;
  const v3 = new THREE.Vector3();
  for (let i = 0; i < pos.count; i++) {
    v3.fromBufferAttribute(pos, i);
    const len = Math.sqrt(v3.x * v3.x + v3.y * v3.y);
    const t = (len - innerR) / Math.max(0.0001, outerR - innerR);
    uv.setXY(i, t, 0.5);
  }
  uv.needsUpdate = true;
  return geom;
}

function createAtmosphereMaterial(colorHex: string, intensity: number): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms: {
      uColor: { value: new THREE.Color(colorHex) },
      uIntensity: { value: intensity },
    },
    vertexShader: `
      varying vec3 vNormal;
      varying vec3 vViewPos;
      void main() {
        vNormal = normalize(normalMatrix * normal);
        vec4 mvPos = modelViewMatrix * vec4(position, 1.0);
        vViewPos = -mvPos.xyz;
        gl_Position = projectionMatrix * mvPos;
      }
    `,
    fragmentShader: `
      uniform vec3 uColor;
      uniform float uIntensity;
      varying vec3 vNormal;
      varying vec3 vViewPos;
      void main() {
        vec3 viewDir = normalize(vViewPos);
        float rim = 1.0 - max(0.0, dot(viewDir, vNormal));
        float glow = pow(rim, 3.2) * uIntensity;
        gl_FragColor = vec4(uColor, clamp(glow, 0.0, 0.92));
      }
    `,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    side: THREE.FrontSide,
  });
}

function createSunShellMaterial(): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms: {
      uTime: { value: 0 },
    },
    vertexShader: `
      varying vec3 vNormal;
      varying vec3 vViewPos;
      void main() {
        vNormal = normalize(normalMatrix * normal);
        vec4 mvPos = modelViewMatrix * vec4(position, 1.0);
        vViewPos = -mvPos.xyz;
        gl_Position = projectionMatrix * mvPos;
      }
    `,
    fragmentShader: `
      uniform float uTime;
      varying vec3 vNormal;
      varying vec3 vViewPos;
      void main() {
        vec3 viewDir = normalize(vViewPos);
        float ndotv = max(0.0, dot(viewDir, vNormal));
        float limb = pow(1.0 - ndotv, 1.65);
        // Smooth outer feather eliminates the sharp hard silhouette edge!
        float feather = smoothstep(0.0, 0.34, ndotv);
        float shimmer = 0.88 + 0.12 * sin(uTime * 1.6 + vNormal.y * 7.0 + vNormal.x * 5.0);
        vec3 inner = vec3(1.0, 0.92, 0.56);
        vec3 outer = vec3(1.0, 0.5, 0.12);
        vec3 col = mix(inner, outer, limb) * shimmer;
        gl_FragColor = vec4(col, clamp(limb * feather * 1.05, 0.0, 0.88));
      }
    `,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  });
}

interface HeroPlanetNode {
  data: ProceduralPlanet;
  pivot: THREE.Group;
  bodyMesh: THREE.Mesh;
  cloudMesh?: THREE.Mesh;
  moonPivot?: THREE.Group;
  orbitLine: THREE.LineLoop;
  baseScale: number;
}

function detectSoftwareWebGL(): boolean {
  if (typeof document === 'undefined') return false;
  try {
    const gl = document.createElement('canvas').getContext('webgl2');
    if (!gl) return true;
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
    const gpu = String(gl.getParameter(param));
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
  } catch {
    return true;
  }
}

function computeOverviewDistance(maxOrbitRadius: number, totalPlanets: number): number {
  if (totalPlanets === 0) return 38;
  if (totalPlanets <= 2) return 44;
  if (totalPlanets <= 5) return 68;
  if (totalPlanets <= 8) return 98;
  if (totalPlanets <= 20) return Math.min(185, maxOrbitRadius * 1.55);
  if (totalPlanets <= 80) return Math.min(265, maxOrbitRadius * 1.38);
  return Math.min(340, maxOrbitRadius * 1.15);
}

/** Module-level reusable math helpers (zero GC inside animation loop) */
const _dummy = new THREE.Object3D();
const _targetVec = new THREE.Vector3();
const _camGoalOffset = new THREE.Vector3();
const _planetWorldPos = new THREE.Vector3();
const _colorTmp = new THREE.Color();

export const LivingUniverse3D: React.FC<LivingUniverse3DProps> = ({
  universe,
  environmentMode,
  foliageId,
  seasonId,
  rainEvent,
  birthEvent,
  focusedPlanetNumber,
  onSelectPlanet,
  onRainFinished,
  cameraApiRef,
}) => {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const [webglFallback, setWebglFallback] = useState(false);

  const universeRef = useRef(universe);
  universeRef.current = universe;

  const envModeRef = useRef(environmentMode);
  envModeRef.current = environmentMode;

  const foliageRef = useRef(foliageId);
  foliageRef.current = foliageId;

  const seasonRef = useRef(seasonId);
  seasonRef.current = seasonId;

  const rainEventRef = useRef(rainEvent);
  rainEventRef.current = rainEvent;

  const birthEventRef = useRef(birthEvent);
  birthEventRef.current = birthEvent;

  const focusedNumRef = useRef<number | null>(focusedPlanetNumber);
  focusedNumRef.current = focusedPlanetNumber;

  const onSelectPlanetRef = useRef(onSelectPlanet);
  onSelectPlanetRef.current = onSelectPlanet;

  const onRainFinishedRef = useRef(onRainFinished);
  onRainFinishedRef.current = onRainFinished;

  const rebuildPlanetsRef = useRef<(() => void) | null>(null);
  const applyEnvRef = useRef<(() => void) | null>(null);
  const rainStartRef = useRef<{ id: string; startedAt: number } | null>(null);

  // Trigger planet list sync whenever totalPlanetsUnlocked changes
  useEffect(() => {
    rebuildPlanetsRef.current?.();
  }, [universe.totalPlanetsUnlocked]);

  // Trigger smooth environment lighting update
  useEffect(() => {
    applyEnvRef.current?.();
  }, [environmentMode, foliageId, seasonId]);

  // Rain/meteor celebration auto-dismiss timer
  useEffect(() => {
    if (!rainEvent) {
      rainStartRef.current = null;
      return;
    }
    if (!rainStartRef.current || rainStartRef.current.id !== rainEvent.id) {
      rainStartRef.current = { id: rainEvent.id, startedAt: performance.now() };
    }
    const timer = window.setTimeout(() => {
      rainStartRef.current = null;
      onRainFinishedRef.current?.();
    }, RAIN_DURATION_MS + 100);
    return () => window.clearTimeout(timer);
  }, [rainEvent]);

  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    let renderer: THREE.WebGLRenderer;
    const isSoftwareGl = detectSoftwareWebGL();

    try {
      renderer = new THREE.WebGLRenderer({
        antialias: !isSoftwareGl,
        powerPreference: 'high-performance',
        alpha: false,
      });
    } catch {
      setWebglFallback(true);
      return;
    }

    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.16;
    renderer.setPixelRatio(isSoftwareGl ? 1 : Math.min(window.devicePixelRatio || 1, 2));
    renderer.shadowMap.enabled = false;

    const initialW = Math.max(300, container.clientWidth || 460);
    const initialH = Math.max(240, container.clientHeight || 360);
    renderer.setSize(initialW, initialH, false);
    renderer.domElement.style.width = '100%';
    renderer.domElement.style.height = '100%';
    renderer.domElement.style.display = 'block';
    container.innerHTML = '';
    container.appendChild(renderer.domElement);

    const handleContextLost = (e: Event) => {
      e.preventDefault();
      setWebglFallback(true);
    };
    renderer.domElement.addEventListener('webglcontextlost', handleContextLost);

    const scene = new THREE.Scene();
    const initialEnv = ENV_CONFIGS[envModeRef.current] || ENV_CONFIGS.night;
    scene.background = new THREE.Color(initialEnv.bgHex);

    const camera = new THREE.PerspectiveCamera(44, initialW / initialH, 0.25, 2800);
    const initialDist = computeOverviewDistance(
      universeRef.current.maxOrbitRadius,
      universeRef.current.totalPlanetsUnlocked
    );
    camera.position.set(0, initialDist * 0.48, initialDist * 0.92);

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = !isSoftwareGl;
    controls.dampingFactor = 0.06;
    controls.enablePan = true;
    controls.enableZoom = true;
    controls.enableRotate = true;
    controls.minDistance = 6;
    controls.maxDistance = 1200;
    controls.target.set(0, 0, 0);
    controls.update();

    let transitionGoal: { target: THREE.Vector3; distance: number; active: boolean } = {
      target: new THREE.Vector3(0, 0, 0),
      distance: initialDist,
      active: false,
    };

    const cancelTransition = () => {
      transitionGoal.active = false;
    };
    controls.addEventListener('start', cancelTransition);

    // Expose camera controls cleanly to parent UI dock
    if (cameraApiRef) {
      cameraApiRef.current = {
        zoomIn: () => {
          cancelTransition();
          const dir = camera.position.clone().sub(controls.target);
          const nextLen = Math.max(controls.minDistance, dir.length() * 0.72);
          camera.position.copy(controls.target).add(dir.normalize().multiplyScalar(nextLen));
          controls.update();
        },
        zoomOut: () => {
          cancelTransition();
          const dir = camera.position.clone().sub(controls.target);
          const nextLen = Math.min(controls.maxDistance, dir.length() * 1.38);
          camera.position.copy(controls.target).add(dir.normalize().multiplyScalar(nextLen));
          controls.update();
        },
        resetOverview: () => {
          focusedNumRef.current = null;
          onSelectPlanetRef.current?.(null);
          const d = computeOverviewDistance(
            universeRef.current.maxOrbitRadius,
            universeRef.current.totalPlanetsUnlocked
          );
          transitionGoal = {
            target: new THREE.Vector3(0, 0, 0),
            distance: d,
            active: true,
          };
        },
        focusPlanet: (planetNumber: number) => {
          focusedNumRef.current = planetNumber;
          const match = heroNodes.find((h) => h.data.planetNumber === planetNumber);
          if (match) {
            onSelectPlanetRef.current?.(match.data);
            const distMul = match.data.hasRings ? 6.6 : 4.8;
            transitionGoal = {
              target: match.pivot.position.clone(),
              distance: Math.max(8.5, match.data.radius * distMul),
              active: true,
            };
          } else {
            const p = universeRef.current.unlockedPlanets.find(
              (item) => item.planetNumber === planetNumber
            );
            if (p) {
              onSelectPlanetRef.current?.(p);
              transitionGoal = {
                target: new THREE.Vector3(
                  Math.cos(p.initialAngle) * p.orbitRadiusX,
                  0,
                  Math.sin(p.initialAngle) * p.orbitRadiusZ
                ),
                distance: Math.max(12, p.radius * 6),
                active: true,
              };
            }
          }
        },
      };
    }

    // Track disposable resources
    const disposableTextures: THREE.Texture[] = [];
    const disposableGeometries: THREE.BufferGeometry[] = [];
    const disposableMaterials: THREE.Material[] = [];

    // --- LIGHTING RIG ---
    // decay = 0 ensures distant planets at r = 100..500 still get dramatic Sun-facing day/night hemispheres!
    const sunLight = new THREE.PointLight(0xfff1cc, initialEnv.sunIntensity, 0, 0);
    sunLight.position.set(0, 0, 0);
    scene.add(sunLight);

    const hemiLight = new THREE.HemisphereLight(
      initialEnv.hemiSky,
      initialEnv.hemiGround,
      initialEnv.hemiIntensity
    );
    scene.add(hemiLight);

    // --- DEEP-SPACE STARFIELD (3,200 spectral-tinted stars) ---
    const starRng = createSeededRng(202612);
    const starCount = 3200;
    const starPositions = new Float32Array(starCount * 3);
    const starColors = new Float32Array(starCount * 3);
    const spectral = [
      new THREE.Color('#c8dcff'),
      new THREE.Color('#f4f7ff'),
      new THREE.Color('#fff1d6'),
      new THREE.Color('#ffd9a0'),
      new THREE.Color('#c4b5fd'),
    ];
    for (let i = 0; i < starCount; i++) {
      const r = 480 + starRng() * 980;
      const theta = starRng() * Math.PI * 2;
      const phi = Math.acos(2 * starRng() - 1);
      starPositions[i * 3] = r * Math.sin(phi) * Math.cos(theta);
      starPositions[i * 3 + 1] = r * Math.cos(phi);
      starPositions[i * 3 + 2] = r * Math.sin(phi) * Math.sin(theta);
      const col = spectral[Math.floor(starRng() * spectral.length)];
      const brightness = 0.55 + starRng() * 0.45;
      starColors[i * 3] = col.r * brightness;
      starColors[i * 3 + 1] = col.g * brightness;
      starColors[i * 3 + 2] = col.b * brightness;
    }
    const starGeo = new THREE.BufferGeometry();
    starGeo.setAttribute('position', new THREE.BufferAttribute(starPositions, 3));
    starGeo.setAttribute('color', new THREE.BufferAttribute(starColors, 3));
    const starMat = new THREE.PointsMaterial({
      size: 2.1,
      sizeAttenuation: true,
      vertexColors: true,
      transparent: true,
      opacity: initialEnv.starOpacity,
      depthWrite: false,
    });
    const starField = new THREE.Points(starGeo, starMat);
    scene.add(starField);
    disposableGeometries.push(starGeo);
    disposableMaterials.push(starMat);

    // --- NEBULA BACKDROP CLOUDS (Rich poster-quality cosmic colors) ---
    const nebulaGroup = new THREE.Group();
    const nebulaMats: THREE.SpriteMaterial[] = [];
    const nebulaSpecs = [
      { pos: [-230, 80, -480], scale: 560, c1: 'rgba(56,189,248,0.58)', c2: 'rgba(30,64,175,0.24)' },
      { pos: [260, -25, -510], scale: 520, c1: 'rgba(168,85,247,0.52)', c2: 'rgba(88,28,135,0.22)' },
      { pos: [-110, -110, 480], scale: 500, c1: 'rgba(236,72,153,0.42)', c2: 'rgba(79,70,229,0.18)' },
      { pos: [310, 130, 240], scale: 480, c1: 'rgba(251,146,60,0.38)', c2: 'rgba(146,64,14,0.16)' },
      { pos: [0, 180, -440], scale: 420, c1: 'rgba(34,211,238,0.32)', c2: 'rgba(99,102,241,0.16)' },
    ];
    for (const ns of nebulaSpecs) {
      const tex = createRadialGlowTexture(ns.c1, ns.c2, 'rgba(0,0,0,0)', false);
      disposableTextures.push(tex);
      const mat = new THREE.SpriteMaterial({
        map: tex,
        transparent: true,
        opacity: initialEnv.nebulaOpacity,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      });
      nebulaMats.push(mat);
      disposableMaterials.push(mat);
      const sp = new THREE.Sprite(mat);
      sp.position.set(ns.pos[0], ns.pos[1], ns.pos[2]);
      sp.scale.set(ns.scale, ns.scale * 0.72, 1);
      nebulaGroup.add(sp);
    }
    scene.add(nebulaGroup);

    // --- CENTRAL LUMINOUS SUN (Multi-layer 3D star) ---
    const sunGroup = new THREE.Group();
    const sunTex = createSunTexture();
    disposableTextures.push(sunTex);
    const sunGeo = new THREE.SphereGeometry(5.8, 48, 36);
    const sunMat = new THREE.MeshBasicMaterial({ map: sunTex });
    const sunMesh = new THREE.Mesh(sunGeo, sunMat);
    sunGroup.add(sunMesh);

    const sunShellGeo = new THREE.SphereGeometry(6.35, 40, 32);
    const sunShellMat = createSunShellMaterial();
    const sunShellMesh = new THREE.Mesh(sunShellGeo, sunShellMat);
    sunGroup.add(sunShellMesh);

    const coronaTex = createRadialGlowTexture(
      'rgba(255,250,220,0.92)',
      'rgba(251,180,55,0.42)',
      'rgba(234,88,12,0.09)',
      true
    );
    disposableTextures.push(coronaTex);
    const coronaMat = new THREE.SpriteMaterial({
      map: coronaTex,
      transparent: true,
      opacity: 0.9,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const coronaSprite = new THREE.Sprite(coronaMat);
    coronaSprite.scale.set(30, 30, 1);
    sunGroup.add(coronaSprite);

    const outerBloomTex = createRadialGlowTexture(
      'rgba(255,214,132,0.28)',
      'rgba(249,115,22,0.09)',
      'rgba(0,0,0,0)',
      false
    );
    disposableTextures.push(outerBloomTex);
    const outerBloomMat = new THREE.SpriteMaterial({
      map: outerBloomTex,
      transparent: true,
      opacity: 0.85,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const outerBloom = new THREE.Sprite(outerBloomMat);
    outerBloom.scale.set(62, 62, 1);
    sunGroup.add(outerBloom);

    scene.add(sunGroup);
    disposableGeometries.push(sunGeo, sunShellGeo);
    disposableMaterials.push(sunMat, sunShellMat, coronaMat, outerBloomMat);

    // --- SUBTLE ASTEROID BELT (InstancedMesh between Mars & Jupiter) ---
    const asteroidCount = 220;
    const asteroidGeo = new THREE.DodecahedronGeometry(0.18, 0);
    const asteroidMat = new THREE.MeshStandardMaterial({
      color: 0x9ca3af,
      roughness: 0.92,
      metalness: 0.08,
    });
    const asteroidMesh = new THREE.InstancedMesh(asteroidGeo, asteroidMat, asteroidCount);
    const asteroidRng = createSeededRng(77411);
    const asteroidData: Array<{ r: number; angle: number; speed: number; y: number; scale: number }> = [];
    for (let i = 0; i < asteroidCount; i++) {
      asteroidData.push({
        r: 28.0 + asteroidRng() * 2.9,
        angle: asteroidRng() * Math.PI * 2,
        speed: 0.09 + asteroidRng() * 0.06,
        y: (asteroidRng() - 0.5) * 1.1,
        scale: 0.55 + asteroidRng() * 1.2,
      });
      _colorTmp.setHSL(0.08 + asteroidRng() * 0.04, 0.1, 0.48 + asteroidRng() * 0.25);
      asteroidMesh.setColorAt(i, _colorTmp);
    }
    if (asteroidMesh.instanceColor) asteroidMesh.instanceColor.needsUpdate = true;
    asteroidMesh.frustumCulled = false;
    scene.add(asteroidMesh);
    disposableGeometries.push(asteroidGeo);
    disposableMaterials.push(asteroidMat);

    // --- HERO PLANETS CONTAINER (#1–#36) ---
    const heroGroup = new THREE.Group();
    scene.add(heroGroup);
    let heroNodes: HeroPlanetNode[] = [];
    const clickableMeshes: THREE.Object3D[] = [];
    const builtHeroIds = new Set<string>();
    const heroGeoHigh = new THREE.SphereGeometry(1, 36, 28);
    const moonGeo = new THREE.SphereGeometry(0.24, 14, 12);
    const moonMat = new THREE.MeshStandardMaterial({ color: 0xcbd5e1, roughness: 0.92 });
    disposableGeometries.push(heroGeoHigh, moonGeo);
    disposableMaterials.push(moonMat);

    // --- INSTANCED OUTER PLANETS (#37–#3000+) ---
    const outerMax = 3000;
    const outerSphereTex = createSharedOuterPlanetTexture();
    disposableTextures.push(outerSphereTex);
    const outerSphereGeo = new THREE.SphereGeometry(1, 16, 12);
    const outerSphereMat = new THREE.MeshStandardMaterial({
      map: outerSphereTex,
      roughness: 0.62,
      metalness: 0.06,
    });
    const outerPlanetsMesh = new THREE.InstancedMesh(outerSphereGeo, outerSphereMat, outerMax);
    outerPlanetsMesh.count = 0;
    outerPlanetsMesh.frustumCulled = false;
    scene.add(outerPlanetsMesh);

    const outerRingGeo = createRadialRingGeometry(1.42, 2.25, 28);
    const outerRingTex = createRingTexture('#e2e8f0', '#94a3b8', false);
    disposableTextures.push(outerRingTex);
    const outerRingMat = new THREE.MeshBasicMaterial({
      map: outerRingTex,
      transparent: true,
      opacity: 0.65,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    const outerRingsMesh = new THREE.InstancedMesh(outerRingGeo, outerRingMat, 1200);
    outerRingsMesh.count = 0;
    outerRingsMesh.frustumCulled = false;
    scene.add(outerRingsMesh);
    disposableGeometries.push(outerSphereGeo, outerRingGeo);
    disposableMaterials.push(outerSphereMat, outerRingMat);

    let outerPlanetData: ProceduralPlanet[] = [];
    let outerRingIndices: number[] = [];

    // --- DISCOVERY SHOCKWAVE RING ---
    const birthRingGeo = new THREE.RingGeometry(1.0, 1.38, 64);
    const birthRingMat = new THREE.MeshBasicMaterial({
      color: 0x7dd3fc,
      transparent: true,
      opacity: 0,
      side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const birthRing = new THREE.Mesh(birthRingGeo, birthRingMat);
    birthRing.rotation.x = -Math.PI / 2;
    birthRing.visible = false;
    scene.add(birthRing);
    disposableGeometries.push(birthRingGeo);
    disposableMaterials.push(birthRingMat);

    // --- CHAPTER-COMPLETION 3D METEOR / STARLIGHT SHOWER ---
    const meteorGroup = new THREE.Group();
    const meteorCount = 26;
    const meteorGeo = new THREE.CylinderGeometry(0.06, 0.24, 16, 6);
    const meteorMat = new THREE.MeshBasicMaterial({
      color: 0xbde8ff,
      transparent: true,
      opacity: 0,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const meteors: Array<{ mesh: THREE.Mesh; basePos: THREE.Vector3; speed: number; delay: number }> = [];
    const mRng = createSeededRng(33115);
    for (let i = 0; i < meteorCount; i++) {
      const m = new THREE.Mesh(meteorGeo, meteorMat);
      m.rotation.z = 0.42;
      const basePos = new THREE.Vector3(
        (mRng() - 0.5) * 160,
        45 + mRng() * 55,
        (mRng() - 0.5) * 120
      );
      m.position.copy(basePos);
      meteorGroup.add(m);
      meteors.push({ mesh: m, basePos, speed: 46 + mRng() * 38, delay: mRng() * 2.2 });
    }
    meteorGroup.visible = false;
    scene.add(meteorGroup);
    disposableGeometries.push(meteorGeo);
    disposableMaterials.push(meteorMat);

    const buildOrbitLoop = (p: ProceduralPlanet, color: number, opacity: number): THREE.LineLoop => {
      const segments = 96;
      const pts: THREE.Vector3[] = [];
      for (let i = 0; i < segments; i++) {
        const a = (i / segments) * Math.PI * 2;
        const x = Math.cos(a) * p.orbitRadiusX;
        const z = Math.sin(a) * p.orbitRadiusZ;
        const y = Math.sin(a) * p.orbitRadiusZ * Math.sin(p.inclination);
        pts.push(new THREE.Vector3(x, y, z));
      }
      const g = new THREE.BufferGeometry().setFromPoints(pts);
      const m = new THREE.LineBasicMaterial({
        color,
        transparent: true,
        opacity,
        depthWrite: false,
      });
      disposableGeometries.push(g);
      disposableMaterials.push(m);
      return new THREE.LineLoop(g, m);
    };

    const syncPlanets = () => {
      const allPlanets = universeRef.current.unlockedPlanets;
      const envCfg = ENV_CONFIGS[envModeRef.current] || ENV_CONFIGS.night;
      const heroCount = Math.min(HERO_PLANET_LIMIT, allPlanets.length);

      // Remove hero nodes if count ever shrank (defensive)
      if (heroNodes.length > heroCount) {
        for (let i = heroCount; i < heroNodes.length; i++) {
          heroGroup.remove(heroNodes[i].pivot);
          heroGroup.remove(heroNodes[i].orbitLine);
          builtHeroIds.delete(heroNodes[i].data.id);
        }
        heroNodes = heroNodes.slice(0, heroCount);
        clickableMeshes.length = 0;
        for (const hn of heroNodes) clickableMeshes.push(hn.bodyMesh);
      }

      // Add any newly unlocked hero planets (#1..#36)
      for (let i = 0; i < heroCount; i++) {
        const p = allPlanets[i];
        if (builtHeroIds.has(p.id)) continue;
        builtHeroIds.add(p.id);

        const pivot = new THREE.Group();
        const texBundle = createPlanetTextures(p);
        disposableTextures.push(texBundle.map, texBundle.bumpMap);
        if (texBundle.emissiveMap) disposableTextures.push(texBundle.emissiveMap);

        const bodyMat = new THREE.MeshStandardMaterial({
          map: texBundle.map,
          bumpMap: texBundle.bumpMap,
          bumpScale: p.category === 'rocky' || p.category === 'desert' ? 0.08 : 0.03,
          roughness: p.roughness,
          metalness: p.category === 'rocky' ? 0.08 : 0.02,
          emissive: p.category === 'volcanic' ? new THREE.Color(p.accentColor) : new THREE.Color(0x000000),
          emissiveMap: texBundle.emissiveMap,
          emissiveIntensity: p.category === 'volcanic' ? 1.25 : 0,
        });
        disposableMaterials.push(bodyMat);

        const bodyMesh = new THREE.Mesh(heroGeoHigh, bodyMat);
        bodyMesh.scale.setScalar(p.radius);
        bodyMesh.rotation.z = p.axialTilt;
        bodyMesh.userData.planet = p;
        pivot.add(bodyMesh);
        clickableMeshes.push(bodyMesh);

        // Optional rotating cloud layer (Earth, Venus, Neptune, ocean/atmospheric exoplanets)
        let cloudMesh: THREE.Mesh | undefined;
        if (p.hasClouds && p.cloudOpacity > 0.05) {
          const cTex = createCloudTexture(p.seed, p.cloudColor);
          disposableTextures.push(cTex);
          const cMat = new THREE.MeshStandardMaterial({
            map: cTex,
            transparent: true,
            opacity: p.cloudOpacity,
            depthWrite: false,
            roughness: 0.9,
          });
          disposableMaterials.push(cMat);
          cloudMesh = new THREE.Mesh(heroGeoHigh, cMat);
          cloudMesh.scale.setScalar(p.radius * 1.032);
          cloudMesh.rotation.z = p.axialTilt;
          pivot.add(cloudMesh);
        }

        // GLSL Fresnel atmospheric limb halo
        const atmoMat = createAtmosphereMaterial(p.atmosphereColor, p.glowIntensity);
        disposableMaterials.push(atmoMat);
        const atmoMesh = new THREE.Mesh(heroGeoHigh, atmoMat);
        atmoMesh.scale.setScalar(p.radius * 1.14);
        pivot.add(atmoMesh);

        // Optional high-res radial planetary ring system (Saturn, Uranus, ringed exoplanets)
        if (p.hasRings) {
          const rGeo = createRadialRingGeometry(p.radius * p.ringInnerScale, p.radius * p.ringOuterScale, 96);
          const rTex = createRingTexture(p.ringColor, p.ringSecondaryColor, p.name === 'Saturn');
          disposableGeometries.push(rGeo);
          disposableTextures.push(rTex);
          // Use luminous MeshBasicMaterial tinted warmly so ice/dust rings stay crisp and bright from every angle
          const rMat = new THREE.MeshBasicMaterial({
            map: rTex,
            transparent: true,
            opacity: p.name === 'Uranus' ? 0.52 : 0.9,
            side: THREE.DoubleSide,
            depthWrite: false,
          });
          disposableMaterials.push(rMat);
          const rMesh = new THREE.Mesh(rGeo, rMat);
          rMesh.rotation.x = Math.PI / 2;
          rMesh.rotation.y = p.name === 'Saturn' ? 0.36 : p.ringTilt * 0.65;
          pivot.add(rMesh);
        }

        // Optional orbiting moon
        let moonPivot: THREE.Group | undefined;
        if (p.hasMoon) {
          moonPivot = new THREE.Group();
          const mMesh = new THREE.Mesh(moonGeo, moonMat);
          mMesh.position.set(p.radius * 1.75 + 0.55, 0.2, 0);
          mMesh.scale.setScalar(Math.max(0.75, p.radius * 0.42));
          moonPivot.add(mMesh);
          pivot.add(moonPivot);
        }

        const orbitLine = buildOrbitLoop(
          p,
          envCfg.orbitColor,
          p.isCoreSolarSystem ? envCfg.orbitOpacity : envCfg.orbitOpacity * 0.65
        );
        heroGroup.add(orbitLine);
        heroGroup.add(pivot);
        heroNodes.push({ data: p, pivot, bodyMesh, cloudMesh, moonPivot, orbitLine, baseScale: 1 });
      }

      // Sync instanced outer exoplanets (#37 .. #3000)
      outerPlanetData = allPlanets.slice(HERO_PLANET_LIMIT, HERO_PLANET_LIMIT + outerMax);
      outerPlanetsMesh.count = outerPlanetData.length;
      outerRingIndices = [];
      for (let i = 0; i < outerPlanetData.length; i++) {
        const p = outerPlanetData[i];
        _colorTmp.set(p.primaryColor);
        outerPlanetsMesh.setColorAt(i, _colorTmp);
        if (p.hasRings && outerRingIndices.length < 1200) {
          outerRingIndices.push(i);
        }
      }
      if (outerPlanetsMesh.instanceColor) outerPlanetsMesh.instanceColor.needsUpdate = true;
      outerRingsMesh.count = outerRingIndices.length;

      // Keep asteroid belt visible once user reaches outer inner-system or always subtly present
      asteroidMesh.visible = allPlanets.length >= 4 || allPlanets.length === 0;
    };

    const applyEnvironment = () => {
      const cfg = ENV_CONFIGS[envModeRef.current] || ENV_CONFIGS.night;
      scene.background = new THREE.Color(cfg.bgHex);
      hemiLight.color.setHex(cfg.hemiSky);
      hemiLight.groundColor.setHex(cfg.hemiGround);
      hemiLight.intensity = cfg.hemiIntensity;
      sunLight.intensity = cfg.sunIntensity;
      starMat.opacity = cfg.starOpacity;
      for (const nm of nebulaMats) {
        nm.opacity = cfg.nebulaOpacity * universeRef.current.nebulaIntensity;
      }
      for (const hn of heroNodes) {
        const lm = hn.orbitLine.material as THREE.LineBasicMaterial;
        lm.color.setHex(cfg.orbitColor);
        lm.opacity = hn.data.isCoreSolarSystem ? cfg.orbitOpacity : cfg.orbitOpacity * 0.65;
      }
      // Subtle tint on corona based on preserved user cosmetic accent
      const f = foliageRef.current;
      if (f === 'moonlit_jade') coronaMat.color.setHex(0xd8f5ff);
      else if (f === 'spring_blossom') coronaMat.color.setHex(0xffe6dc);
      else if (f === 'autumn_amber') coronaMat.color.setHex(0xffd28f);
      else coronaMat.color.setHex(0xffffff);
    };

    rebuildPlanetsRef.current = syncPlanets;
    applyEnvRef.current = applyEnvironment;

    syncPlanets();
    applyEnvironment();

    if (!isSoftwareGl) {
      try {
        renderer.compile(scene, camera);
      } catch {
        // Non-fatal shader warm-up guard
      }
    }

    // --- CLICK TO FOCUS ANY HERO PLANET (Raycast) ---
    const raycaster = new THREE.Raycaster();
    const pointer = new THREE.Vector2();
    let pointerDownPos = { x: 0, y: 0 };

    const onPointerDown = (e: PointerEvent) => {
      pointerDownPos = { x: e.clientX, y: e.clientY };
    };
    const onPointerUp = (e: PointerEvent) => {
      const moved = Math.hypot(e.clientX - pointerDownPos.x, e.clientY - pointerDownPos.y);
      if (moved > 6) return; // Ignore drag/orbit gestures
      const rect = renderer.domElement.getBoundingClientRect();
      pointer.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
      pointer.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
      raycaster.setFromCamera(pointer, camera);
      const hits = raycaster.intersectObjects(clickableMeshes, false);
      if (hits.length > 0) {
        const p = hits[0].object.userData.planet as ProceduralPlanet | undefined;
        if (p) {
          focusedNumRef.current = p.planetNumber;
          onSelectPlanetRef.current?.(p);
          transitionGoal = {
            target: hits[0].object.parent?.position.clone() ?? new THREE.Vector3(),
            distance: Math.max(7.5, p.radius * 4.8),
            active: true,
          };
        }
      }
    };
    renderer.domElement.addEventListener('pointerdown', onPointerDown);
    renderer.domElement.addEventListener('pointerup', onPointerUp);

    // --- RESPONSIVE RESIZE OBSERVER ---
    const ro =
      typeof ResizeObserver !== 'undefined'
        ? new ResizeObserver((entries) => {
            const entry = entries[0];
            if (!entry) return;
            const w = Math.max(200, Math.round(entry.contentRect.width));
            const h = Math.max(200, Math.round(entry.contentRect.height));
            camera.aspect = w / h;
            camera.updateProjectionMatrix();
            renderer.setSize(w, h, false);
          })
        : null;
    ro?.observe(container);

    // --- CONTINUOUS DELTA-TIME ANIMATION LOOP (Independent of Focus Timer!) ---
    let disposed = false;
    let frameId = 0;
    let lastNow = performance.now();
    let simTime = 0;

    function afterDraw(cb: () => void) {
      try {
        const gl = renderer.getContext() as WebGL2RenderingContext;
        if (!gl || typeof gl.fenceSync !== 'function') {
          frameId = window.setTimeout(cb, 80);
          return;
        }
        const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
        gl.flush();
        const poll = () => {
          if (disposed) {
            if (sync) gl.deleteSync(sync);
            return;
          }
          const state = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
          if (state === gl.UNSIGNALED) {
            frameId = window.setTimeout(poll, 6);
          } else {
            if (sync) gl.deleteSync(sync);
            frameId = window.setTimeout(cb, 80);
          }
        };
        frameId = window.setTimeout(poll, 6);
      } catch {
        frameId = window.setTimeout(cb, 80);
      }
    }

    const tick = () => {
      if (disposed) return;
      const now = performance.now();
      const dt = Math.min(0.05, Math.max(0.001, (now - lastNow) / 1000));
      lastNow = now;
      simTime += dt;

      // 1. Animate Sun surface & breathing solar corona continuously
      sunMesh.rotation.y += dt * 0.06;
      sunShellMat.uniforms.uTime.value = simTime;
      const coronaPulse = 1 + Math.sin(simTime * 1.15) * 0.045;
      coronaSprite.scale.set(30 * coronaPulse, 30 * coronaPulse, 1);

      // 2. Gentle starfield parallax drift
      starField.rotation.y = simTime * 0.003;

      // 3. Asteroid belt revolution
      if (asteroidMesh.visible) {
        for (let i = 0; i < asteroidCount; i++) {
          const a = asteroidData[i];
          const ang = a.angle + simTime * a.speed;
          _dummy.position.set(Math.cos(ang) * a.r, a.y, Math.sin(ang) * a.r);
          _dummy.rotation.set(simTime * 0.4 + i, simTime * 0.6, 0);
          _dummy.scale.setScalar(a.scale);
          _dummy.updateMatrix();
          asteroidMesh.setMatrixAt(i, _dummy.matrix);
        }
        asteroidMesh.instanceMatrix.needsUpdate = true;
      }

      // 4. Birth / discovery animation state
      let birthProgress = 0;
      let birthPlanetNum: number | null = null;
      const bEv = birthEventRef.current;
      if (bEv) {
        const elapsed = now - bEv.triggeredAt;
        if (elapsed >= 0 && elapsed < BIRTH_DURATION_MS) {
          birthProgress = elapsed / BIRTH_DURATION_MS;
          birthPlanetNum = bEv.planetNumber;
        }
      }

      // 5. Continuous independent orbital motion & axial rotation for ALL hero planets (#1..#36)
      let focusedNode: HeroPlanetNode | null = null;
      const orbitTempo = 1.45; // Smooth, unmistakably living planetary motion
      for (let i = 0; i < heroNodes.length; i++) {
        const hn = heroNodes[i];
        const p = hn.data;
        const angle = p.initialAngle + simTime * p.orbitSpeed * orbitTempo;
        const x = Math.cos(angle) * p.orbitRadiusX;
        const z = Math.sin(angle) * p.orbitRadiusZ;
        const y = Math.sin(angle) * p.orbitRadiusZ * Math.sin(p.inclination);
        hn.pivot.position.set(x, y, z);

        hn.bodyMesh.rotation.y += dt * p.rotationSpeed;
        if (hn.cloudMesh) hn.cloudMesh.rotation.y += dt * (p.rotationSpeed * 1.28);
        if (hn.moonPivot) hn.moonPivot.rotation.y += dt * 1.25;

        if (birthPlanetNum === p.planetNumber) {
          const ease = 1 - Math.pow(1 - Math.min(1, birthProgress * 2.2), 3);
          hn.pivot.scale.setScalar(Math.max(0.05, ease));
          birthRing.visible = true;
          birthRing.position.set(x, y, z);
          birthRing.scale.setScalar(p.radius * (1.2 + birthProgress * 5.2));
          birthRingMat.opacity = Math.sin(birthProgress * Math.PI) * 0.85;
        } else if (hn.pivot.scale.x !== 1) {
          hn.pivot.scale.setScalar(1);
        }

        if (focusedNumRef.current === p.planetNumber) {
          focusedNode = hn;
        }
      }

      if (!birthPlanetNum) {
        birthRing.visible = false;
      }

      // 6. Continuous independent orbital motion for ALL instanced outer planets (#37..#3000+)
      if (outerPlanetData.length > 0) {
        let ringSlot = 0;
        for (let i = 0; i < outerPlanetData.length; i++) {
          const p = outerPlanetData[i];
          const angle = p.initialAngle + simTime * p.orbitSpeed * orbitTempo;
          const x = Math.cos(angle) * p.orbitRadiusX;
          const z = Math.sin(angle) * p.orbitRadiusZ;
          const y = Math.sin(angle) * p.orbitRadiusZ * Math.sin(p.inclination);

          _dummy.position.set(x, y, z);
          _dummy.rotation.set(0, simTime * p.rotationSpeed, p.axialTilt);
          _dummy.scale.setScalar(p.radius);
          _dummy.updateMatrix();
          outerPlanetsMesh.setMatrixAt(i, _dummy.matrix);

          if (p.hasRings && ringSlot < outerRingsMesh.count) {
            _dummy.rotation.set(Math.PI / 2, p.ringTilt, 0);
            _dummy.scale.setScalar(p.radius);
            _dummy.updateMatrix();
            outerRingsMesh.setMatrixAt(ringSlot, _dummy.matrix);
            ringSlot++;
          }

          if (birthPlanetNum === p.planetNumber) {
            birthRing.visible = true;
            birthRing.position.set(x, y, z);
            birthRing.scale.setScalar(p.radius * (1.4 + birthProgress * 5.8));
            birthRingMat.opacity = Math.sin(birthProgress * Math.PI) * 0.9;
          }
        }
        outerPlanetsMesh.instanceMatrix.needsUpdate = true;
        if (outerRingsMesh.count > 0) outerRingsMesh.instanceMatrix.needsUpdate = true;
      }

      // 7. Chapter-completion 3D meteor / starlight shower
      if (rainEventRef.current && rainStartRef.current) {
        const elapsedRain = (now - rainStartRef.current.startedAt) / 1000;
        const totalSec = RAIN_DURATION_MS / 1000;
        if (elapsedRain >= 0 && elapsedRain < totalSec) {
          meteorGroup.visible = true;
          const env =
            elapsedRain < 1.2
              ? elapsedRain / 1.2
              : elapsedRain > totalSec - 2.0
                ? Math.max(0, (totalSec - elapsedRain) / 2.0)
                : 1;
          meteorMat.opacity = env * 0.72;
          for (const m of meteors) {
            const act = elapsedRain - m.delay;
            if (act < 0) {
              m.mesh.visible = false;
              continue;
            }
            m.mesh.visible = true;
            const travel = (act * m.speed) % 160;
            m.mesh.position.set(
              m.basePos.x + travel * 0.42,
              m.basePos.y - travel,
              m.basePos.z
            );
          }
        } else {
          meteorGroup.visible = false;
        }
      } else {
        meteorGroup.visible = false;
      }

      // 8. Smooth camera follow & transition damping (never fights user drag!)
      if (focusedNode) {
        focusedNode.pivot.getWorldPosition(_planetWorldPos);
        if (transitionGoal.active) {
          controls.target.lerp(_planetWorldPos, 1 - Math.exp(-5.5 * dt));
          _camGoalOffset.copy(camera.position).sub(controls.target);
          const curDist = _camGoalOffset.length();
          const nextDist = THREE.MathUtils.damp(curDist, transitionGoal.distance, 4.5, dt);
          camera.position.copy(controls.target).add(_camGoalOffset.normalize().multiplyScalar(nextDist));
          if (Math.abs(nextDist - transitionGoal.distance) < 0.25 && controls.target.distanceTo(_planetWorldPos) < 0.25) {
            transitionGoal.active = false;
          }
        } else {
          // Track moving planet smoothly while preserving user's chosen zoom/orbit angle
          _targetVec.copy(_planetWorldPos).sub(controls.target);
          controls.target.add(_targetVec);
          camera.position.add(_targetVec);
        }
      } else if (transitionGoal.active) {
        controls.target.lerp(transitionGoal.target, 1 - Math.exp(-4.5 * dt));
        _camGoalOffset.copy(camera.position).sub(controls.target);
        const curDist = _camGoalOffset.length();
        const nextDist = THREE.MathUtils.damp(curDist, transitionGoal.distance, 4.0, dt);
        camera.position.copy(controls.target).add(_camGoalOffset.normalize().multiplyScalar(nextDist));
        if (Math.abs(nextDist - transitionGoal.distance) < 0.4 && controls.target.distanceTo(transitionGoal.target) < 0.4) {
          transitionGoal.active = false;
        }
      }

      controls.update();
      renderer.render(scene, camera);

      if (isSoftwareGl) afterDraw(tick);
      else frameId = window.requestAnimationFrame(tick);
    };

    tick();

    return () => {
      disposed = true;
      rebuildPlanetsRef.current = null;
      applyEnvRef.current = null;
      if (cameraApiRef) cameraApiRef.current = null;
      window.cancelAnimationFrame(frameId);
      window.clearTimeout(frameId);
      ro?.disconnect();
      controls.removeEventListener('start', cancelTransition);
      controls.dispose();
      renderer.domElement.removeEventListener('pointerdown', onPointerDown);
      renderer.domElement.removeEventListener('pointerup', onPointerUp);
      renderer.domElement.removeEventListener('webglcontextlost', handleContextLost);
      for (const t of disposableTextures) t.dispose();
      for (const g of disposableGeometries) g.dispose();
      for (const m of disposableMaterials) m.dispose();
      renderer.dispose();
    };
  }, []);

  if (webglFallback) {
    return (
      <div className="w-full h-full flex items-center justify-center bg-[#030612] text-slate-200 text-xs p-6 text-center">
        <div>
          <p className="font-semibold text-amber-300">Living Solar Universe</p>
          <p className="text-slate-400 mt-1">
            {universe.totalPlanetsUnlocked.toLocaleString()}{' '}
            {universe.totalPlanetsUnlocked === 1 ? 'planet' : 'planets'} orbiting the central Sun.
            (WebGL unavailable on this device.)
          </p>
        </div>
      </div>
    );
  }

  return (
    <div
      ref={mountRef}
      className="w-full h-full cursor-grab active:cursor-grabbing select-none"
      role="img"
      aria-label={`ORCA Infinite Living Solar Universe — ${universe.totalPlanetsUnlocked.toLocaleString()} planets orbiting the central Sun`}
    />
  );
};
