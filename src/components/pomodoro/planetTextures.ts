import * as THREE from 'three';
import { createSeededRng, ProceduralPlanet } from '../../constants/universe';

function hexToRgb(hex: string): [number, number, number] {
  const clean = hex.replace('#', '');
  const full =
    clean.length === 3
      ? clean
          .split('')
          .map((c) => c + c)
          .join('')
      : clean;
  const n = parseInt(full, 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

function clamp255(v: number): number {
  return v < 0 ? 0 : v > 255 ? 255 : v | 0;
}

function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

function smoothstep(edge0: number, edge1: number, x: number): number {
  const t = Math.max(0, Math.min(1, (x - edge0) / (edge1 - edge0)));
  return t * t * (3 - 2 * t);
}

/** Seamless tileable 2D value noise (wraps horizontally so spheres have ZERO seam) */
function createPeriodicNoise(seed: number, gridW: number, gridH: number) {
  const rng = createSeededRng(seed);
  const grid = new Float32Array(gridW * gridH);
  for (let i = 0; i < grid.length; i++) {
    grid[i] = rng();
  }
  return (u: number, v: number, freqX: number, freqY: number): number => {
    const x = ((u * freqX) % freqX + freqX) % freqX;
    const y = Math.max(0, Math.min(0.9999, v)) * freqY;
    const x0 = Math.floor(x) % gridW;
    const x1 = (x0 + 1) % gridW;
    const fx = x - Math.floor(x);
    const sx = fx * fx * (3 - 2 * fx);

    const y0 = Math.floor(y) % gridH;
    const y1 = Math.min(gridH - 1, (y0 + 1) % gridH);
    const fy = y - Math.floor(y);
    const sy = fy * fy * (3 - 2 * fy);

    const n00 = grid[y0 * gridW + x0];
    const n10 = grid[y0 * gridW + x1];
    const n01 = grid[y1 * gridW + x0];
    const n11 = grid[y1 * gridW + x1];

    return lerp(lerp(n00, n10, sx), lerp(n01, n11, sx), sy);
  };
}

function fbmPeriodic(
  n: (u: number, v: number, fx: number, fy: number) => number,
  u: number,
  v: number,
  baseFreqX: number,
  baseFreqY: number,
  octaves = 4
): number {
  let sum = 0;
  let amp = 0.5;
  let norm = 0;
  let fx = baseFreqX;
  let fy = baseFreqY;
  for (let i = 0; i < octaves; i++) {
    sum += n(u, v, fx, fy) * amp;
    norm += amp;
    amp *= 0.5;
    fx *= 2;
    fy *= 2;
  }
  return sum / norm;
}

export function createSunTexture(): THREE.CanvasTexture {
  const w = 512;
  const h = 256;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;
  const img = ctx.createImageData(w, h);
  const data = img.data;
  const noise = createPeriodicNoise(99173, 64, 32);

  for (let y = 0; y < h; y++) {
    const v = y / h;
    for (let x = 0; x < w; x++) {
      const u = x / w;
      const n1 = fbmPeriodic(noise, u, v, 8, 4, 4);
      const n2 = fbmPeriodic(noise, u + n1 * 0.14, v + n1 * 0.08, 16, 8, 3);
      const heat = Math.pow(Math.max(0, Math.min(1, n1 * 0.55 + n2 * 0.55)), 1.05);
      // Occasional subtle dark solar pores / granulation contrast
      const spot = n2 < 0.24 ? (0.24 - n2) * 1.4 : 0;
      const hVal = Math.max(0, heat - spot);

      const idx = (y * w + x) * 4;
      data[idx] = clamp255(lerp(220, 255, smoothstep(0.1, 0.72, hVal)));
      data[idx + 1] = clamp255(lerp(105, 248, smoothstep(0.15, 0.85, hVal)));
      data[idx + 2] = clamp255(lerp(18, 205, smoothstep(0.45, 0.96, hVal)));
      data[idx + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  return tex;
}

export function createRadialGlowTexture(
  innerHex: string,
  midHex: string,
  outerHex: string,
  withSpikes = false
): THREE.CanvasTexture {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const half = size / 2;

  const grad = ctx.createRadialGradient(half, half, 2, half, half, half);
  grad.addColorStop(0, innerHex);
  grad.addColorStop(0.24, midHex);
  grad.addColorStop(0.58, outerHex);
  grad.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);

  if (withSpikes) {
    ctx.save();
    ctx.translate(half, half);
    ctx.globalCompositeOperation = 'lighter';
    for (let i = 0; i < 4; i++) {
      ctx.rotate(Math.PI / 4);
      const sg = ctx.createLinearGradient(-half, 0, half, 0);
      sg.addColorStop(0, 'rgba(255,255,255,0)');
      sg.addColorStop(0.46, 'rgba(255,244,214,0.12)');
      sg.addColorStop(0.5, 'rgba(255,252,240,0.28)');
      sg.addColorStop(0.54, 'rgba(255,244,214,0.12)');
      sg.addColorStop(1, 'rgba(255,255,255,0)');
      ctx.fillStyle = sg;
      ctx.fillRect(-half, -2.5, size, 5);
    }
    ctx.restore();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function createCloudTexture(seed: number, colorHex: string): THREE.CanvasTexture {
  const w = 256;
  const h = 128;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;
  const img = ctx.createImageData(w, h);
  const data = img.data;
  const noise = createPeriodicNoise(seed + 417, 64, 32);
  const [cr, cg, cb] = hexToRgb(colorHex);

  for (let y = 0; y < h; y++) {
    const v = y / h;
    for (let x = 0; x < w; x++) {
      const u = x / w;
      const swirl = Math.sin(v * Math.PI * 5 + u * Math.PI * 2) * 0.06;
      const n = fbmPeriodic(noise, u + swirl, v, 6, 4, 4);
      const alpha = smoothstep(0.48, 0.82, n);
      const idx = (y * w + x) * 4;
      data[idx] = cr;
      data[idx + 1] = cg;
      data[idx + 2] = cb;
      data[idx + 3] = clamp255(alpha * 255);
    }
  }
  ctx.putImageData(img, 0, 0);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  return tex;
}

export function createRingTexture(
  primaryHex: string,
  secondaryHex: string,
  isSaturn: boolean
): THREE.CanvasTexture {
  const w = 512;
  const h = 16;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;
  const img = ctx.createImageData(w, h);
  const data = img.data;
  const [r1, g1, b1] = hexToRgb(primaryHex);
  const [r2, g2, b2] = hexToRgb(secondaryHex);

  for (let x = 0; x < w; x++) {
    const t = x / (w - 1);
    let alpha = 0;
    let mix = 0.5;

    if (isSaturn) {
      // Inner C ring -> dense bright B ring -> dark Cassini Division -> outer A ring
      const fine = Math.sin(t * 240) * 0.08 + Math.sin(t * 95) * 0.07;
      if (t < 0.16) {
        alpha = smoothstep(0.0, 0.16, t) * 0.3;
        mix = 0.72;
      } else if (t < 0.54) {
        alpha = 0.82 + fine;
        mix = 0.18 + Math.sin(t * 52) * 0.12;
      } else if (t < 0.63) {
        // Cassini division gap
        alpha = 0.08;
        mix = 0.85;
      } else if (t < 0.96) {
        alpha = (0.58 + fine) * (1 - smoothstep(0.88, 1.0, t));
        mix = 0.36 + Math.sin(t * 80) * 0.15;
      } else {
        alpha = 0;
      }
    } else {
      const wave = Math.sin(t * 110) * 0.15 + Math.sin(t * 36) * 0.2;
      const envelope = smoothstep(0.0, 0.14, t) * (1 - smoothstep(0.76, 1.0, t));
      const gap = t > 0.54 && t < 0.61 ? 0.18 : 1;
      alpha = Math.max(0, Math.min(0.85, (0.55 + wave * 0.35) * envelope * gap));
      mix = 0.35 + Math.sin(t * 48) * 0.25;
    }

    const rr = clamp255(lerp(r1, r2, mix));
    const gg = clamp255(lerp(g1, g2, mix));
    const bb = clamp255(lerp(b1, b2, mix));
    const aa = clamp255(Math.max(0, Math.min(1, alpha)) * 255);
    for (let y = 0; y < h; y++) {
      const idx = (y * w + x) * 4;
      data[idx] = rr;
      data[idx + 1] = gg;
      data[idx + 2] = bb;
      data[idx + 3] = aa;
    }
  }
  ctx.putImageData(img, 0, 0);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export interface PlanetTextureBundle {
  map: THREE.CanvasTexture;
  bumpMap: THREE.CanvasTexture;
  emissiveMap?: THREE.CanvasTexture;
}

export function createPlanetTextures(planet: ProceduralPlanet): PlanetTextureBundle {
  const highRes = planet.isCoreSolarSystem || planet.planetNumber <= 12;
  const w = highRes ? 512 : 256;
  const h = highRes ? 256 : 128;

  const mapCanvas = document.createElement('canvas');
  mapCanvas.width = w;
  mapCanvas.height = h;
  const mapCtx = mapCanvas.getContext('2d')!;
  const mapImg = mapCtx.createImageData(w, h);
  const mData = mapImg.data;

  const bumpCanvas = document.createElement('canvas');
  bumpCanvas.width = w;
  bumpCanvas.height = h;
  const bumpCtx = bumpCanvas.getContext('2d')!;
  const bumpImg = bumpCtx.createImageData(w, h);
  const bData = bumpImg.data;

  const needsEmissive = planet.category === 'volcanic';
  let emCanvas: HTMLCanvasElement | undefined;
  let emCtx: CanvasRenderingContext2D | undefined;
  let emImg: ImageData | undefined;
  if (needsEmissive) {
    emCanvas = document.createElement('canvas');
    emCanvas.width = w;
    emCanvas.height = h;
    emCtx = emCanvas.getContext('2d')!;
    emImg = emCtx.createImageData(w, h);
  }

  const noise = createPeriodicNoise(planet.seed, 64, 32);
  const noise2 = createPeriodicNoise(planet.seed ^ 0x5bd1e995, 64, 32);
  const [pR, pG, pB] = hexToRgb(planet.primaryColor);
  const [sR, sG, sB] = hexToRgb(planet.secondaryColor);
  const [aR, aG, aB] = hexToRgb(planet.accentColor);

  // Pre-generate crisp craters for rocky worlds & Mercury
  const rng = createSeededRng(planet.seed + 71);
  const craters: Array<{ u: number; v: number; r: number; d: number }> = [];
  if (planet.category === 'rocky' || planet.name === 'Mercury' || planet.name === 'Mars') {
    const count = planet.name === 'Mercury' ? 32 : 18;
    for (let i = 0; i < count; i++) {
      craters.push({
        u: rng(),
        v: 0.14 + rng() * 0.72,
        r: 0.018 + rng() * 0.048,
        d: 0.3 + rng() * 0.5,
      });
    }
  }

  for (let y = 0; y < h; y++) {
    const v = y / h;
    const lat = Math.abs(v - 0.5) * 2; // 0 equator -> 1 poles
    for (let x = 0; x < w; x++) {
      const u = x / w;
      const idx = (y * w + x) * 4;
      let r = pR;
      let g = pG;
      let b = pB;
      let bump = 128;

      if (planet.name === 'Earth') {
        const cont = fbmPeriodic(noise, u, v, 4, 3, 5);
        const detail = fbmPeriodic(noise2, u, v, 10, 6, 3);
        const elevation = cont * 0.78 + detail * 0.22;
        if (lat > 0.84 - detail * 0.08) {
          // Polar ice caps
          r = 236; g = 244; b = 252; bump = 165;
        } else if (elevation > 0.53) {
          // Landmasses with green forests, golden desert belt & mountain snow
          const desertBand = Math.exp(-Math.pow((lat - 0.26) / 0.16, 2)) * (detail > 0.52 ? 1 : 0.35);
          const forestR = lerp(38, 86, detail);
          const forestG = lerp(112, 146, detail);
          const forestB = lerp(58, 72, detail);
          r = lerp(forestR, 198, desertBand * 0.75);
          g = lerp(forestG, 168, desertBand * 0.75);
          b = lerp(forestB, 118, desertBand * 0.75);
          if (elevation > 0.72) {
            const m = smoothstep(0.72, 0.86, elevation);
            r = lerp(r, 152, m);
            g = lerp(g, 146, m);
            b = lerp(b, 142, m);
          }
          bump = clamp255(138 + (elevation - 0.53) * 260);
        } else {
          // Deep oceans with coastal shelf turquoise transition
          const depth = smoothstep(0.28, 0.53, elevation);
          r = lerp(8, 28, depth);
          g = lerp(42, 122, depth);
          b = lerp(108, 192, depth);
          bump = 112;
        }
      } else if (planet.name === 'Jupiter' || planet.category === 'gas_giant' || planet.category === 'ringed') {
        const warp = (fbmPeriodic(noise, u, v, 6, 4, 4) - 0.5) * 0.09;
        const bandV = v + warp;
        const band1 = Math.sin(bandV * Math.PI * (planet.name === 'Saturn' ? 14 : 18));
        const band2 = Math.cos(bandV * Math.PI * 7 + warp * 12);
        const fine = fbmPeriodic(noise2, u, bandV, 12, 16, 3);
        const t = Math.max(0, Math.min(1, 0.5 + band1 * 0.34 + band2 * 0.16 + (fine - 0.5) * 0.2));
        if (t < 0.5) {
          const k = t * 2;
          r = lerp(sR, pR, k);
          g = lerp(sG, pG, k);
          b = lerp(sB, pB, k);
        } else {
          const k = (t - 0.5) * 2;
          r = lerp(pR, aR, k);
          g = lerp(pG, aG, k);
          b = lerp(pB, aB, k);
        }
        // Subtle Great Red Spot on Jupiter
        if (planet.name === 'Jupiter') {
          const du = ((u - 0.58 + 1.5) % 1) - 0.5;
          const dv = v - 0.62;
          const ell = Math.sqrt((du / 0.072) ** 2 + (dv / 0.044) ** 2);
          if (ell < 1) {
            const spot = 1 - smoothstep(0.25, 1, ell);
            r = lerp(r, 186, spot * 0.85);
            g = lerp(g, 74, spot * 0.85);
            b = lerp(b, 48, spot * 0.85);
          }
        }
        bump = clamp255(118 + t * 32);
      } else if (planet.category === 'volcanic') {
        const ridge = fbmPeriodic(noise, u, v, 8, 5, 4);
        const cracks = Math.abs(fbmPeriodic(noise2, u + ridge * 0.12, v, 10, 6, 4) - 0.5);
        const lava = smoothstep(0.055, 0.012, cracks);
        r = lerp(lerp(sR, pR, ridge), aR, lava);
        g = lerp(lerp(sG, pG, ridge), aG, lava);
        b = lerp(lerp(sB, pB, ridge), aB, lava);
        bump = clamp255(110 + ridge * 95 - lava * 55);
        if (emImg) {
          emImg.data[idx] = clamp255(aR * lava * 1.15);
          emImg.data[idx + 1] = clamp255(aG * lava * 0.85);
          emImg.data[idx + 2] = clamp255(aB * lava * 0.45);
          emImg.data[idx + 3] = 255;
        }
      } else if (planet.category === 'ocean') {
        const n = fbmPeriodic(noise, u, v, 5, 3, 5);
        const isl = smoothstep(0.68, 0.82, n);
        r = lerp(lerp(sR, pR, n), aR, isl * 0.85);
        g = lerp(lerp(sG, pG, n), aG, isl * 0.85);
        b = lerp(lerp(sB, pB, n), aB, isl * 0.85);
        bump = clamp255(115 + isl * 90);
      } else if (planet.category === 'ice') {
        const n = fbmPeriodic(noise, u, v, 6, 4, 4);
        const fissure = Math.abs(fbmPeriodic(noise2, u, v, 12, 8, 3) - 0.5);
        const crack = smoothstep(0.04, 0.008, fissure);
        r = lerp(lerp(pR, aR, n * 0.7), sR, crack * 0.75);
        g = lerp(lerp(pG, aG, n * 0.7), sG, crack * 0.75);
        b = lerp(lerp(pB, aB, n * 0.7), sB, crack * 0.75);
        bump = clamp255(132 + n * 48 - crack * 60);
      } else if (planet.category === 'ice_giant' || planet.category === 'atmospheric' || planet.category === 'exotic') {
        const warp = (fbmPeriodic(noise, u, v, 5, 3, 4) - 0.5) * 0.14;
        const streak = fbmPeriodic(noise2, u + warp * 0.8, v * 1.4, 8, 10, 4);
        const band = 0.5 + 0.5 * Math.sin((v + warp) * Math.PI * 6);
        const mix = Math.max(0, Math.min(1, band * 0.55 + streak * 0.45));
        r = lerp(lerp(sR, pR, mix), aR, smoothstep(0.64, 0.94, streak) * 0.75);
        g = lerp(lerp(sG, pG, mix), aG, smoothstep(0.64, 0.94, streak) * 0.75);
        b = lerp(lerp(sB, pB, mix), aB, smoothstep(0.64, 0.94, streak) * 0.75);
        bump = clamp255(120 + mix * 28);
      } else {
        // Rocky & Desert worlds (Mercury, Mars, outer silicate/dune worlds)
        const n = fbmPeriodic(noise, u, v, 6, 4, 5);
        const detail = fbmPeriodic(noise2, u, v, 14, 8, 3);
        const m = n * 0.65 + detail * 0.35;
        r = lerp(sR, pR, m);
        g = lerp(sG, pG, m);
        b = lerp(sB, pB, m);
        if (m > 0.68) {
          const hi = smoothstep(0.68, 0.9, m);
          r = lerp(r, aR, hi * 0.7);
          g = lerp(g, aG, hi * 0.7);
          b = lerp(b, aB, hi * 0.7);
        }
        // Subtle Mars polar frost
        if (planet.name === 'Mars' && lat > 0.88 - detail * 0.06) {
          r = lerp(r, 244, 0.8);
          g = lerp(g, 240, 0.8);
          b = lerp(b, 236, 0.8);
        }
        bump = clamp255(95 + m * 115);
      }

      // Apply procedural impact craters
      for (const c of craters) {
        let du = Math.abs(u - c.u);
        if (du > 0.5) du = 1 - du;
        const dv = (v - c.v) * 0.62;
        const d = Math.hypot(du, dv);
        if (d < c.r) {
          const edge = d / c.r;
          const rim = Math.exp(-Math.pow((edge - 0.85) / 0.14, 2)) * 22 * c.d;
          const basin = (1 - edge * edge) * -32 * c.d;
          const delta = rim + basin;
          r += delta * 0.7;
          g += delta * 0.7;
          b += delta * 0.7;
          bump += delta * 1.4;
        }
      }

      mData[idx] = clamp255(r);
      mData[idx + 1] = clamp255(g);
      mData[idx + 2] = clamp255(b);
      mData[idx + 3] = 255;

      const bv = clamp255(bump);
      bData[idx] = bv;
      bData[idx + 1] = bv;
      bData[idx + 2] = bv;
      bData[idx + 3] = 255;
    }
  }

  mapCtx.putImageData(mapImg, 0, 0);
  bumpCtx.putImageData(bumpImg, 0, 0);

  const map = new THREE.CanvasTexture(mapCanvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.wrapS = THREE.RepeatWrapping;
  map.wrapT = THREE.ClampToEdgeWrapping;

  const bumpMap = new THREE.CanvasTexture(bumpCanvas);
  bumpMap.wrapS = THREE.RepeatWrapping;
  bumpMap.wrapT = THREE.ClampToEdgeWrapping;

  let emissiveMap: THREE.CanvasTexture | undefined;
  if (emCanvas && emCtx && emImg) {
    emCtx.putImageData(emImg, 0, 0);
    emissiveMap = new THREE.CanvasTexture(emCanvas);
    emissiveMap.colorSpace = THREE.SRGBColorSpace;
    emissiveMap.wrapS = THREE.RepeatWrapping;
    emissiveMap.wrapT = THREE.ClampToEdgeWrapping;
  }

  return { map, bumpMap, emissiveMap };
}

/** Generic rich banded/cratered procedural texture shared by InstancedMesh outer exoplanets (#37+) */
export function createSharedOuterPlanetTexture(): THREE.CanvasTexture {
  const w = 256;
  const h = 128;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;
  const img = ctx.createImageData(w, h);
  const data = img.data;
  const noise = createPeriodicNoise(88123, 64, 32);

  for (let y = 0; y < h; y++) {
    const v = y / h;
    for (let x = 0; x < w; x++) {
      const u = x / w;
      const n = fbmPeriodic(noise, u, v, 8, 5, 4);
      const band = 0.5 + 0.5 * Math.sin((v + (n - 0.5) * 0.08) * Math.PI * 10);
      const lum = Math.round(lerp(135, 255, n * 0.58 + band * 0.42));
      const idx = (y * w + x) * 4;
      data[idx] = lum;
      data[idx + 1] = lum;
      data[idx + 2] = lum;
      data[idx + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  return tex;
}
