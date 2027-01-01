/* oxlint-disable */
/**
 * The small village in 3D on the home page: a street that bends, houses, a
 * gate with a barrier, a car, and a camera that flies from above to the gate
 * and on to one door. It is drawing code, moved as it was from the sample page
 * that was approved, so it is plain JavaScript and is not linted. Its edge is
 * typed in `village-scene.d.ts`, and that is all the rest of the app knows.
 * The numbers place things by eye: change one and look at the result.
 */
import * as T from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
let seed = 11;
const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647,
  pick = (a) => a[Math.floor(rnd() * a.length)],
  between = (a, b) => a + rnd() * (b - a);
const smooth = (a, b, x) => {
    x = Math.min(1, Math.max(0, (x - a) / (b - a)));
    return x * x * (3 - 2 * x);
  },
  mix = (a, b, t) => a + (b - a) * t;
/* the main street bends a little: z runs along it, l is how far to the side */
const bend = (z) => 7 * Math.sin((46 - z) / 30),
  slope = (z) => (-7 / 30) * Math.cos((46 - z) / 30);
const at = (z, l) => {
  const s = slope(z),
    n = Math.hypot(1, s);
  return [bend(z) + l / n, z - (l * s) / n];
};
const face = (z, l) => {
  const s = slope(z),
    k = l > 0 ? -1 : 1;
  return Math.atan2(k, -k * s);
};
function sheet(w, h, paint, clamp) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const x = c.getContext('2d');
  paint(x, w, h);
  const t = new T.CanvasTexture(c);
  if (!clamp) t.wrapS = t.wrapT = T.RepeatWrapping;
  t.colorSpace = T.SRGBColorSpace;
  t.anisotropy = 8;
  return t;
}
const speck = (x, s, n, lo, hi, a = 0.35, r0 = 0.5, r1 = 2.6) => {
  for (let i = 0; i < n; i++) {
    const v = Math.round(between(lo, hi));
    x.fillStyle = `rgba(${v},${v},${v},${a})`;
    const r = between(r0, r1);
    x.fillRect(rnd() * s, rnd() * s, r, r);
  }
};
const blotch = (x, s, n, r0, r1, v, a) => {
  for (let i = 0; i < n; i++) {
    const cx = rnd() * s,
      cy = rnd() * s,
      r = between(r0, r1);
    for (const dx of [-s, 0, s])
      for (const dy of [-s, 0, s]) {
        if (cx + dx + r < 0 || cx + dx - r > s || cy + dy + r < 0 || cy + dy - r > s) continue;
        const g = x.createRadialGradient(cx + dx, cy + dy, 0, cx + dx, cy + dy, r);
        g.addColorStop(0, `rgba(${v},${v},${v},${a})`);
        g.addColorStop(1, `rgba(${v},${v},${v},0)`);
        x.fillStyle = g;
        x.fillRect(cx + dx - r, cy + dy - r, r * 2, r * 2);
      }
  }
};
/* A frame that takes longer than this leaves too little time for the rest of the page. */
const FRAME_MS = 12;
/* The work is done in steps of about this long, so that the page can scroll between two of them. */
const STEP_MS = 6;
/* Resolves at once while the step still has time, and otherwise after the page had its turn. */
const steps = (signal) => {
  let since = performance.now();
  return async () => {
    if (performance.now() - since < STEP_MS) return;
    await new Promise((go) => setTimeout(go));
    signal?.throwIfAborted();
    since = performance.now();
  };
};
/*
 * Builds the village in small steps. It rejects when the device cannot draw 3D, and when `signal`
 * says that the page is gone.
 */
export async function makeVillageScene(canvas, options = {}) {
  const R = new T.WebGLRenderer({
    canvas,
    antialias: true,
    alpha: true,
    powerPreference: 'high-performance',
  });
  try {
    return await build(R, canvas, options);
  } catch (reason) {
    R.dispose();
    throw reason;
  }
}
async function build(R, canvas, { path = NIGHT_PATH, onframe, signal, isMoving = false }) {
  seed = 29;
  const step = steps(signal),
    phone = innerWidth < 800;
  R.setPixelRatio(Math.min(devicePixelRatio, phone ? 1.75 : 2));
  R.shadowMap.enabled = true;
  R.shadowMap.type = T.PCFShadowMap;
  R.toneMapping = T.ACESFilmicToneMapping;
  R.toneMappingExposure = 1.15;
  const S = new T.Scene(),
    haze = new T.Color('#0F2A1F');
  S.fog = new T.Fog(haze, 80, 340);
  /* what things are made of */
  const cloth = async (...how) => {
    await step();
    return sheet(...how);
  };
  const tex = {
    plaster: await cloth(512, 512, (x, s) => {
      x.fillStyle = '#F2F2F2';
      x.fillRect(0, 0, s, s);
      blotch(x, s, 26, 40, 130, 175, 0.1);
      blotch(x, s, 16, 40, 120, 255, 0.14);
      speck(x, s, 12000, 190, 255, 0.28, 0.5, 2);
      for (let i = 0; i < 22; i++) {
        const X = rnd() * s,
          Y = rnd() * s,
          L = between(60, 220),
          g = x.createLinearGradient(0, Y, 0, Y + L);
        g.addColorStop(0, 'rgba(70,66,56,.11)');
        g.addColorStop(1, 'rgba(70,66,56,0)');
        x.fillStyle = g;
        x.fillRect(X, Y, between(2, 7), L);
      }
    }),
    roof: await cloth(512, 512, (x, s) => {
      const W = 32,
        H = 64;
      for (let j = 0; j < 8; j++)
        for (let i = 0; i < 16; i++) {
          const v = Math.round(between(176, 250));
          x.fillStyle = `rgb(${v},${(v - between(0, 10)) | 0},${(v - between(0, 18)) | 0})`;
          x.fillRect(i * W, j * H, W, H);
        }
      blotch(x, s, 12, 30, 90, 70, 0.16);
      for (let i = 0; i < 16; i++) {
        const g = x.createLinearGradient(i * W, 0, i * W + W, 0);
        g.addColorStop(0, 'rgba(0,0,0,.5)');
        g.addColorStop(0.2, 'rgba(0,0,0,.05)');
        g.addColorStop(0.55, 'rgba(255,255,255,.22)');
        g.addColorStop(0.9, 'rgba(0,0,0,.12)');
        g.addColorStop(1, 'rgba(0,0,0,.4)');
        x.fillStyle = g;
        x.fillRect(i * W, 0, W, s);
      }
      for (let j = 0; j < 8; j++) {
        const g = x.createLinearGradient(0, j * H, 0, j * H + 12);
        g.addColorStop(0, 'rgba(0,0,0,.5)');
        g.addColorStop(1, 'rgba(0,0,0,0)');
        x.fillStyle = g;
        x.fillRect(0, j * H, s, 12);
      }
      speck(x, s, 5000, 120, 255, 0.18);
    }),
    tar: await cloth(512, 512, (x, s) => {
      x.fillStyle = '#DDD';
      x.fillRect(0, 0, s, s);
      blotch(x, s, 18, 40, 140, 120, 0.14);
      blotch(x, s, 10, 30, 100, 255, 0.1);
      speck(x, s, 26000, 110, 255, 0.42, 0.5, 1.9);
      x.lineWidth = 1.2;
      for (let i = 0; i < 12; i++) {
        x.strokeStyle = `rgba(30,30,28,${between(0.25, 0.5)})`;
        let X = rnd() * s,
          Y = rnd() * s;
        x.beginPath();
        x.moveTo(X, Y);
        for (let k = 0; k < 9; k++) {
          X += between(-22, 22);
          Y += between(6, 26);
          x.lineTo(X, Y);
        }
        x.stroke();
      }
      for (let i = 0; i < 3; i++) {
        x.fillStyle = 'rgba(40,40,38,.16)';
        x.fillRect(rnd() * s, rnd() * s, between(40, 120), between(30, 80));
      }
    }),
    grass: await cloth(512, 512, (x, s) => {
      x.fillStyle = '#CFCFCF';
      x.fillRect(0, 0, s, s);
      blotch(x, s, 26, 20, 100, 120, 0.2);
      blotch(x, s, 18, 20, 90, 255, 0.16);
      for (let i = 0; i < 22000; i++) {
        const v = Math.round(between(105, 255));
        x.strokeStyle = `rgba(${v},${v},${v},.4)`;
        const X = rnd() * s,
          Y = rnd() * s;
        x.beginPath();
        x.moveTo(X, Y);
        x.lineTo(X + between(-2, 2), Y - between(2, 6));
        x.stroke();
      }
    }),
    wood: await cloth(256, 256, (x, s) => {
      x.fillStyle = '#eee';
      x.fillRect(0, 0, s, s);
      for (let i = 0; i < 170; i++) {
        x.strokeStyle = `rgba(60,42,26,${between(0.05, 0.24)})`;
        x.lineWidth = between(0.5, 2.2);
        const y = rnd() * s;
        x.beginPath();
        x.moveTo(0, y);
        x.bezierCurveTo(80, y + between(-6, 6), 170, y + between(-6, 6), s, y);
        x.stroke();
      }
    }),
    leaf: await cloth(
      256,
      256,
      (x, s) => {
        const L = [];
        for (let i = 0; i < 120; i++) {
          const a = rnd() * 6.283,
            r = Math.sqrt(rnd()) * 104;
          L.push([128 + Math.cos(a) * r, 128 + Math.sin(a) * r, between(22, 48)]);
        }
        L.sort((a, b) => a[2] - b[2]);
        for (const [X, Y, l] of L) {
          x.save();
          x.translate(X, Y);
          x.rotate(rnd() * 6.283);
          x.fillStyle = `hsl(${between(78, 118)},${between(26, 42)}%,${l}%)`;
          x.beginPath();
          x.ellipse(0, 0, between(11, 17), between(4.5, 7.5), 0, 0, 6.283);
          x.fill();
          x.strokeStyle = `hsla(90,30%,${l + 14}%,.6)`;
          x.lineWidth = 0.8;
          x.beginPath();
          x.moveTo(-12, 0);
          x.lineTo(12, 0);
          x.stroke();
          x.restore();
        }
      },
      1,
    ),
    bloom: await cloth(
      128,
      128,
      (x, s) => {
        for (let i = 0; i < 46; i++) {
          const a = rnd() * 6.283,
            r = Math.sqrt(rnd()) * 50;
          x.save();
          x.translate(64 + Math.cos(a) * r, 64 + Math.sin(a) * r);
          x.rotate(rnd() * 6.283);
          x.fillStyle =
            rnd() > 0.38
              ? `hsl(${between(325, 345)},${between(52, 70)}%,${between(42, 62)}%)`
              : `hsl(${between(85, 115)},32%,${between(26, 40)}%)`;
          x.beginPath();
          x.ellipse(0, 0, between(6, 9), between(3.5, 5.5), 0, 0, 6.283);
          x.fill();
          x.restore();
        }
      },
      1,
    ),
    frond: await cloth(
      256,
      96,
      (x, w, h) => {
        for (let i = 0; i < 64; i++) {
          const t = i / 63,
            X = 10 + t * 236,
            len = 44 * Math.sin(Math.PI * Math.min(1, t * 0.86 + 0.14)) ** 0.6;
          for (const k of [-1, 1]) {
            x.strokeStyle = `hsl(${between(80, 112)},${between(28, 40)}%,${between(24, 44)}%)`;
            x.lineWidth = between(2.6, 3.6);
            x.lineCap = 'round';
            x.beginPath();
            x.moveTo(X, 48);
            x.lineTo(X + len * 0.55 + between(-2, 2), 48 + k * len);
            x.stroke();
          }
        }
        x.strokeStyle = 'hsl(80,30%,38%)';
        x.lineWidth = 3;
        x.beginPath();
        x.moveTo(4, 48);
        x.lineTo(250, 48);
        x.stroke();
      },
      1,
    ),
    /* eight windows: five rooms with the lights on, one with a television, two that are dark */
    win: await cloth(
      512,
      256,
      (x) => {
        for (let k = 0; k < 8; k++) {
          const ox = (k % 4) * 128,
            oy = k < 4 ? 0 : 128;
          x.save();
          x.beginPath();
          x.rect(ox, oy, 128, 128);
          x.clip();
          x.translate(ox, oy);
          if (k < 5) {
            const g = x.createLinearGradient(0, 0, 0, 128);
            g.addColorStop(0, pick(['#FFEFC9', '#FFE3A6', '#FFF4DC', '#FFDFA0']));
            g.addColorStop(1, pick(['#E2A256', '#D99A52', '#EDB56A']));
            x.fillStyle = g;
            x.fillRect(0, 0, 128, 128);
            const lx = between(25, 105),
              ly = between(18, 60),
              r = x.createRadialGradient(lx, ly, 0, lx, ly, 62);
            r.addColorStop(0, 'rgba(255,252,236,.95)');
            r.addColorStop(1, 'rgba(255,252,236,0)');
            x.fillStyle = r;
            x.fillRect(0, 0, 128, 128);
            x.fillStyle = 'rgba(96,58,30,.4)';
            x.fillRect(between(30, 80), between(26, 44), between(14, 26), between(12, 20));
            x.fillStyle = 'rgba(54,32,20,.6)';
            x.fillRect(between(0, 50), between(84, 98), between(40, 80), 50);
            if (k % 2) {
              x.fillStyle = 'rgba(40,26,18,.55)';
              x.beginPath();
              x.ellipse(between(40, 90), 96, 9, 11, 0, 0, 6.283);
              x.fill();
              x.fillRect(between(46, 80), 104, 22, 30);
            }
            for (const [a, b] of [
              [0, between(12, 46)],
              [128 - between(12, 46), 128],
            ]) {
              x.fillStyle = 'rgba(255,246,228,.78)';
              x.fillRect(a, 0, b - a, 128);
              x.strokeStyle = 'rgba(150,104,60,.3)';
              x.lineWidth = 2;
              for (let X = a + 4; X < b; X += 7) {
                x.beginPath();
                x.moveTo(X, 0);
                x.lineTo(X + between(-1, 1), 128);
                x.stroke();
              }
            }
          } else if (k === 5) {
            const g = x.createLinearGradient(0, 0, 128, 128);
            g.addColorStop(0, '#7E9FC4');
            g.addColorStop(1, '#2C4260');
            x.fillStyle = g;
            x.fillRect(0, 0, 128, 128);
            x.fillStyle = 'rgba(20,26,34,.55)';
            x.fillRect(0, 0, 34, 128);
            x.fillRect(100, 0, 28, 128);
            x.fillStyle = 'rgba(190,220,255,.5)';
            x.fillRect(48, 58, 36, 22);
          } else {
            x.fillStyle = '#161F1D';
            x.fillRect(0, 0, 128, 128);
            const g = x.createLinearGradient(0, 0, 128, 128);
            g.addColorStop(0.2, 'rgba(150,180,190,0)');
            g.addColorStop(0.45, 'rgba(150,180,190,.13)');
            g.addColorStop(0.6, 'rgba(150,180,190,0)');
            x.fillStyle = g;
            x.fillRect(0, 0, 128, 128);
            x.fillStyle = 'rgba(200,200,190,.07)';
            x.fillRect(0, 0, k === 6 ? 40 : 128, 128);
          }
          x.strokeStyle = k < 6 ? '#4A4034' : '#B9B4A6';
          x.lineWidth = 5;
          x.strokeRect(2.5, 2.5, 123, 123);
          x.lineWidth = 4;
          x.beginPath();
          x.moveTo(64, 0);
          x.lineTo(64, 128);
          if (k % 3 === 0) {
            x.moveTo(0, 44);
            x.lineTo(128, 44);
          }
          x.stroke();
          x.restore();
        }
      },
      1,
    ),
  };
  const M = (map, rep, o = {}) => {
    if (map) map.repeat.set(rep, rep);
    return new T.MeshStandardMaterial({
      vertexColors: true,
      roughness: 0.93,
      map: map ?? null,
      ...o,
    });
  };
  const cut = (map, o = {}) =>
    new T.MeshStandardMaterial({
      vertexColors: true,
      map,
      alphaTest: 0.42,
      alphaToCoverage: true,
      side: T.DoubleSide,
      roughness: 0.86,
      ...o,
    });
  const mat = {
    plain: M(tex.plaster, 0.2, { bumpMap: tex.plaster, bumpScale: 0.7 }),
    roof: M(tex.roof, 0.29, { bumpMap: tex.roof, bumpScale: 2.4, roughness: 0.78 }),
    grass: M(tex.grass, 0.11, { bumpMap: tex.grass, bumpScale: 0.8, roughness: 1 }),
    tar: M(tex.tar, 0.12, { bumpMap: tex.tar, bumpScale: 0.6, roughness: 0.82 }),
    wood: M(tex.wood, 0.14, { bumpMap: tex.wood, bumpScale: 0.5, roughness: 0.8 }),
    leaf: cut(tex.leaf),
    frond: cut(tex.frond),
    bloom: cut(tex.bloom),
    shiny: M(null, 1, { roughness: 0.3, metalness: 0.55 }),
    dark: M(null, 1, { roughness: 0.12, metalness: 0.2 }),
    win: new T.MeshStandardMaterial({
      map: tex.win,
      emissiveMap: tex.win,
      emissive: '#FFFFFF',
      emissiveIntensity: 0,
      roughness: 0.2,
    }),
    lamp: M(null, 1, { emissive: '#FFD596', emissiveIntensity: 0 }),
  };
  const KEEP = { win: 1, leaf: 1, frond: 1, bloom: 1 };
  let B = {};
  const hue = new T.Color();
  /* every piece keeps its own color, and a texture laid along its own sides; a color can come with a tone that changes with height */
  const put = (m, g, color, x = 0, y = 0, z = 0, ry = 0, px = 0, pz = 0) => {
    g = g.index ? g.toNonIndexed() : g;
    const P = g.attributes.position,
      N = g.attributes.normal,
      c = new Float32Array(P.count * 3),
      tone = Array.isArray(color) ? color[1] : null;
    hue.set(tone ? color[0] : color);
    if (!KEEP[m]) {
      const uv = new Float32Array(P.count * 2);
      for (let i = 0; i < P.count; i += 3) {
        let nx = 0,
          ny = 0,
          nz = 0;
        for (let k = 0; k < 3; k++) {
          nx += Math.abs(N.getX(i + k));
          ny += Math.abs(N.getY(i + k));
          nz += Math.abs(N.getZ(i + k));
        }
        for (let k = 0; k < 3; k++) {
          const j = i + k,
            a = P.getX(j),
            b = P.getY(j),
            d = P.getZ(j);
          let u, v;
          if (m === 'roof') {
            if (nx > nz) {
              u = d;
              v = a;
            } else {
              u = a;
              v = d;
            }
          } else if (ny > nx && ny > nz) {
            u = a;
            v = d;
          } else if (nx > nz) {
            u = d;
            v = b;
          } else {
            u = a;
            v = b;
          }
          uv[j * 2] = u + x * 0.37 + z * 0.61;
          uv[j * 2 + 1] = v + y * 0.43;
        }
      }
      g.setAttribute('uv', new T.BufferAttribute(uv, 2));
    }
    for (let j = 0; j < P.count; j++) {
      const k = tone ? tone(P.getY(j)) : 1;
      c[j * 3] = hue.r * k;
      c[j * 3 + 1] = hue.g * k;
      c[j * 3 + 2] = hue.b * k;
    }
    g.setAttribute('color', new T.BufferAttribute(c, 3));
    g.translate(x, y, z);
    if (ry) g.rotateY(ry);
    g.translate(px, 0, pz);
    (B[m] ??= []).push(g);
  };
  const flush = async (parent) => {
    for (const k in B) {
      await step();
      const m = new T.Mesh(mergeGeometries(B[k]), mat[k]);
      m.castShadow = !['grass', 'tar', 'lamp', 'win'].includes(k);
      m.receiveShadow = k !== 'lamp';
      if (mat[k].alphaTest)
        m.customDepthMaterial = new T.MeshDepthMaterial({
          depthPacking: T.RGBADepthPacking,
          map: mat[k].map,
          alphaTest: 0.42,
        });
      parent.add(m);
    }
    B = {};
  };
  const box = (w, h, d) => new T.BoxGeometry(w, h, d),
    rod = (a, b, h, n = 8) => new T.CylinderGeometry(a, b, h, n);
  /* walls get darker near the ground and under the roof */
  const wall = (w, h, d) => new T.BoxGeometry(w, h, d, 1, 5, 1),
    worn = (h) => (y) =>
      mix(0.66, 1, smooth(-h / 2, -h / 2 + h * 0.22, y)) *
      mix(1, 0.78, smooth(h / 2 - h * 0.2, h / 2, y));
  function shape(v, f) {
    const g = new T.BufferGeometry();
    g.setAttribute(
      'position',
      new T.Float32BufferAttribute(
        f.flatMap((t) => t.flatMap((i) => v[i])),
        3,
      ),
    );
    g.computeVertexNormals();
    return g;
  }
  function hip(w, h, d) {
    const a = w / 2,
      b = d / 2,
      t = w > d,
      r = Math.max(0.02, Math.abs(b - a)),
      E = t
        ? [
            [-r, h, 0],
            [r, h, 0],
          ]
        : [
            [0, h, -r],
            [0, h, r],
          ],
      v = [[-a, 0, -b], [a, 0, -b], [a, 0, b], [-a, 0, b], ...E];
    return shape(
      v,
      t
        ? [
            [0, 4, 5],
            [0, 5, 1],
            [1, 5, 2],
            [2, 5, 4],
            [2, 4, 3],
            [3, 4, 0],
            [0, 1, 2],
            [0, 2, 3],
          ]
        : [
            [0, 4, 1],
            [1, 4, 5],
            [1, 5, 2],
            [2, 5, 3],
            [3, 5, 4],
            [3, 4, 0],
            [0, 1, 2],
            [0, 2, 3],
          ],
    );
  }
  function gable(w, h, d) {
    const s = new T.Shape();
    s.moveTo(-w / 2, 0);
    s.lineTo(w / 2, 0);
    s.lineTo(0, h);
    const g = new T.ExtrudeGeometry(s, { depth: d, bevelEnabled: false });
    g.translate(0, 0, -d / 2);
    return g;
  }
  function strip(m, color, l0, l1, z0, z1, y, step = 2) {
    const n = Math.max(1, Math.ceil(Math.abs(z1 - z0) / step)),
      v = [],
      f = [];
    for (let i = 0; i <= n; i++) {
      const z = mix(z0, z1, i / n),
        a = at(z, l0),
        b = at(z, l1);
      v.push([a[0], y, a[1]], [b[0], y, b[1]]);
    }
    for (let i = 0; i < n; i++) {
      const k = i * 2;
      f.push([k, k + 1, k + 2], [k + 1, k + 3, k + 2]);
    }
    const g = shape(v, f);
    if (g.attributes.normal.getY(0) < 0)
      return put(
        m,
        shape(
          v,
          f.map(([a, b, c]) => [a, c, b]),
        ),
        color,
      );
    put(m, g, color);
  }
  /* soft dark where things meet the ground, and warm light where lamps and windows reach it */
  const soft = (a, b) => {
    const c = document.createElement('canvas');
    c.width = c.height = 128;
    const x = c.getContext('2d'),
      g = x.createRadialGradient(64, 64, 0, 64, 64, 64);
    g.addColorStop(0, a);
    g.addColorStop(1, b);
    x.fillStyle = g;
    x.fillRect(0, 0, 128, 128);
    return new T.CanvasTexture(c);
  };
  const blot = (() => {
    const c = document.createElement('canvas');
    c.width = c.height = 128;
    const x = c.getContext('2d');
    x.filter = 'blur(12px)';
    x.fillStyle = '#000';
    x.fillRect(28, 28, 72, 72);
    return new T.MeshBasicMaterial({
      map: new T.CanvasTexture(c),
      transparent: true,
      opacity: 0.5,
      depthWrite: false,
      color: '#0B120F',
    });
  })();
  const blots = [],
    pools = [],
    halos = [];
  const under = (w, d, px, pz, ry, x = 0, z = 0, y = 0.2) => {
    const g = new T.PlaneGeometry(w * 1.75, d * 1.75);
    g.rotateX(-Math.PI / 2);
    g.translate(x, y, z);
    g.rotateY(ry);
    g.translate(px, 0, pz);
    blots.push(g);
  };
  const pool = (x, z, r, y = 0.3) => {
      const g = new T.PlaneGeometry(r, r);
      g.rotateX(-Math.PI / 2);
      g.translate(x, y, z);
      pools.push(g);
    },
    halo = (x, y, z) => halos.push(x, y, z);
  /* a glass pane that shows one of the eight windows */
  const glass = (p, W, H, x, y, z, turn, lit) => {
    const k = lit ? (rnd() > 0.86 ? 5 : Math.floor(rnd() * 5)) : 6 + Math.floor(rnd() * 2),
      g = new T.PlaneGeometry(W, H),
      U = g.attributes.uv,
      u0 = (k % 4) / 4 + 0.004,
      v0 = (k < 4 ? 0.5 : 0) + 0.006;
    for (let i = 0; i < 4; i++) U.setXY(i, u0 + U.getX(i) * 0.242, v0 + U.getY(i) * 0.488);
    if (turn) g.rotateY(turn);
    p('win', g, '#FFFFFF', x, y, z);
  };
  /* trees are many small cards of leaves, lit as one round crown */
  const TINT = ['#FFFFFF', '#EAF2CC', '#DCEAC6', '#F6F0CC', '#D2E2C2'];
  function crown(m, cx, cy, cz, r, n, size, tint, flat = 0.78) {
    for (let i = 0; i < n; i++) {
      const a = rnd() * 6.283,
        y = between(-0.4, 1),
        q = Math.sqrt(1 - y * y),
        d = [Math.cos(a) * q, y, Math.sin(a) * q],
        k = r * between(0.45, 1),
        g = new T.PlaneGeometry(size * between(0.8, 1.25), size * between(0.8, 1.25));
      g.rotateZ(rnd() * 6.283);
      g.rotateX(between(-1, 1));
      g.rotateY(rnd() * 6.283);
      const N = g.attributes.normal,
        l = Math.hypot(d[0] * 0.7, d[1] * 0.7 + 0.55, d[2] * 0.7);
      for (let j = 0; j < 4; j++)
        N.setXYZ(j, (d[0] * 0.7) / l, (d[1] * 0.7 + 0.55) / l, (d[2] * 0.7) / l);
      put(
        m,
        g,
        hue
          .set(tint)
          .multiplyScalar(mix(0.42, 1, (y + 0.4) / 1.4) * between(0.86, 1.06))
          .getStyle(),
        cx + d[0] * k,
        cy + d[1] * k * flat,
        cz + d[2] * k,
      );
    }
  }
  function tree(x, z, s = 1) {
    const h = between(2.4, 3.5) * s,
      r = between(1.9, 2.6) * s;
    put('wood', rod(0.11 * s, 0.24 * s, h, 8), '#5F5445', x, h / 2, z);
    for (let i = 0; i < 4; i++) {
      const g = rod(0.04 * s, 0.1 * s, r * 1.15, 5);
      g.translate(0, r * 0.55, 0);
      g.rotateZ(between(0.45, 0.95));
      g.rotateY(i * 1.57 + rnd());
      put('wood', g, '#5F5445', x, h - 0.2, z);
    }
    under(r * 1.5, r * 1.5, x, z, 0);
    crown('leaf', x, h + r * 0.55, z, r, phone ? 30 : 52, 1.9 * s, pick(TINT));
  }
  function palm(x, z, s = 1) {
    const h = between(5.2, 7) * s,
      lean = between(-0.7, 0.7),
      dir = rnd() * 6.283,
      lx = Math.cos(dir) * lean,
      lz = Math.sin(dir) * lean;
    for (let i = 0; i < 9; i++) {
      const t = i / 9;
      put(
        'wood',
        rod(0.12 * s + (i ? 0 : 0.07), 0.16 * s + (i ? 0 : 0.1), h / 9 + 0.06, 8),
        i % 2 ? '#8A7A62' : '#7C6D57',
        x + lx * t * t,
        (h * (i + 0.5)) / 9,
        z + lz * t * t,
      );
    }
    under(1.8, 1.8, x, z, 0);
    const tx = x + lx,
      tz = z + lz,
      tint = pick(TINT);
    for (let i = 0; i < 4; i++)
      put(
        'wood',
        new T.SphereGeometry(0.17 * s, 8, 6),
        '#6E5B3A',
        tx + Math.cos(i * 1.6) * 0.22,
        h - 0.25,
        tz + Math.sin(i * 1.6) * 0.22,
      );
    for (let i = 0; i < (phone ? 13 : 17); i++) {
      const L = between(2.6, 3.5) * s,
        up = between(-0.2, 1.25),
        K = 12,
        W = 0.5 * s,
        pos = [],
        uv = [],
        f = [];
      for (let k = 0; k <= K; k++) {
        const t = k / K,
          Y = up * t * 1.7 - 2.5 * t * t * s,
          X = (L * Math.sin(t * 1.3)) / 0.964,
          w = W * (0.55 + 0.45 * Math.sin(Math.PI * t));
        pos.push([0, Y + 0.14 * s, X], [-w, Y - 0.12 * s, X], [w, Y - 0.12 * s, X]);
        uv.push([t, 0.5], [t, 0], [t, 1]);
        if (k) {
          const a = (k - 1) * 3;
          f.push(
            [a, a + 3, a + 1],
            [a + 1, a + 3, a + 4],
            [a, a + 2, a + 3],
            [a + 2, a + 5, a + 3],
          );
        }
      }
      const g = new T.BufferGeometry();
      g.setAttribute(
        'position',
        new T.Float32BufferAttribute(
          f.flatMap((t) => t.flatMap((j) => pos[j])),
          3,
        ),
      );
      g.setAttribute(
        'uv',
        new T.Float32BufferAttribute(
          f.flatMap((t) => t.flatMap((j) => uv[j])),
          2,
        ),
      );
      g.computeVertexNormals();
      const N = g.attributes.normal;
      for (let j = 0; j < N.count; j++) N.setXYZ(j, N.getX(j) * 0.3, 0.92, N.getZ(j) * 0.3);
      g.rotateY((i / 17) * 6.283 * 1.38 + rnd() * 0.4);
      put(
        'frond',
        g,
        hue
          .set(tint)
          .multiplyScalar(mix(0.6, 1, (up + 0.2) / 1.45))
          .getStyle(),
        tx,
        h,
        tz,
      );
    }
  }
  const shrub = (x, z, flower, s = 1) => {
    crown('leaf', x, 0.55 * s, z, 0.6 * s, phone ? 5 : 8, 0.95 * s, pick(TINT), 0.7);
    if (flower) crown('bloom', x, 0.75 * s, z, 0.62 * s, phone ? 4 : 7, 0.7 * s, '#FFFFFF', 0.7);
  };
  function car(p, x, z, color, y = 0.16, on = false) {
    const s = new T.Shape();
    s.moveTo(-2.05, 0.35);
    s.lineTo(-2.1, 0.85);
    s.quadraticCurveTo(-2, 1, -1.25, 1.05);
    s.lineTo(-0.6, 1.55);
    s.quadraticCurveTo(-0.4, 1.62, 0.95, 1.6);
    s.quadraticCurveTo(1.25, 1.58, 1.75, 1.08);
    s.quadraticCurveTo(2.1, 1, 2.1, 0.8);
    s.lineTo(2.05, 0.35);
    const g = new T.ExtrudeGeometry(s, {
      depth: 1.5,
      bevelEnabled: true,
      bevelSize: 0.1,
      bevelThickness: 0.12,
      bevelSegments: 3,
      curveSegments: 8,
    });
    g.translate(0, 0, -0.75);
    g.rotateY(-Math.PI / 2);
    p('shiny', g, color, x, y, z);
    const w = new T.Shape();
    w.moveTo(-1.02, 1.07);
    w.lineTo(-0.5, 1.47);
    w.lineTo(0.93, 1.5);
    w.lineTo(1.45, 1.07);
    const q = new T.ExtrudeGeometry(w, { depth: 1.76, bevelEnabled: false });
    q.translate(0, 0, -0.88);
    q.rotateY(-Math.PI / 2);
    p('dark', q, '#1D2422', x, y, z);
    p('dark', box(1.36, 0.34, 1.87), '#1D2422', x, y + 1.28, z + 0.12);
    for (const a of [-0.8, 0.8])
      for (const b of [-1.25, 1.25]) {
        const c = rod(0.34, 0.34, 0.24, 16);
        c.rotateZ(Math.PI / 2);
        p('dark', c, '#1A1C1A', x + a, y + 0.34, z + b);
        const hc = rod(0.19, 0.19, 0.26, 12);
        hc.rotateZ(Math.PI / 2);
        p('shiny', hc, '#9A9A94', x + a, y + 0.34, z + b);
      }
    for (const a of [-0.6, 0.6]) {
      p(
        on ? 'lamp' : 'shiny',
        box(0.36, 0.16, 0.06),
        on ? '#FFF8E6' : '#D8D8D0',
        x + a,
        y + 0.8,
        z - 2.2,
      );
      p('shiny', box(0.36, 0.14, 0.06), '#7A2616', x + a, y + 0.82, z + 2.2);
    }
  }
  /* a house looks along +z, then is turned to its street */
  const WALL = [
      '#F4EFE2',
      '#EFE3C8',
      '#F7F5EE',
      '#DDE4D8',
      '#EBD7AC',
      '#E6CDBB',
      '#DED5BE',
      '#F2EBDA',
      '#D9DEE0',
    ],
    ROOF = ['#A65B43', '#B26D52', '#8F8A7A', '#716D62', '#5F7868', '#9B5540', '#857F70', '#7E4A3A'],
    CAR = ['#E8E8E4', '#8C8672', '#7E2A1A', '#2C5A6B', '#C9C2AE', '#2A3330', '#1F1F1D'],
    LAWN = ['#6F8A52', '#78915A', '#66804C', '#7F9560'];
  function house(z0, l, o = {}) {
    const [px, pz] = at(z0, l),
      ry = face(z0, l) + (o.tilt ?? 0),
      p = (m, g, c, x = 0, y = 0, z = 0) => put(m, g, c, x, y, z, ry, px, pz),
      loc = (x, z) => [
        px + x * Math.cos(ry) + z * Math.sin(ry),
        pz - x * Math.sin(ry) + z * Math.cos(ry),
      ];
    const two = o.two ?? rnd() > 0.42,
      w = o.w ?? between(6, 7),
      d = between(6.6, 7.6),
      h = two ? 5.6 : 3.1,
      side = o.side ?? 1,
      paint = o.wall ?? pick(WALL),
      roof = o.roof ?? pick(ROOF),
      back = -1.3 - rnd() * 0.6,
      f = d / 2 + back,
      X = side * 0.7,
      home = o.mine || rnd() > 0.2,
      trim = '#F3EEE0',
      on = () => o.mine || (home && rnd() > 0.34);
    p('grass', box(11.7, 0.12, 15.7), pick(LAWN), 0, 0.1, 0);
    under(w, d, px, pz, ry, X, back);
    p('plain', box(w + 0.18, 0.42, d + 0.18), '#8E897B', X, 0.3, back);
    p('plain', wall(w, h, d), [paint, worn(h)], X, h / 2 + 0.3, back);
    const rh = between(1.7, 2.3),
      gab = o.gable ?? rnd() > 0.6;
    p(
      'roof',
      gab ? gable(w + 1.4, rh + 0.2, d + 1.1) : hip(w + 1.5, rh, d + 1.5),
      roof,
      X,
      h + 0.44,
      back,
    );
    p('plain', box(w + 1.46, 0.16, d + 1.4), '#E6DFCE', X, h + 0.37, back);
    /* gutter and a pipe down the corner */
    p('shiny', box(w + 1.6, 0.1, 0.12), '#D9D4C6', X, h + 0.3, back + d / 2 + 0.76);
    p('shiny', rod(0.05, 0.05, h, 6), '#D9D4C6', X + side * (w / 2 + 0.04), h / 2 + 0.3, f + 0.06);
    const W1 = X - side * w * 0.24,
      dx = X + side * w * 0.2,
      wing = o.mine || (two && rnd() > 0.35),
      fz = wing ? f + 1.5 : f;
    if (wing) {
      const ww = w * 0.5;
      p('plain', wall(ww, h * 0.98, 1.5), [paint, worn(h)], W1, h / 2 + 0.3, f + 0.72);
      p('roof', gable(ww + 0.9, 1.3, 3.4), roof, W1, h + 0.42, f + 0.2);
    }
    const win = (x, y, z, W = 1.4, H = 1.2) => {
      const lit = on();
      p('plain', box(W + 0.26, H + 0.26, 0.14), trim, x, y, z);
      glass(p, W, H, x, y, z + 0.08, 0, lit);
      p('plain', box(W + 0.5, 0.09, 0.34), '#DDD6C4', x, y - H / 2 - 0.17, z + 0.12);
      p('plain', box(W + 0.56, 0.1, 0.46), '#E6DFCE', x, y + H / 2 + 0.25, z + 0.16);
      if (lit && y < 3) pool(...loc(x, z + 2.4), 7.5);
    };
    /* door, step and porch light */
    p('plain', box(1.36, 2.42, 0.08), trim, dx, 1.62, f + 0.02);
    p('wood', box(1.06, 2.16, 0.12), '#6B4128', dx, 1.56, f + 0.05);
    for (const yy of [1, 2.05]) p('wood', box(0.7, 0.7, 0.04), '#5A3520', dx, yy, f + 0.12);
    p('shiny', new T.SphereGeometry(0.05, 8, 6), '#C9B27A', dx + 0.38, 1.5, f + 0.15);
    p('plain', box(2, 0.16, 1.15), '#B4AD9C', dx, 0.42, f + 0.56);
    if (home) {
      p('lamp', new T.SphereGeometry(0.11, 10, 8), '#FFF1D0', dx - side * 0.9, 2.72, f + 0.16);
      halo(...((q) => [q[0], 2.72, q[1]])(loc(dx - side * 0.9, f + 0.3)));
      pool(...loc(dx, f + 1.6), 8);
    }
    for (const y of two ? [1.92, 4.52] : [1.92]) win(W1, y, fz + 0.02, 1.6, 1.25);
    if (two) win(dx, 4.52, f + 0.02, 1.3, 1.35);
    for (const s of [-1, 1])
      for (const q of [-2.1, 0.5])
        for (const y of two ? [1.92, 4.52] : [1.92]) {
          p('plain', box(0.14, 1.38, 1.38), trim, X + (s * w) / 2, y, back + q);
          glass(p, 1.12, 1.12, X + s * (w / 2 + 0.08), y, back + q, (s * Math.PI) / 2, on());
        }
    if (two) {
      p('plain', box(w * 0.42, 0.16, 1.5), '#E6DFCE', dx, 3.25, f + 0.75);
      for (let i = -3; i <= 3; i++)
        p('shiny', box(0.045, 0.78, 0.045), '#24302B', dx + i * w * 0.066, 3.72, f + 1.42);
      p('shiny', box(w * 0.42, 0.06, 0.07), '#24302B', dx, 4.1, f + 1.42);
      p('plain', box(0.22, 3, 0.22), paint, dx + side * w * 0.19, 1.7, f + 1.36);
    } else {
      p('roof', box(2.4, 0.1, 1.7), roof, dx, 2.98, f + 0.84);
      for (const a of [-1, 1]) p('plain', box(0.16, 2.5, 0.16), trim, dx + a * 1.05, 1.6, f + 1.5);
    }
    /* what gathers around a lived-in house */
    p(
      'plain',
      box(0.84, 0.58, 0.36),
      '#E9E6DC',
      X + side * (w / 2 - 0.8),
      two ? 3.2 : 2.7,
      back - d / 2 - 0.2,
    );
    if (rnd() > 0.45) {
      p(
        'shiny',
        rod(0.55, 0.55, 1.3, 16),
        '#31566A',
        X - side * w * 0.3,
        h + 1.25,
        back - d / 2 - 0.75,
      );
      for (const a of [-0.35, 0.35])
        p(
          'shiny',
          box(0.07, h + 0.65, 0.07),
          '#5E5A4C',
          X - side * w * 0.3 + a,
          (h + 0.65) / 2,
          back - d / 2 - 0.75,
        );
    }
    const gx = -side * 4.35,
      port = !o.mine && rnd() > 0.45;
    p('tar', box(2.6, 0.06, 9.5), '#B9B2A0', gx, 0.19, 3);
    p('plain', box(1.15, 0.05, 3.8), '#C4BCA8', dx, 0.19, f + 2.7);
    if (port) {
      p('plain', box(3.1, 0.14, 5), '#E6DFCE', gx, 2.72, f + 2.6);
      for (const zz of [f + 0.4, f + 4.9])
        p('plain', box(0.16, 2.6, 0.16), trim, gx - side * 1.35, 1.4, zz);
    }
    for (const s of [-1, 1])
      p('plain', wall(0.15, 1.5, 15.2), ['#D9D2BF', worn(1.5)], s * 5.78, 0.85, 0);
    p('plain', wall(11.6, 1.5, 0.15), ['#D9D2BF', worn(1.5)], 0, 0.85, -7.6);
    const a0 = side > 0 ? -3 : -5.7,
      a1 = side > 0 ? 5.7 : 3;
    for (const [x0, x1] of [
      [a0, dx - 0.65],
      [dx + 0.65, a1],
    ]) {
      const L = x1 - x0;
      if (L < 0.4) continue;
      p('plain', wall(L, 0.7, 0.18), [paint, worn(0.7)], (x0 + x1) / 2, 0.5, 7.6);
      p('shiny', box(L, 0.05, 0.05), '#24302B', (x0 + x1) / 2, 1.42, 7.6);
      for (let x = x0 + 0.15; x < x1; x += 0.3)
        p('shiny', box(0.035, 0.62, 0.035), '#24302B', x, 1.12, 7.6);
    }
    for (const x of [a0, dx - 0.65, dx + 0.65, a1]) {
      p('plain', wall(0.3, 1.6, 0.3), [paint, worn(1.6)], x, 0.95, 7.6);
      p('plain', box(0.4, 0.08, 0.4), '#E6DFCE', x, 1.78, 7.6);
    }
    for (let i = 0; i < 5; i++)
      p('shiny', box(0.04, 1.1, 0.04), '#24302B', dx - 0.5 + i * 0.25, 0.86, 7.6);
    /* a sliding gate across the drive, left open at the house we go to */
    const g0 = side > 0 ? -5.7 : 3,
      gw = 2.7;
    if (!o.mine) {
      for (let i = 0; i <= 10; i++)
        p('shiny', box(0.045, 1.3, 0.045), '#24302B', g0 + (i * gw) / 10, 0.92, 7.62);
      for (const yy of [0.32, 1.55])
        p('shiny', box(gw, 0.06, 0.06), '#24302B', g0 + gw / 2, yy, 7.62);
    }
    if (!o.mine && rnd() > 0.3) car(p, gx, between(2.6, 4.4), pick(CAR));
    const L2 = (x, z) => loc(x, z);
    if (o.mine || rnd() > 0.4)
      shrub(...L2(X + side * (w / 2 - 0.3), f + 1), o.mine || rnd() > 0.45);
    if (rnd() > 0.4) shrub(...L2(X - side * 1.6, fz + 0.9), rnd() > 0.6);
    if (rnd() > 0.5) for (let i = 0; i < 4; i++) shrub(...L2(a1 - 0.8 - i * 0.9, 6.9), false, 0.8);
    if (rnd() > 0.5) {
      p('plain', rod(0.2, 0.15, 0.3, 10), '#A0563C', dx + side * 0.95, 0.62, f + 0.9);
      shrub(...L2(dx + side * 0.95, f + 0.9), rnd() > 0.5, 0.45);
    }
    if (!o.bare && rnd() > 0.3)
      (rnd() > 0.55 ? palm : tree)(...loc(side * 4.5, 5.2), between(0.62, 0.86));
    if (rnd() > 0.4) tree(...loc(-side * 4.4, -6), between(0.7, 0.98));
    return { loc, p, gx, dx, f, px, pz, ry };
  }
  /* the ground, the streets and their marks */
  put('grass', box(760, 0.3, 760), '#56704A', 0, -0.1, -5);
  strip('tar', '#55564F', -3.4, 3.4, 120, -53, 0.07);
  for (const s of [-1, 1]) {
    strip('tar', '#55564F', s * 39.2, s * 44.4, 39, -53, 0.07);
    for (const [a, b] of [
      [3.4, 3.75],
      [4.65, 4.8],
    ])
      strip('plain', '#BDB7A6', s * a, s * b, 37, -51, 0.2);
    strip('plain', '#A39D8D', s * 3.7, s * 4.7, 37, -51, 0.18);
  }
  for (const z of [36.4, -50.6])
    for (const [a, b] of [
      [-44.4, -3.4],
      [3.4, 44.4],
    ])
      strip('tar', '#55564F', a, b, z + 2.4, z - 2.4, 0.065);
  for (let z = 57; z > -50; z -= 3.6) strip('plain', '#D8D2C0', -0.07, 0.07, z, z - 1.7, 0.09);
  for (let i = 0; i < 6; i++) strip('plain', '#D8D2C0', -2.9 + i, -2.4 + i, 40, 38, 0.092);
  put('tar', box(300, 0.08, 9), '#55564F', 0, 0.03, 62.5);
  for (let x = -140; x < 140; x += 5) put('plain', box(2.2, 0.02, 0.14), '#D8D2C0', x, 0.08, 62.5);
  /* homes on both sides, with the shared ground in the middle */
  let mine;
  for (const z of [26, 14, -20.5, -32.5, -43.6])
    for (const s of [-1, 1]) {
      await step();
      const me = s > 0 && z === -20.5,
        H = house(
          z,
          s * 12.7,
          me
            ? {
                mine: true,
                two: true,
                wall: '#F4EFE2',
                roof: '#A65B43',
                side: 1,
                w: 6.6,
                gable: false,
                bare: true,
              }
            : { side: pick([-1, 1]), tilt: between(-0.02, 0.02), bare: s < 0 && z < 0 },
        );
      if (me) mine = H;
      house(z, s * 30.2, { side: pick([-1, 1]) });
    }
  for (const s of [-1, 1])
    for (const z of [26, 14, 2, -10, -22, -34, -45]) {
      await step();
      house(z, s * 53.4, { side: pick([-1, 1]) });
    }
  const zone = (z, l) => {
    const [px, pz] = at(z, l),
      ry = face(z, l);
    return {
      p: (m, g, c, x = 0, y = 0, z = 0) => put(m, g, c, x, y, z, ry, px, pz),
      px,
      pz,
      ry,
      loc: (x, z) => [
        px + x * Math.cos(ry) + z * Math.sin(ry),
        pz - x * Math.sin(ry) + z * Math.cos(ry),
      ],
    };
  };
  /* shared ground: a court on the left, the office on the right */
  {
    const q = zone(-3.2, -22),
      p = q.p;
    p('grass', box(21, 0.14, 33), '#6F8A52', 0, 0.1, 0);
    p('tar', box(15, 0.08, 24), '#5F7A66', 0, 0.2, 1);
    p('tar', box(12.6, 0.04, 21.6), '#9C5B42', 0, 0.24, 1);
    const L = (w, d, x, z) => p('plain', box(w, 0.03, d), '#E9E4D4', x, 0.27, z);
    for (const s of [-1, 1]) {
      L(12.6, 0.12, 0, 1 + s * 10.8);
      L(0.12, 21.6, s * 6.3, 1);
      L(3.8, 0.1, 0, 1 + s * 5.6);
      L(0.1, 5.2, -1.9, 1 + s * 8.2);
      L(0.1, 5.2, 1.9, 1 + s * 8.2);
      const a = new T.TorusGeometry(5.2, 0.05, 4, 40, Math.PI);
      a.rotateX(-Math.PI / 2);
      if (s < 0) a.rotateY(Math.PI);
      p('plain', a, '#E9E4D4', 0, 0.27, 1 + s * 9.6);
      p('shiny', rod(0.12, 0.14, 3.6), '#24302B', 0, 1.9, 1 + s * 11.4);
      p('shiny', box(0.1, 0.1, 1.2), '#24302B', 0, 3.6, 1 + s * 10.9);
      p('plain', box(2, 1.3, 0.08), '#F4F4F0', 0, 4, 1 + s * 10.3);
      const r = new T.TorusGeometry(0.27, 0.03, 6, 18);
      r.rotateX(Math.PI / 2);
      p('shiny', r, '#B5573B', 0, 3.55, 1 + s * 9.95);
      for (const e of [-1, 1]) {
        p('shiny', rod(0.1, 0.14, 8.4), '#5E5A4C', e * 8.2, 4.2, 1 + s * 9);
        p('lamp', box(0.9, 0.34, 0.5), '#FFF6DF', e * 7.9, 8.3, 1 + s * 8.8);
        halo(...((v) => [v[0], 8.3, v[1]])(q.loc(e * 7.9, 1 + s * 8.8)));
        pool(...q.loc(e * 4, 1 + s * 6), 20);
      }
    }
    L(12.6, 0.1, 0, 1);
    const c = new T.TorusGeometry(1.8, 0.05, 4, 40);
    c.rotateX(Math.PI / 2);
    p('plain', c, '#E9E4D4', 0, 0.27, 1);
    for (const z of [-9, -3, 4]) {
      p('wood', box(0.5, 0.09, 2), '#8A6A48', 9.2, 0.62, z);
      for (const a of [-0.8, 0.8]) p('plain', box(0.4, 0.4, 0.12), '#8C8672', 9.2, 0.4, z + a);
    }
    for (const [x, z] of [
      [-9.2, -13],
      [-9.2, -5],
      [-9, 4],
      [9, -14],
      [8.9, 14.5],
      [-8.8, 13.8],
    ])
      tree(...q.loc(x, z), between(0.9, 1.2));
    palm(...q.loc(4, 15.3), 0.9);
    palm(...q.loc(-4, 15.4), 1);
  }
  let office;
  {
    const q = zone(-3.2, 22),
      p = q.p;
    office = q;
    p('grass', box(21, 0.14, 33), '#6F8A52', 0, 0.1, 0);
    p('tar', box(19, 0.07, 8.6), '#8E8878', 0, 0.2, 11.2);
    under(15, 9, q.px, q.pz, q.ry, 0, -1.5);
    p('plain', box(15.4, 0.5, 9.4), '#8E897B', 0, 0.35, -1.5);
    p('plain', wall(15, 3.6, 9), ['#F4EFE2', worn(3.6)], 0, 2.3, -1.5);
    p('plain', box(15.04, 0.9, 9.04), '#173B2D', 0, 1, -1.5);
    p('roof', hip(17, 2.7, 14), '#4E6A5A', 0, 4.25, -0.4);
    p('plain', box(17, 0.18, 14), '#E6DFCE', 0, 4.16, -0.4);
    p('plain', box(15.4, 0.16, 2.6), '#B4AD9C', 0, 0.4, 4.2);
    p('plain', box(4, 0.16, 1), '#A8A292', 0, 0.27, 5.8);
    for (let i = 0; i < 6; i++)
      p('plain', box(0.32, 3.8, 0.32), '#F3EEE0', -7.2 + i * 2.88, 2.3, 5.2);
    for (const x of [-5.4, -2.9, 2.9, 5.4]) {
      p('plain', box(1.8, 1.7, 0.12), '#F3EEE0', x, 2.5, 3.02);
      glass(p, 1.55, 1.45, x, 2.5, 3.1, 0, x < 0);
    }
    p('wood', box(2.2, 2.6, 0.12), '#6B4128', 0, 1.8, 3.04);
    for (const a of [-0.5, 0.5]) glass(p, 0.75, 1.7, a, 2, 3.12, 0, true);
    for (const x of [-4.3, 0, 4.3]) {
      p('lamp', box(0.9, 0.08, 0.3), '#FFF1D0', x, 4, 4.2);
      halo(...((v) => [v[0], 3.9, v[1]])(q.loc(x, 4.2)));
    }
    pool(...q.loc(0, 6.5), 20);
    pool(...q.loc(-6, 8), 12);
    pool(...q.loc(6, 8), 12);
    const c = document.createElement('canvas');
    c.width = 1024;
    c.height = 160;
    const x = c.getContext('2d');
    x.fillStyle = '#173B2D';
    x.fillRect(0, 0, 1024, 160);
    x.fillStyle = '#FFF';
    x.font = '600 104px Archivo, Arial, sans-serif';
    x.textAlign = 'center';
    x.textBaseline = 'middle';
    x.fillText('HOA OFFICE', 512, 86);
    const t = new T.CanvasTexture(c);
    t.colorSpace = T.SRGBColorSpace;
    t.anisotropy = 8;
    const m = new T.Mesh(
      new T.BoxGeometry(6.6, 1.03, 0.12),
      new T.MeshStandardMaterial({
        map: t,
        roughness: 0.8,
        emissive: '#fff',
        emissiveMap: t,
        emissiveIntensity: 0.5,
      }),
    );
    const g = new T.Group();
    g.position.set(q.px, 0, q.pz);
    g.rotation.y = q.ry;
    m.position.set(0, 4.75, 6.75);
    g.add(m);
    S.add(g);
    for (const a of [-2, 2]) p('shiny', box(0.08, 0.6, 0.08), '#24302B', a, 4.4, 6.68);
    p('plain', box(3.4, 0.9, 0.9), '#D9D2BF', 5.6, 0.9, 4.4);
    for (let i = 0; i < 4; i++) shrub(...q.loc(4.4 + i * 0.8, 4.4), i % 2, 0.8);
    car(p, -7, 12, '#8C8672');
    car(p, -4, 12, '#E8E8E4');
    car(p, 6.6, 12, '#2C5A6B');
    for (const X of [-8.4, -5.5, -2.6, 5.2, 8])
      p('plain', box(0.09, 0.03, 4.6), '#D8D2C0', X, 0.25, 12);
    for (const [x, z] of [
      [-9, -13],
      [-3, -12.6],
      [4, -13],
      [9.2, -10],
      [9.3, 3.6],
      [-9.3, 3],
    ])
      tree(...q.loc(x, z), between(0.9, 1.25));
    palm(...q.loc(-9.4, 8), 1);
    palm(...q.loc(9.4, 8.4), 1.05);
  }
  /* wall around the village, and what grows outside it */
  const fence = (w, d, x, z, ry) => {
    put('plain', wall(w, 2.3, d), ['#CFC8B4', worn(2.3)], 0, 1.15, 0, ry, x, z);
    put('plain', box(w + 0.1, 0.1, d + 0.1), '#DDD6C4', 0, 2.34, 0, ry, x, z);
  };
  for (const s of [-1, 1]) {
    await step();
    const n = 25;
    for (let i = 0; i < n; i++) {
      const z = mix(43, -53, i / (n - 1)),
        [x, y] = at(z, s * 62.35);
      fence(0.32, 4.3, x, y, Math.atan2(slope(z), 1));
    }
    for (let l = 9; l < 61; l += 4) {
      const [x, y] = at(45, s * l);
      fence(4.2, 0.32, x, y, Math.atan(slope(45)));
    }
    for (let l = 2; l < 62; l += 4) {
      const [x, y] = at(-56, s * l);
      fence(4.2, 0.32, x, y, Math.atan(slope(-56)));
    }
  }
  for (let i = 0; i < (phone ? 22 : 40); i++) {
    await step();
    const l = between(10, 66) * (i % 2 ? 1 : -1),
      [x, z] = at(between(49, 56), l);
    (i % 4 ? tree : palm)(x, z, between(0.85, 1.3));
  }
  for (let i = 0; i < (phone ? 40 : 90); i++) {
    await step();
    const a = rnd() * 6.283,
      r = between(86, 190),
      x = Math.cos(a) * r,
      z = Math.sin(a) * r * 0.9 - 5;
    if (z > 52 && z < 72) continue;
    (i % 5 ? tree : palm)(x, z, between(1, 1.7));
  }
  /* the gate, with a guardhouse and a bar that lifts */
  const gz = 45,
    gb = bend(gz),
    gp = (m, g, c, x, y, z) => put(m, g, c, x, y, z);
  for (const s of [-1, 1]) {
    gp('plain', wall(1.5, 4.6, 1.5), ['#F4EFE2', worn(4.6)], s * 6.4 + gb, 2.4, gz);
    gp('plain', box(1.7, 0.7, 1.7), '#173B2D', s * 6.4 + gb, 0.5, gz);
    gp('roof', hip(2.3, 0.8, 2.3), '#A65B43', s * 6.4 + gb, 4.7, gz);
    gp('lamp', new T.SphereGeometry(0.26, 14, 10), '#FFF6DF', s * 6.4 + gb, 3.7, gz + 0.95);
    halo(s * 6.4 + gb, 3.7, gz + 1.1);
  }
  const gx = gb + 9.6;
  gp('plain', box(4, 0.3, 4), '#8E897B', gx, 0.3, gz - 1);
  gp('plain', wall(3.4, 3, 3.4), ['#F4EFE2', worn(3)], gx, 1.9, gz - 1);
  gp('plain', box(3.44, 0.9, 3.44), '#173B2D', gx, 0.8, gz - 1);
  gp('roof', hip(5, 1.4, 5), '#A65B43', gx, 3.5, gz - 1);
  gp('plain', box(5, 0.16, 5), '#E6DFCE', gx, 3.44, gz - 1);
  glass(gp, 2.2, 1.2, gx - 1.72, 2.3, gz - 1, -Math.PI / 2, true);
  glass(gp, 2.2, 1.2, gx, 2.3, gz + 0.72, 0, true);
  under(3.6, 3.6, gx, gz - 1, 0);
  gp('shiny', box(0.5, 1.2, 0.5), '#C9A64E', gb + 4.6, 0.75, gz + 0.6);
  pool(gb, gz + 3, 22);
  pool(gx - 3, gz + 1, 12);
  /* poles, wires and street lamps along one side */
  const poles = [];
  for (let z = 33; z > -52; z -= 14) {
    const [x, y] = at(z, -5.2);
    put('wood', rod(0.12, 0.17, 8.6), '#4E473A', x, 4.4, y);
    put('wood', box(2, 0.12, 0.14), '#4E473A', x, 7.9, y);
    put('shiny', rod(0.24, 0.24, 0.7, 10), '#8C8672', x + 0.35, 6.9, y);
    poles.push([x, y]);
    const [a, b] = at(z, -3.6);
    put(
      'shiny',
      box(Math.hypot(a - x, b - y), 0.07, 0.07),
      '#5E5A4C',
      0,
      6.2,
      0,
      -Math.atan2(b - y, a - x),
      (x + a) / 2,
      (y + b) / 2,
    );
    put('lamp', box(0.7, 0.12, 0.3), '#FFF6DF', a, 6.12, b);
    halo(a, 6, b);
    pool(...at(z, -1.5), 17);
  }
  for (const z of [26, 12, -2, -36, -48]) {
    const [x, y] = at(z, 5.1),
      [a, b] = at(z, 3.7);
    put('shiny', rod(0.07, 0.1, 6.2), '#5E5A4C', x, 3.1, y);
    put(
      'shiny',
      box(Math.hypot(a - x, b - y), 0.07, 0.07),
      '#5E5A4C',
      0,
      6.2,
      0,
      -Math.atan2(b - y, a - x),
      (x + a) / 2,
      (y + b) / 2,
    );
    put('lamp', box(0.7, 0.12, 0.3), '#FFF6DF', a, 6.12, b);
    halo(a, 6, b);
    pool(...at(z, 1.5), 17);
  }
  for (let i = 0; i < poles.length - 1; i++)
    for (const o of [-0.85, 0, 0.85]) {
      const [x, z] = poles[i],
        [a, b] = poles[i + 1],
        c = new T.CatmullRomCurve3([
          new T.Vector3(x + o, 7.98, z),
          new T.Vector3((x + a) / 2 + o, 7.3, (z + b) / 2),
          new T.Vector3(a + o, 7.98, b),
        ]);
      put('shiny', new T.TubeGeometry(c, 10, 0.025, 4), '#1D2422');
    }
  await flush(S);
  await step();
  const bm = new T.Mesh(mergeGeometries(blots), blot);
  bm.renderOrder = 1;
  S.add(bm);
  /* the parts that move */
  const bar = new T.Group();
  for (let i = 0; i < 9; i++)
    put('shiny', box(0.84, 0.16, 0.12), i % 2 ? '#F4F4F0' : '#A33A1E', -0.5 - i * 0.84, 0, 0);
  await flush(bar);
  bar.position.set(gb + 4.6, 1.35, gz + 0.6);
  S.add(bar);
  const glowT = soft('rgba(255,214,150,1)', 'rgba(255,205,125,0)'),
    ride = new T.Group();
  car((m, g, c, x, y, z) => put(m, g, c, x, y, z), 0, 0, '#C9C2AE', 0, true);
  await flush(ride);
  const beam = new T.Mesh(
    new T.PlaneGeometry(7, 13),
    new T.MeshBasicMaterial({
      map: glowT,
      transparent: true,
      blending: T.AdditiveBlending,
      depthWrite: false,
      opacity: 0.75,
    }),
  );
  beam.rotation.x = -Math.PI / 2;
  beam.position.set(0, 0.14, -8);
  ride.add(beam);
  for (const a of [-0.6, 0.6]) {
    const s = new T.Sprite(
      new T.SpriteMaterial({
        map: glowT,
        blending: T.AdditiveBlending,
        depthWrite: false,
        transparent: true,
      }),
    );
    s.scale.setScalar(1.5);
    s.position.set(a, 0.96, -2.25);
    ride.add(s);
  }
  S.add(ride);
  const lane = [59, 50, 38, 26, 14, 2, -8].map((z) => at(z, 1.7)),
    turn = [mine.loc(mine.gx, 10.6), mine.loc(mine.gx, 7.2), mine.loc(mine.gx, 3.4)],
    road = new T.CatmullRomCurve3(
      [...lane, ...turn].map(([x, z]) => new T.Vector3(x, 0.12, z)),
      false,
      'centripetal',
    );
  /* the way from the gate, as a line of light on the road */
  const way = (() => {
    const n = 260,
      t0 = 0.17,
      v = [],
      ix = [];
    for (let i = 0; i <= n; i++) {
      const t = mix(t0, 1, i / n),
        q = road.getPointAt(t),
        d = road.getTangentAt(Math.min(0.999, t)),
        nx = -d.z * 0.2,
        nz = d.x * 0.2;
      v.push(q.x + nx, 0.17, q.z + nz, q.x - nx, 0.17, q.z - nz);
      if (i) {
        const a = (i - 1) * 2;
        ix.push(a, a + 2, a + 1, a + 1, a + 2, a + 3);
      }
    }
    const g = new T.BufferGeometry();
    g.setAttribute('position', new T.Float32BufferAttribute(v, 3));
    g.setIndex(ix);
    const m = new T.Mesh(
      g,
      new T.MeshBasicMaterial({
        color: '#E3BE62',
        transparent: true,
        opacity: 0.92,
        toneMapped: false,
        depthWrite: false,
        side: T.DoubleSide,
      }),
    );
    m.renderOrder = 3;
    g.setDrawRange(0, 0);
    S.add(m);
    return { g, n: ix.length };
  })();
  /* light: a moon, the sky's own glow, and warm lamps */
  await step();
  const pm = new T.PMREMGenerator(R),
    es = new T.Scene();
  es.background = new T.Color('#2A3B3A');
  for (const [x, y, z, c, r] of [
    [10, 2, 4, '#FFC27A', 2.4],
    [-9, 1, -6, '#FFC27A', 2],
    [0, 12, -10, '#9FC0D8', 5],
    [-4, 1, 10, '#FFDCA8', 1.6],
  ]) {
    const b = new T.Mesh(new T.SphereGeometry(r, 12, 8), new T.MeshBasicMaterial({ color: c }));
    b.position.set(x, y, z);
    es.add(b);
  }
  S.environment = pm.fromScene(es, 0.03).texture;
  S.environmentIntensity = 0.42;
  pm.dispose();
  const sky = new T.HemisphereLight('#7E9BA8', '#2B3B33', 0.9),
    sun = new T.DirectionalLight('#A9C4DA', 1.05);
  sun.position.set(-58, 70, 40);
  sun.castShadow = true;
  sun.shadow.mapSize.setScalar(phone ? 2048 : 4096);
  Object.assign(sun.shadow.camera, {
    left: -92,
    right: 92,
    top: 80,
    bottom: -80,
    near: 1,
    far: 260,
  });
  sun.shadow.bias = -0.0004;
  sun.shadow.normalBias = 0.06;
  sun.shadow.radius = 5;
  S.add(sky, sun);
  R.shadowMap.autoUpdate = false;
  R.shadowMap.needsUpdate = true;
  const glow = new T.MeshBasicMaterial({
    map: soft('rgba(255,200,120,.62)', 'rgba(255,200,120,0)'),
    transparent: true,
    blending: T.AdditiveBlending,
    depthWrite: false,
    opacity: 0,
  });
  pool(...mine.loc(0, 5), 13);
  const pmesh = new T.Mesh(mergeGeometries(pools), glow);
  pmesh.renderOrder = 2;
  S.add(pmesh);
  const hg = new T.BufferGeometry();
  hg.setAttribute('position', new T.Float32BufferAttribute(halos, 3));
  const hm = new T.PointsMaterial({
    map: glowT,
    size: 4.6,
    sizeAttenuation: true,
    transparent: true,
    blending: T.AdditiveBlending,
    depthWrite: false,
    opacity: 0,
    color: '#FFD9A0',
    fog: true,
  });
  S.add(new T.Points(hg, hm));
  const spots = [
    [[gb + 3, 5, gz + 5], 70],
    [[mine.loc(0.5, 6)[0], 3.4, mine.loc(0.5, 6)[1]], 60],
    [[office.loc(0, 8)[0], 3.6, office.loc(0, 8)[1]], 80],
  ].map(([q, i]) => {
    const l = new T.PointLight('#FFC97A', 0, 26, 1.7);
    l.position.set(...q);
    S.add(l);
    return [l, i];
  });
  function dusk(n) {
    const k = smooth(0.35, 0.85, n);
    mat.win.emissiveIntensity = k * 0.95;
    mat.lamp.emissiveIntensity = k * 3;
    glow.opacity = k * 0.6;
    hm.opacity = k * 0.85;
    for (const [l, i] of spots) l.intensity = i * k;
    want = true;
  }
  const cam = new T.PerspectiveCamera(30, 1, 0.5, 900),
    V = (a) => new T.Vector3(...a),
    K = path({ mine, office, gate: [gb, gz], at }),
    pos = new T.CatmullRomCurve3(
      K.map((k) => V(k[0])),
      false,
      'centripetal',
    ),
    aim = new T.CatmullRomCurve3(
      K.map((k) => V(k[1])),
      false,
      'centripetal',
    );
  let p = 0,
    yaw = 0,
    goal = 0,
    want = true,
    seen = false,
    raf = 0,
    W = 1,
    H = 1;
  const e = new T.Vector3(),
    a = new T.Vector3(),
    up = new T.Vector3(0, 1, 0);
  function size() {
    W = canvas.clientWidth;
    H = canvas.clientHeight;
    if (!W || !H) return;
    R.setSize(W, H, false);
    cam.aspect = W / H;
    cam.fov = W < H ? 64 : 32;
    want = true;
  }
  /* the stops are whole numbers of p; the camera slows down at each */
  const pace = (x) => {
    const i = Math.min(K.length - 2, Math.floor(x)),
      t = x - i;
    return (i + t * 0.25 + smooth(0, 1, t) * 0.75) / (K.length - 1);
  };
  function draw() {
    raf = requestAnimationFrame(draw);
    if (!seen) return;
    yaw += (goal - yaw) * 0.09;
    if (Math.abs(goal - yaw) > 0.0004) want = true;
    if (!want) return;
    want = false;
    place();
    R.render(S, cam);
    onframe?.();
  }
  /* puts the camera where it is on its way */
  function place() {
    const t = pace(p),
      n = K.length - 1,
      q = t * n,
      i = Math.min(n - 1, Math.floor(q));
    pos.getPoint(t, e);
    aim.getPoint(t, a);
    if (W < H)
      e.sub(a)
        .multiplyScalar(mix(K[i][3] ?? 1, K[i + 1][3] ?? 1, q - i))
        .add(a);
    e.sub(a).applyAxisAngle(up, yaw).add(a);
    e.y += (K[i][5] ?? 0) * Math.sin(Math.PI * (q - i)) ** 2;
    cam.position.copy(e);
    cam.lookAt(a);
    const h = smooth(14, 90, e.y);
    S.fog.near = mix(60, 230, h);
    S.fog.far = mix(300, 760, h);
    const s = mix(K[i][2] ?? 0, K[i + 1][2] ?? 0, q - i);
    cam.setViewOffset(
      W,
      H,
      W < H ? 0 : -s * W,
      W < H ? H * mix(K[i][4] ?? 0, K[i + 1][4] ?? 0, q - i) : 0,
      W,
      H,
    );
    cam.updateProjectionMatrix();
  }
  /*
   * The graphics chip gets its programs, then each thing by itself, and the shadows last. Only one
   * corner pixel is drawn, on the small canvas from before it has its size: nothing of it shows.
   */
  const warmUp = async () => {
    const things = [];
    S.traverse((o) => {
      if (o.isMesh || o.isPoints || o.isSprite) things.push(o);
    });
    R.setScissor(0, 0, 1, 1);
    R.setScissorTest(true);
    for (const o of things) o.visible = false;
    /* An empty map of shadows, because the programs are made for the kind of map they read. */
    R.render(S, cam);
    /* All programs at once where the device makes them on the side, and otherwise one by one below. */
    if (R.extensions.has('KHR_parallel_shader_compile')) await R.compileAsync(S, cam);
    for (const o of things) {
      await step();
      const { frustumCulled } = o;
      Object.assign(o, { visible: true, frustumCulled: false });
      R.render(S, cam);
      Object.assign(o, { visible: false, frustumCulled });
    }
    for (const o of things) o.visible = true;
    await step();
    R.shadowMap.needsUpdate = true;
    R.render(S, cam);
    R.setScissorTest(false);
  };
  /* How long the device takes for one frame: the best of a few, as the page is busy with more. */
  const frameTime = async () => {
    const gl = R.getContext(),
      pixel = new Uint8Array(4);
    let best = Infinity;
    for (let i = 0; i < 5 && best > FRAME_MS; i++) {
      await new Promise((go) => setTimeout(go));
      signal?.throwIfAborted();
      place();
      const from = performance.now();
      R.render(S, cam);
      /* Reading a pixel waits until the graphics chip is done. */
      gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, pixel);
      best = Math.min(best, performance.now() - from);
      /* So slow that another try would only hold up the page. */
      if (best > FRAME_MS * 4) break;
    }
    return best;
  };
  const ro = new ResizeObserver(size);
  const io = new IntersectionObserver(
    (n) => {
      seen = n[0].isIntersecting;
      want = true;
    },
    { rootMargin: '100px' },
  );
  /* The page asks for all four on each scroll. Only what is new needs a new picture. */
  const asked = {};
  const isNew = (what, value) => {
    if (asked[what] === value) return false;
    asked[what] = value;
    want = true;
    return true;
  };
  const api = {
    set(x) {
      x = Math.max(0, Math.min(K.length - 1, x));
      if (isNew('set', x)) p = x;
    },
    show({ camera, gate, car, way }) {
      api.set(camera);
      api.gate(gate);
      api.ride(car);
      api.line(way);
    },
    dusk,
    gate(o) {
      if (isNew('gate', o)) bar.rotation.z = -o * 1.35;
    },
    ride(t) {
      t = Math.max(0, Math.min(1, t));
      if (!isNew('ride', t)) return;
      const q = road.getPointAt(t),
        d = road.getTangentAt(Math.min(0.999, t));
      ride.position.copy(q);
      ride.rotation.y = Math.atan2(-d.x, -d.z);
    },
    line(q) {
      q = Math.floor((way.n * Math.max(0, Math.min(1, q))) / 6) * 6;
      if (isNew('line', q)) way.g.setDrawRange(0, q);
    },
    turn(d) {
      goal = Math.max(-0.6, Math.min(0.6, goal + d));
      want = true;
    },
    rest() {
      goal = 0;
      want = true;
    },
    stop() {
      cancelAnimationFrame(raf);
      ro.disconnect();
      io.disconnect();
      S.traverse((o) => o.geometry?.dispose());
      for (const k in mat) mat[k].dispose();
      for (const k in tex) tex[k].dispose();
      S.environment?.dispose();
      R.dispose();
    },
  };
  api.dusk(1);
  api.gate(0);
  api.ride(0);
  api.line(0);
  await warmUp();
  signal?.throwIfAborted();
  size();
  if (isMoving && (await frameTime()) > FRAME_MS) {
    api.stop();
    return null;
  }
  ro.observe(canvas);
  io.observe(canvas);
  raf = requestAnimationFrame(draw);
  return api;
}
export const NIGHT_PATH = ({ mine, gate: [gx, gz] }) => {
  const L = (q, x, y, z) => {
    const [a, b] = q.loc(x, z);
    return [a, y, b];
  };
  return [
    [[-34, 128, 112], [2, 0, -6], 0.1, 1.3, 0.12],
    [[gx - 11, 4.6, gz + 26], [gx + 1.5, 2.8, gz - 4], 0.14, 0.92, 0.16, 17],
    [L(mine, 10, 6, 15.6), L(mine, 0.2, 3.1, -1), 0.2, 0.8, 0.16],
  ];
};
