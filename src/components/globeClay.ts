import {
  Color,
  DataTexture,
  ShaderMaterial,
  Vector3,
  Vector4,
  type Texture,
  type Vector3Like,
} from "three";
import type { Bounds } from "@/lib/globe";

const WORLD: Bounds = { west: -180, south: -90, east: 180, north: 90 };

const KEY_WIDE = new Vector3(-0.62, 0.6, 0.5).normalize();
const KEY_CLOSE = new Vector3(-0.8, 0.64, -0.03).normalize();

export type ClayPalette = {
  land: string;
  sea: string;
  page: string;
  key: number;
  fill: number;
  haze: number;
};

const FLAT = new DataTexture(new Uint8Array([128, 128, 255, 255]), 1, 1);
FLAT.needsUpdate = true;

export class ClayLight {
  readonly uniforms = {
    uKeyDir: { value: new Vector3().copy(KEY_WIDE) },
    uKey: { value: 1 },
    uFill: { value: 0.4 },
    uPage: { value: new Color() },
    uHaze: { value: 0 },
    uHorizon: { value: 1 },
  };
  private haze = 0;

  theme({ page, key, fill, haze }: ClayPalette) {
    this.uniforms.uPage.value.set(page);
    this.uniforms.uKey.value = key;
    this.uniforms.uFill.value = fill;
    this.haze = haze;
  }

  follow(camera: Vector3Like, closeness: number) {
    const { x, y, z } = camera;
    this.uniforms.uKeyDir.value.lerpVectors(KEY_WIDE, KEY_CLOSE, closeness).normalize();
    this.uniforms.uHaze.value = this.haze * closeness * closeness;
    this.uniforms.uHorizon.value = Math.sqrt(Math.max(x * x + y * y + z * z - 1, 1e-4));
  }
}

type Layer = "WORLD" | "PATCH" | "OCEAN";

export class Clay {
  readonly material: ShaderMaterial;
  private readonly own = {
    uColor: { value: new Color() },
    uSurface: { value: FLAT as Texture },
    uSurfaceBounds: { value: new Vector4() },
    uPatch: { value: FLAT as Texture },
    uBounds: { value: new Vector4(0, 0, 1, 1) },
    uAmount: { value: 0 },
  };

  constructor(layer: Layer, light: ClayLight, bounds: Bounds = WORLD) {
    setBounds(this.own.uSurfaceBounds.value, bounds);
    this.material = new ShaderMaterial({
      defines: { [layer]: "" },
      uniforms: { ...light.uniforms, ...this.own },
      vertexShader,
      fragmentShader,
      dithering: true,
    });
  }

  tint(color: string) {
    this.own.uColor.value.set(color);
  }

  surface(map: Texture | null) {
    this.own.uSurface.value = map ?? FLAT;
  }

  fade(bounds: Bounds | null, amount: number, map: Texture | null = null) {
    if (bounds) setBounds(this.own.uBounds.value, bounds);
    this.own.uPatch.value = map ?? FLAT;
    this.own.uAmount.value = bounds ? amount : 0;
  }
}

function setBounds(v: Vector4, { west, south, east, north }: Bounds) {
  v.set(west, south, east, north);
}

const vertexShader = /* glsl */ `
  varying vec3 vDir;
  varying vec3 vToEye;

  void main() {
    vDir = position;
    vec4 mv = modelViewMatrix * vec4(position, 1.0);
    vToEye = -mv.xyz;
    gl_Position = projectionMatrix * mv;
  }
`;

const fragmentShader = /* glsl */ `
  #include <common>
  #include <dithering_pars_fragment>

  uniform vec3 uKeyDir;
  uniform float uKey;
  uniform float uFill;
  uniform vec3 uPage;
  uniform float uHaze;
  uniform float uHorizon;
  uniform vec3 uColor;
  uniform sampler2D uSurface;
  uniform vec4 uSurfaceBounds;
  uniform sampler2D uPatch;
  uniform vec4 uBounds;
  uniform float uAmount;
  varying vec3 vDir;
  varying vec3 vToEye;

  float edgeWeight(vec2 p, float from, float to) {
    float m = min(min(p.x - uBounds.x, uBounds.z - p.x), min(p.y - uBounds.y, uBounds.w - p.y));
    return smoothstep(from, to, m);
  }

  float grain() {
    return fract(sin(dot(gl_FragCoord.xy, vec2(12.9898, 78.233))) * 43758.5453);
  }

  vec3 readSurface(sampler2D map, vec4 b, vec2 p, vec2 dx, vec2 dy) {
    vec2 span = b.zw - b.xy;
    return textureGrad(map, (p - b.xy) / span, dx / span, dy / span).rgb;
  }

  void main() {
    vec3 dir = normalize(vDir);
    float lat = asin(clamp(dir.y, -1.0, 1.0));
    float lng = atan(dir.x, dir.z);
    vec2 p = degrees(vec2(lng, lat));
    vec2 dx = dFdx(p);
    vec2 dy = dFdy(p);
    dx.x -= 360.0 * floor(dx.x / 360.0 + 0.5);
    dy.x -= 360.0 * floor(dy.x / 360.0 + 0.5);

    #ifdef PATCH
      if (grain() >= uAmount * edgeWeight(p, 0.0, 1.0)) discard;
    #endif
    #ifdef WORLD
      if (grain() < uAmount * edgeWeight(p, 1.0, 2.0)) discard;
    #endif

    vec3 s = readSurface(uSurface, uSurfaceBounds, p, dx, dy);
    vec3 n = dir;
    #ifdef OCEAN
      float inside = uAmount * edgeWeight(p, 0.0, 1.0);
      if (inside > 0.0) {
        s.b = mix(s.b, readSurface(uPatch, uBounds, p, dx, dy).b, inside);
      }
    #else
      vec2 slope = (s.rg * 255.0 - 128.0) / 127.0;
      vec3 east = vec3(cos(lng), 0.0, -sin(lng));
      vec3 north = vec3(-sin(lat) * sin(lng), cos(lat), -sin(lat) * cos(lng));
      n = east * slope.x + north * slope.y + dir * sqrt(max(1.0 - dot(slope, slope), 0.0025));
    #endif
    n = normalize(mat3(viewMatrix) * n);

    float open = clamp(s.b, 0.0, 1.0);
    float key = uKey * max(dot(n, uKeyDir), 0.0) * mix(0.7, 1.0, open);
    float fill = uFill * mix(0.72, 1.0, 0.5 + 0.5 * n.y) * mix(0.2, 1.0, open);
    vec3 color = uColor * (key + fill);

    float haze = uHaze * smoothstep(0.42, 1.05, length(vToEye) / uHorizon);
    gl_FragColor = vec4(mix(color, uPage, haze), 1.0);

    #include <colorspace_fragment>
    #include <dithering_fragment>
  }
`;
