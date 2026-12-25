"use client";

import { Canvas, useFrame, useThree } from "@react-three/fiber";
import { useEffect, useEffectEvent, useMemo, useRef, useState, type RefObject } from "react";
import {
  BufferGeometry,
  Float32BufferAttribute,
  NeutralToneMapping,
  PMREMGenerator,
  Vector3,
  type Group,
  type Object3D,
  type PerspectiveCamera,
  type Texture,
} from "three";
import { RoomEnvironment } from "three/examples/jsm/environments/RoomEnvironment.js";
import { rackets, type Racket, type RacketPart } from "@/data";
import {
  FOV,
  START,
  dimensionLines,
  frameShot,
  labelOffset,
  liesDown,
  partDirection,
  showroomShot,
  showroomSpacing,
  sideDirection,
  withDimensions,
  type Side,
} from "@/lib/racketView";
import { useTheme } from "../useTheme";
import { CameraRig } from "./cameraRig";
import { loadRacket, partOf, type LoadedRacket } from "./loadRacket";

export type Look =
  | { kind: "start" }
  | { kind: "side"; side: Side }
  | { kind: "part"; part: RacketPart["id"] };

export type Zoom = { factor: number; count: number };

type Props = {
  open: Racket | null;
  hovered: string | null;
  look: Look;
  zoom: Zoom;
  spinning: boolean;
  showDimensions: boolean;
  reducedMotion: boolean;
  labels: RefObject<HTMLUListElement | null>;
  onGrab: () => void;
  onPick: (part: RacketPart["id"] | null) => void;
  onReady: (id: string) => void;
  onError: (id: string) => void;
};

const EASE = 5;
const AWAY = 1.4;
const REST_YAW = 0.55;
const ENTRY_YAW = 1.5;
const LINE = { dark: "#d4d4d4", light: "#404040" } as const;

export default function RacketScene(props: Props) {
  return (
    <Canvas
      frameloop="demand"
      camera={{ fov: FOV, near: 0.01, far: 12, position: [0, 0.3375, 1.7] }}
      dpr={[1, 2]}
      gl={{ antialias: true, alpha: true, toneMapping: NeutralToneMapping }}
    >
      <Studio />
      <Showroom {...props} />
    </Canvas>
  );
}

function Studio() {
  const gl = useThree((s) => s.gl);
  const invalidate = useThree((s) => s.invalidate);
  const [room, setRoom] = useState<Texture | null>(null);

  useEffect(() => {
    const generator = new PMREMGenerator(gl);
    const target = generator.fromScene(new RoomEnvironment(), 0.03);
    generator.dispose();
    const id = requestAnimationFrame(() => {
      setRoom(target.texture);
      invalidate();
    });
    return () => {
      cancelAnimationFrame(id);
      target.dispose();
    };
  }, [gl, invalidate]);

  return (
    <>
      {room && <primitive attach="environment" object={room} />}
      <directionalLight position={[-1.5, 1.6, 2]} intensity={1.6} />
      <directionalLight position={[1.8, 0.8, -1.6]} intensity={1.4} />
    </>
  );
}

function Showroom({
  open,
  hovered,
  look,
  zoom,
  spinning,
  showDimensions,
  reducedMotion,
  labels,
  onGrab,
  onPick,
  onReady,
  onError,
}: Props) {
  const camera = useThree((s) => s.camera) as PerspectiveCamera;
  const element = useThree((s) => s.gl.domElement);
  const invalidate = useThree((s) => s.invalidate);
  const aspect = useThree((s) => s.size.width / s.size.height);
  const [models, setModels] = useState<Record<string, LoadedRacket>>({});
  const rig = useRef<CameraRig | null>(null);
  const placed = useRef(false);
  const loaded = open ? models[open.id] : undefined;

  const grab = useEffectEvent(onGrab);
  const tap = useEffectEvent((hit: Object3D | null) => {
    if (open) onPick(partOf(open, hit));
  });

  useEffect(() => {
    const created = new CameraRig(camera, element, {
      onMove: () => invalidate(),
      onGrab: () => grab(),
      onTap: (hit) => tap(hit),
    });
    rig.current = created;
    return () => {
      created.dispose();
      rig.current = null;
    };
  }, [camera, element, invalidate]);

  useEffect(() => {
    const instant = reducedMotion || !placed.current;
    rig.current?.enable(!!loaded);
    if (!open) {
      rig.current?.fly(showroomShot(), false, instant);
      placed.current = true;
      return;
    }
    if (!loaded) return;
    rig.current?.watch(loaded.scene);
    const part = look.kind === "part" ? look.part : null;
    const lying = liesDown(aspect);
    const whole = showDimensions
      ? withDimensions(loaded.bounds, open.dimensions, lying)
      : loaded.bounds;
    const box = (part && loaded.partBounds.get(part)) || whole;
    const direction = part
      ? partDirection(part)
      : look.kind === "side"
        ? sideDirection(look.side)
        : START;
    rig.current?.fly(frameShot(box, direction, aspect), lying, instant);
  }, [open, loaded, look, showDimensions, aspect, reducedMotion]);

  useEffect(() => {
    if (zoom.count > 0) rig.current?.zoom(zoom.factor);
  }, [zoom]);

  useEffect(() => rig.current?.spin(spinning && !!loaded), [spinning, loaded]);

  useFrame((_, dt) => rig.current?.step(Math.min(dt, 0.05)));

  return (
    <>
      {rackets.map((racket, i) => (
        <Stand
          key={racket.id}
          racket={racket}
          side={i === 0 ? -1 : 1}
          place={!open ? "shown" : open.id === racket.id ? "open" : "away"}
          facing={hovered === racket.id}
          spacing={showroomSpacing(aspect)}
          reducedMotion={reducedMotion}
          onLoad={(model) => {
            setModels((m) => ({ ...m, [racket.id]: model }));
            onReady(racket.id);
          }}
          onError={() => onError(racket.id)}
        />
      ))}
      {showDimensions && open && loaded && <Dimensions racket={open} labels={labels} />}
    </>
  );
}

type StandProps = {
  racket: Racket;
  side: -1 | 1;
  place: "shown" | "open" | "away";
  facing: boolean;
  spacing: number;
  reducedMotion: boolean;
  onLoad: (model: LoadedRacket) => void;
  onError: () => void;
};

function Stand({
  racket,
  side,
  place,
  facing,
  spacing,
  reducedMotion,
  onLoad,
  onError,
}: StandProps) {
  const invalidate = useThree((s) => s.invalidate);
  const group = useRef<Group>(null);
  const [model, setModel] = useState<LoadedRacket | null>(null);
  const load = useEffectEvent(onLoad);
  const fail = useEffectEvent(onError);

  const x = place === "open" ? 0 : side * (place === "away" ? AWAY : spacing);
  const yaw = place === "open" || facing ? 0 : -side * REST_YAW;

  useEffect(() => {
    let cancelled = false;
    let mine: LoadedRacket | null = null;
    loadRacket(racket).then(
      (r) => {
        if (cancelled) return r.dispose();
        mine = r;
        setModel(r);
        load(r);
      },
      () => {
        if (!cancelled) fail();
      },
    );
    return () => {
      cancelled = true;
      mine?.dispose();
    };
  }, [racket]);

  useEffect(() => invalidate(), [invalidate, model, x, yaw]);

  useFrame((_, dt) => {
    const g = group.current;
    if (!g) return;
    const dx = x - g.position.x;
    const turn = yaw - g.rotation.y;
    const settled = Math.abs(dx) < 0.0005 && Math.abs(turn) < 0.001;
    const t = settled || reducedMotion ? 1 : 1 - Math.exp(-EASE * Math.min(dt, 0.05));
    g.position.x += dx * t;
    g.rotation.y += turn * t;
    g.visible = place !== "away" || t < 1;
    if (t < 1) invalidate();
  });

  if (!model) return null;
  return (
    <group ref={group} position-x={side * spacing} rotation-y={-side * ENTRY_YAW}>
      <primitive object={model.scene} dispose={null} />
    </group>
  );
}

function Dimensions({ racket, labels }: Pick<Props, "labels"> & { racket: Racket }) {
  const theme = useTheme();
  const invalidate = useThree((s) => s.invalidate);
  const point = useMemo(() => new Vector3(), []);
  const geometry = useMemo(() => {
    const g = new BufferGeometry();
    g.setAttribute("position", new Float32BufferAttribute(dimensionLines(racket.dimensions), 3));
    return g;
  }, [racket]);

  useEffect(() => () => geometry.dispose(), [geometry]);
  useEffect(() => invalidate(), [invalidate, racket, theme]);

  useFrame(({ camera, size }) => {
    const lying = liesDown(size.width / size.height);
    racket.dimensions.forEach((dimension, i) => {
      const { from, to } = dimension;
      const label = labels.current?.children[i];
      if (!(label instanceof HTMLElement)) return;
      point.set((from[0] + to[0]) / 2000, (from[1] + to[1]) / 2000, 0).project(camera);
      const x = ((point.x + 1) / 2) * size.width;
      const y = ((1 - point.y) / 2) * size.height;
      label.style.transform = `translate(${x}px, ${y}px) ${labelOffset(dimension, lying)}`;
      label.style.visibility = "visible";
    });
  });

  return (
    <lineSegments geometry={geometry}>
      <lineBasicMaterial color={LINE[theme]} toneMapped={false} />
    </lineSegments>
  );
}
