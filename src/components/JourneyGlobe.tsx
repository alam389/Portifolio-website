"use client";

import { Canvas, useFrame, useThree } from "@react-three/fiber";
import { useEffect, useMemo, useRef, useState } from "react";
import {
  BufferGeometry,
  Float32BufferAttribute,
  Line,
  LineDashedMaterial,
  Mesh,
  RepeatWrapping,
  ShaderMaterial,
  TextureLoader,
  Vector3,
  type PerspectiveCamera,
  type Texture,
} from "three";
import { MeshoptDecoder } from "three/examples/jsm/libs/meshopt_decoder.module.js";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import type { JourneyStop } from "@/data";
import { FlightPath, WIDE, regionPatches } from "@/lib/flightPath";
import {
  EARTH_RADIUS_M,
  slerp,
  toVec3,
  type GlobeManifest,
  type Region,
} from "@/lib/globe";
import { Clay, ClayLight } from "./globeClay";
import { useTheme } from "./useTheme";

const FOV = 40;
const ARC_SEGMENTS = 96;

const LAND_HEIGHT = 0.0011;
const EXAGGERATION = 9;
const PALETTE = {
  dark: {
    land: "#a5a29e",
    sea: "#383736",
    page: "#0a0a0a",
    arc: "#ffffff",
    key: 1.05,
    fill: 0.38,
    haze: 0.6,
  },
  light: {
    land: "#f6f4f0",
    sea: "#c9c6c1",
    page: "#fafafa",
    arc: "#262626",
    key: 0.78,
    fill: 0.42,
    haze: 0.6,
  },
} as const;
const ANISOTROPY = 8;

type Props = {
  stops: JourneyStop[];
  getProgress: () => number;
  reducedMotion: boolean;
};

function setUniform(material: ShaderMaterial, name: string, value: number) {
  material.uniforms[name].value = value;
}

class View {
  lat = 0;
  lng = 0;
  closeness = 0;
  hole: Region | null = null;
  holeFade = 0;

  look(lat: number, lng: number, closeness: number) {
    this.lat = lat;
    this.lng = lng;
    this.closeness = closeness;
  }

  hideUnder(region: Region, fade: number) {
    this.hole = region;
    this.holeFade = fade;
  }

  showAll() {
    this.hole = null;
    this.holeFade = 0;
  }
}

class Patches {
  readonly ready = new Set<string>();
  readonly fades = new Map<string, number>();
  private readonly maps = new Map<string, Texture>();

  add(id: string, map: Texture) {
    this.maps.set(id, map);
    this.ready.add(id);
  }

  remove(id: string) {
    this.ready.delete(id);
    this.maps.delete(id);
  }

  map(id: string | undefined) {
    return (id && this.maps.get(id)) || null;
  }
}

export default function JourneyGlobe(props: Props) {
  return (
    <Canvas
      flat
      camera={{ fov: FOV, near: 0.005, far: 20, position: [0, 0, WIDE] }}
      dpr={[1, 1.75]}
      gl={{ antialias: true, alpha: true }}
    >
      <Scene {...props} />
    </Canvas>
  );
}

function Scene({ stops, getProgress, reducedMotion }: Props) {
  const [manifest, setManifest] = useState<GlobeManifest | null>(null);
  const view = useMemo(() => new View(), []);
  const patches = useMemo(() => new Patches(), []);
  const light = useMemo(() => new ClayLight(), []);
  const theme = useTheme();
  const path = useMemo(() => new FlightPath(stops), [stops]);

  useEffect(() => light.theme(PALETTE[theme]), [light, theme]);

  useEffect(() => {
    let cancelled = false;
    fetch("/globe/manifest.json")
      .then((r) => r.json() as Promise<GlobeManifest>)
      .then((m) => !cancelled && setManifest(m))
      .catch(() => {
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const dirs = useMemo(
    () => stops.map((s) => toVec3(s.lat, s.lng)),
    [stops],
  );
  const surface = useMemo(
    () =>
      stops.map(
        (s) =>
          1 +
          LAND_HEIGHT +
          0.0005 +
          ((manifest?.stopElevation[s.id] ?? 0) * EXAGGERATION) / EARTH_RADIUS_M,
      ),
    [stops, manifest],
  );

  return (
    <>
      <CameraRig path={path} getProgress={getProgress} view={view} light={light} />
      <World view={view} light={light} patches={patches} />
      {manifest && (
        <RegionPatches
          regions={manifest.regions}
          view={view}
          light={light}
          patches={patches}
        />
      )}
      <Arcs dirs={dirs} surface={surface} path={path} getProgress={getProgress} />
      <Pins
        dirs={dirs}
        surface={surface}
        path={path}
        getProgress={getProgress}
        reducedMotion={reducedMotion}
      />
    </>
  );
}

function CameraRig({
  path,
  getProgress,
  view,
  light,
}: {
  path: FlightPath;
  getProgress: () => number;
  view: View;
  light: ClayLight;
}) {
  const camera = useThree((s) => s.camera) as PerspectiveCamera;
  const tmp = useMemo(
    () => ({ dir: new Vector3(), south: new Vector3() }),
    [],
  );

  useFrame(() => {
    const { lat, lng, distance, closeness, tilt } = path.camera(getProgress());
    toVec3(lat, lng, 1, tmp.dir);

    const alt = distance - 1;
    tmp.south.set(0, -1, 0).addScaledVector(tmp.dir, tmp.dir.y).normalize();
    camera.position
      .copy(tmp.dir)
      .multiplyScalar(1 + alt * Math.cos(tilt))
      .addScaledVector(tmp.south, alt * Math.sin(tilt));
    camera.lookAt(tmp.dir);

    view.look(lat, lng, closeness);
    light.follow(camera.position, closeness);
  });

  return null;
}

type Shape = { geometry: BufferGeometry; map: Texture };

async function loadShape(id: string): Promise<Shape> {
  const [{ scene }, map] = await Promise.all([
    new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).loadAsync(`/globe/clay/${id}.glb`),
    new TextureLoader().loadAsync(`/globe/clay/${id}-surface.webp`),
  ]);
  const mesh = scene.getObjectByProperty("isMesh", true) as Mesh | undefined;
  if (!mesh) throw new Error(`No mesh in ${id}.glb`);
  mesh.updateWorldMatrix(true, false);
  map.anisotropy = ANISOTROPY;
  if (id === "world") map.wrapS = RepeatWrapping;
  return { geometry: mesh.geometry.applyMatrix4(mesh.matrixWorld), map };
}

function useShape(id: string) {
  const gl = useThree((s) => s.gl);
  const [shape, setShape] = useState<Shape | null>(null);

  useEffect(() => {
    let cancelled = false;
    loadShape(id)
      .then((loaded) => {
        if (cancelled) return;
        gl.initTexture(loaded.map);
        setShape(loaded);
      })
      .catch(() => {
      });
    return () => {
      cancelled = true;
    };
  }, [gl, id]);

  useEffect(
    () => () => {
      shape?.geometry.dispose();
      shape?.map.dispose();
    },
    [shape],
  );

  return shape;
}

function useClay(clay: Clay, color: string, map: Texture | null) {
  useEffect(() => clay.tint(color), [clay, color]);
  useEffect(() => clay.surface(map), [clay, map]);
  useEffect(() => () => clay.material.dispose(), [clay]);
}

function World({
  view,
  light,
  patches,
}: {
  view: View;
  light: ClayLight;
  patches: Patches;
}) {
  const shape = useShape("world");
  const theme = useTheme();
  const land = useMemo(() => new Clay("WORLD", light), [light]);
  const ocean = useMemo(() => new Clay("OCEAN", light), [light]);
  useClay(land, PALETTE[theme].land, shape?.map ?? null);
  useClay(ocean, PALETTE[theme].sea, shape?.map ?? null);

  useFrame(() => {
    land.fade(view.hole, view.holeFade);
    ocean.fade(view.hole, view.holeFade, patches.map(view.hole?.id));
  });

  return (
    <>
      <mesh material={ocean.material}>
        <icosahedronGeometry args={[1, 64]} />
      </mesh>
      {shape && <mesh geometry={shape.geometry} material={land.material} />}
    </>
  );
}

function RegionPatches({
  regions,
  view,
  light,
  patches,
}: {
  regions: Region[];
  view: View;
  light: ClayLight;
  patches: Patches;
}) {
  const [wanted, setWanted] = useState<string[]>([]);

  useFrame(() => {
    const { near, fades, hole } = regionPatches(regions, patches.ready, view);
    for (const id of near) {
      if (!wanted.includes(id)) setWanted((w) => (w.includes(id) ? w : [...w, id]));
    }
    for (const [id, fade] of fades) patches.fades.set(id, fade);
    if (hole) view.hideUnder(hole.region, hole.fade);
    else view.showAll();
  });

  return (
    <>
      {regions
        .filter((r) => wanted.includes(r.id))
        .map((r) => (
          <RegionPatch key={r.id} region={r} light={light} patches={patches} />
        ))}
    </>
  );
}

function RegionPatch({
  region,
  light,
  patches,
}: {
  region: Region;
  light: ClayLight;
  patches: Patches;
}) {
  const shape = useShape(region.id);
  const theme = useTheme();
  const clay = useMemo(() => new Clay("PATCH", light, region), [light, region]);
  const mesh = useRef<Mesh>(null);
  useClay(clay, PALETTE[theme].land, shape?.map ?? null);

  useEffect(() => {
    if (!shape) return;
    patches.add(region.id, shape.map);
    return () => patches.remove(region.id);
  }, [shape, patches, region.id]);

  useFrame(() => {
    const fade = patches.fades.get(region.id) ?? 0;
    clay.fade(region, fade);
    mesh.current?.layers.set(fade > 0 ? 0 : 1);
  });

  if (!shape) return null;
  return <mesh ref={mesh} geometry={shape.geometry} material={clay.material} />;
}

function Arcs({
  dirs,
  surface,
  path,
  getProgress,
}: {
  dirs: Vector3[];
  surface: number[];
  path: FlightPath;
  getProgress: () => number;
}) {
  const color = PALETTE[useTheme()].arc;
  const arcs = useMemo(() => {
    const material = new LineDashedMaterial({
      color,
      dashSize: 0.008,
      gapSize: 0.006,
      transparent: true,
      opacity: 0.9,
    });
    return dirs.slice(0, -1).map((a, i) => {
      const b = dirs[i + 1];
      const angle = a.angleTo(b);
      if (angle < 0.005) return null;
      const lift = Math.min(0.3, angle * 0.25);
      const pts: number[] = [];
      const v = new Vector3();
      for (let s = 0; s <= ARC_SEGMENTS; s++) {
        const u = s / ARC_SEGMENTS;
        const base = surface[i] + (surface[i + 1] - surface[i]) * u;
        slerp(a, b, u, v).multiplyScalar(base + lift * Math.sin(Math.PI * u));
        pts.push(v.x, v.y, v.z);
      }
      const g = new BufferGeometry();
      g.setAttribute("position", new Float32BufferAttribute(pts, 3));
      g.setDrawRange(0, 0);
      const line = new Line(g, material);
      line.computeLineDistances();
      return { index: i, line };
    });
  }, [dirs, surface, color]);

  useEffect(
    () => () => {
      arcs.forEach((arc) => arc?.line.geometry.dispose());
      (arcs.find(Boolean)?.line.material as LineDashedMaterial | undefined)?.dispose();
    },
    [arcs],
  );

  useFrame(() => {
    const p = getProgress();
    for (const arc of arcs) {
      if (!arc) continue;
      const t = path.arcDrawn(arc.index, p);
      arc.line.geometry.setDrawRange(0, t === 0 ? 0 : Math.ceil(t * ARC_SEGMENTS) + 1);
    }
  });

  return (
    <>
      {arcs.map((arc) => arc && <primitive key={arc.index} object={arc.line} />)}
    </>
  );
}

function Pins({
  dirs,
  surface,
  path,
  getProgress,
  reducedMotion,
}: {
  dirs: Vector3[];
  surface: number[];
  path: FlightPath;
  getProgress: () => number;
  reducedMotion: boolean;
}) {
  const dpr = useThree((s) => s.viewport.dpr);

  const geometry = useMemo(() => {
    const g = new BufferGeometry();
    const pos: number[] = [];
    const idx: number[] = [];
    dirs.forEach((d, i) => {
      const r = surface[i] + 0.001;
      pos.push(d.x * r, d.y * r, d.z * r);
      idx.push(i);
    });
    g.setAttribute("position", new Float32BufferAttribute(pos, 3));
    g.setAttribute("aIndex", new Float32BufferAttribute(idx, 1));
    return g;
  }, [dirs, surface]);

  const material = useMemo(
    () =>
      new ShaderMaterial({
        uniforms: {
          uActive: { value: -1 },
          uTime: { value: 0 },
          uPx: { value: 72 },
        },
        vertexShader: /* glsl */ `
          attribute float aIndex;
          uniform float uActive;
          uniform float uPx;
          varying float vState;
          void main() {
            float d = aIndex - uActive;
            vState = abs(d) < 0.5 ? 2.0 : (d < 0.0 ? 1.0 : 0.0);
            gl_PointSize = uPx;
            gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
          }
        `,
        fragmentShader: /* glsl */ `
          uniform float uTime;
          varying float vState;
          void main() {
            float r = length(gl_PointCoord - 0.5);
            bool isActive = vState > 1.5;
            float coreR = isActive ? 0.07 : 0.045;
            float core = 1.0 - smoothstep(coreR, coreR + 0.02, r);
            float outline = 1.0 - smoothstep(coreR + 0.02, coreR + 0.05, r);
            float glow = exp(-r * (isActive ? 6.0 : 11.0))
              * (isActive ? 0.9 : vState > 0.5 ? 0.45 : 0.0)
              * (1.0 - smoothstep(0.32, 0.5, r));
            float bright = vState > 0.5 ? 1.0 : 0.55;

            vec3 color = vec3(0.0);
            float a = outline * 0.7;
            color = mix(color, vec3(1.0), glow);
            a = max(a, glow);
            color = mix(color, vec3(bright), core);
            a = max(a, core);

            if (isActive) {
              float t = fract(uTime * 0.5);
              float ringR = coreR + 0.04 + 0.32 * t;
              float ring = (1.0 - smoothstep(0.0, 0.02, abs(r - ringR))) * (1.0 - t);
              color = mix(color, vec3(1.0), ring);
              a = max(a, ring * 0.9);
            }
            if (a < 0.01) discard;
            gl_FragColor = vec4(color, a);
          }
        `,
        transparent: true,
        depthWrite: false,
      }),
    [],
  );

  useEffect(() => {
    setUniform(material, "uPx", 72 * dpr);
  }, [material, dpr]);

  useEffect(() => () => geometry.dispose(), [geometry]);
  useEffect(() => () => material.dispose(), [material]);

  useFrame(({ clock }) => {
    setUniform(material, "uActive", path.activeStop(getProgress()));
    setUniform(material, "uTime", reducedMotion ? 0.35 : clock.elapsedTime);
  });

  return <points geometry={geometry} material={material} renderOrder={2} />;
}
