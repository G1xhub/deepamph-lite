// Full-screen shader sky: day/night gradient (matching the original's color
// timeline), twinkling stars, orbiting sun/moon and three parallax mountain
// layers. One quad, one draw call, resolution-independent.

import * as THREE from 'three';

const SKY_VERT = /* glsl */`
varying vec2 vUv;
void main() {
  vUv = uv;
  gl_Position = vec4(position.xy, 0.999, 1.0);
}
`;

const SKY_FRAG = /* glsl */`
precision highp float;
uniform float time;      // 0..1440 world minutes
uniform float dayF;      // 0.05..1
uniform float camX;      // camera center in tile units (parallax)
uniform float viewW;     // viewport width in tiles
uniform float viewH;     // viewport height in tiles
varying vec2 vUv;

float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }

void main() {
  float t = time;

  // ---- gradient top/bottom colors (ported timeline) ----
  vec3 top, bot;
  float starOp;
  if (t >= 420.0 && t < 980.0) {
    top = vec3(0.0, 100.0, 200.0) / 255.0;
    bot = vec3(135.0, 206.0, 235.0) / 255.0;
    starOp = 0.0;
  } else if (t >= 300.0 && t < 420.0) {
    float p = (t - 300.0) / 120.0;
    top = vec3(50.0 + p * 50.0, 20.0 + p * 150.0, 100.0 + p * 155.0) / 255.0;
    bot = vec3(100.0 + p * 155.0, 50.0 + p * 205.0, 50.0 + p * 205.0) / 255.0;
    starOp = 1.0 - p;
  } else if (t >= 980.0 && t < 1100.0) {
    float p = (t - 980.0) / 120.0;
    top = vec3(100.0 - p * 50.0, 170.0 - p * 150.0, 255.0 - p * 155.0) / 255.0;
    bot = vec3(255.0, 255.0 - p * 100.0, 255.0 - p * 200.0) / 255.0;
    starOp = p;
  } else {
    top = vec3(5.0, 5.0, 20.0) / 255.0;
    bot = vec3(15.0, 15.0, 40.0) / 255.0;
    starOp = 1.0;
  }

  vec3 col = mix(bot, top, pow(vUv.y, 0.8));

  // ---- stars ----
  if (starOp > 0.01) {
    vec2 sp = vUv * vec2(110.0, 62.0);
    vec2 cell = floor(sp);
    float h = hash(cell);
    if (h > 0.982) {
      vec2 c = vec2(hash(cell + 7.3), hash(cell + 3.1));
      float d = length(fract(sp) - c);
      float tw = 0.6 + 0.4 * sin(t * 40.0 + h * 90.0);
      float s = smoothstep(0.28, 0.0, d) * tw * starOp;
      col += vec3(s) * (vUv.y > 0.35 ? 1.0 : vUv.y / 0.35);
    }
  }

  // ---- sun / moon ----
  float ang = ((t - 360.0) / 1440.0) * 6.28318530718;
  vec2 sunPos = vec2(0.5 + cos(ang) * 0.45, 0.8 + sin(ang) * 0.6);
  bool isSun = t > 300.0 && t < 1000.0;
  vec2 d = (vUv - sunPos) * vec2(viewW / viewH, 1.0);
  float dist = length(d);
  if (isSun) {
    col += vec3(1.0, 0.82, 0.3) * smoothstep(0.055, 0.05, dist);
    col += vec3(1.0, 0.7, 0.2) * 0.35 * smoothstep(0.16, 0.05, dist);
  } else {
    col += vec3(0.95, 0.96, 1.0) * smoothstep(0.035, 0.03, dist);
    col += vec3(0.7, 0.75, 0.9) * 0.25 * smoothstep(0.12, 0.03, dist);
  }

  // ---- mountains (3 parallax layers, far to near) ----
  float xWorld = camX + (vUv.x - 0.5) * viewW;
  float nightDim = mix(0.35, 1.0, dayF);

  // far — tall white peaks (rise from the bottom of the screen)
  {
    float h1 = 12.5 + (sin(xWorld * 0.032) + sin(xWorld * 0.08) * 0.5) * 9.4;
    float mTop = clamp(h1 / viewH, 0.0, 1.0);
    if (vUv.y < mTop) {
      vec3 mc = mix(vec3(0.176, 0.212, 0.549), vec3(0.4, 0.42, 0.85), dayF);
      col = mix(col, mc * nightDim, 0.9);
      // snow caps
      float snowLine = (12.5 + 9.4 * 0.5) / viewH;
      if (vUv.y > mTop - 0.06 - 0.02 * sin(xWorld * 0.16) && mTop > snowLine) {
        col = mix(col, vec3(0.9, 0.93, 1.0) * mix(0.5, 1.0, dayF), 0.8);
      }
    }
  }
  // mid — rolling hills
  {
    float h1 = 6.25 + (sin(xWorld * 0.08) + sin(xWorld * 0.2) * 0.5) * 3.1;
    float mTop = clamp(h1 / viewH, 0.0, 1.0);
    if (vUv.y < mTop) {
      vec3 mc = mix(vec3(0.106, 0.369, 0.125), vec3(0.18, 0.49, 0.196), dayF);
      col = mix(col, mc * nightDim, 0.92);
    }
  }
  // near — dark silhouette
  {
    float h1 = 3.1 + (sin(xWorld * 0.16) + sin(xWorld * 0.4) * 0.5) * 1.9;
    float mTop = clamp(h1 / viewH, 0.0, 1.0);
    if (vUv.y < mTop) {
      vec3 mc = mix(vec3(0.0, 0.30, 0.25), vec3(0.26, 0.63, 0.28), dayF);
      col = mix(col, mc * nightDim, 0.94);
    }
  }

  gl_FragColor = vec4(col, 1.0);
}
`;

export class Sky {
  mesh: THREE.Mesh;
  private mat: THREE.ShaderMaterial;

  constructor(scene: THREE.Scene) {
    this.mat = new THREE.ShaderMaterial({
      uniforms: {
        time: { value: 400 },
        dayF: { value: 1 },
        camX: { value: 0 },
        viewW: { value: 100 },
        viewH: { value: 60 },
      },
      vertexShader: SKY_VERT,
      fragmentShader: SKY_FRAG,
      depthTest: false,
      depthWrite: false,
    });
    this.mesh = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), this.mat);
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = -1000;
    scene.add(this.mesh);
  }

  update(time: number, dayF: number, camX: number, viewW: number, viewH: number): void {
    const u = this.mat.uniforms;
    u.time.value = time;
    u.dayF.value = dayF;
    u.camX.value = camX;
    u.viewW.value = viewW;
    u.viewH.value = viewH;
  }
}
