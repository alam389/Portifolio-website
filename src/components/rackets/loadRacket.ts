import {
  Box3,
  Mesh,
  MeshStandardMaterial,
  SRGBColorSpace,
  TextureLoader,
  type Object3D,
  type Texture,
} from "three";
import { MeshoptDecoder } from "three/examples/jsm/libs/meshopt_decoder.module.js";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import type { Racket, RacketPart } from "@/data";
import type { Bounds3 } from "@/lib/racketView";

const ANISOTROPY = 8;
const GRIP_LIFT = "#1a1a1d";
const PAINTED = { FramePaint: "frame", ShaftPaint: "shaft" } as const;

export type LoadedRacket = {
  scene: Object3D;
  bounds: Bounds3;
  partBounds: Map<RacketPart["id"], Bounds3>;
  dispose: () => void;
};

const plain = ({ min, max }: Box3): Bounds3 => ({ min: min.toArray(), max: max.toArray() });

async function loadMap(url: string, color: boolean) {
  const map = await new TextureLoader().loadAsync(url);
  map.flipY = false;
  map.anisotropy = ANISOTROPY;
  if (color) map.colorSpace = SRGBColorSpace;
  return map;
}

export async function loadRacket(racket: Racket): Promise<LoadedRacket> {
  const base = `/rackets/${racket.id}`;
  const surface = (name: string) =>
    racket.surfaceMaps ? loadMap(`${base}/${name}-surface.webp`, false) : null;
  const [{ scene }, frame, shaft, frameSurface, shaftSurface] = await Promise.all([
    new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).loadAsync(`${base}/model.glb`),
    loadMap(`${base}/frame.webp`, true),
    loadMap(`${base}/shaft.webp`, true),
    surface("frame"),
    surface("shaft"),
  ]);
  const paint = {
    frame: { map: frame, surface: frameSurface },
    shaft: { map: shaft, surface: shaftSurface },
  };

  const meshes: Mesh<Mesh["geometry"], MeshStandardMaterial>[] = [];
  scene.traverse((o) => {
    if (o instanceof Mesh && o.material instanceof MeshStandardMaterial) meshes.push(o);
  });
  for (const { material } of meshes) {
    const part = PAINTED[material.name as keyof typeof PAINTED];
    if (!part) continue;
    material.map = paint[part].map;
    material.roughnessMap = paint[part].surface;
    material.metalnessMap = paint[part].surface;
  }

  for (const name of racket.parts.find((p) => p.id === "grip")?.meshes ?? []) {
    scene.getObjectByName(name)?.traverse((o) => {
      if (o instanceof Mesh && o.material instanceof MeshStandardMaterial) {
        o.material.emissive.set(GRIP_LIFT);
      }
    });
  }

  scene.updateMatrixWorld(true);
  const partBounds = new Map<RacketPart["id"], Bounds3>();
  for (const part of racket.parts) {
    const box = new Box3();
    for (const name of part.meshes) {
      const node = scene.getObjectByName(name);
      if (node) box.expandByObject(node);
    }
    if (!box.isEmpty()) partBounds.set(part.id, plain(box));
  }

  const textures: (Texture | null)[] = [frame, shaft, frameSurface, shaftSurface];
  return {
    scene,
    bounds: plain(new Box3().setFromObject(scene)),
    partBounds,
    dispose: () => {
      for (const m of meshes) {
        m.geometry.dispose();
        m.material.dispose();
      }
      textures.forEach((t) => t?.dispose());
    },
  };
}

export function partOf(racket: Racket, object: Object3D | null) {
  for (let o = object; o; o = o.parent) {
    const name = o.name;
    const part = racket.parts.find((p) => p.meshes.some((m) => m === name));
    if (part) return part.id;
  }
  return null;
}
