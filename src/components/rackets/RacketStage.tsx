"use client";

import dynamic from "next/dynamic";
import Image from "next/image";
import { useRef, useState } from "react";
import { rackets, type Racket, type RacketPart } from "@/data";
import { SHOWROOM_WIDTH_RATIO } from "@/lib/racketView";
import type { Look, Zoom } from "./RacketScene";

const RacketScene = dynamic(() => import("./RacketScene"), { ssr: false });

export type Status = "loading" | "ready" | "failed";

type Props = {
  open: Racket | null;
  last: string | null;
  look: Look;
  zoom: Zoom;
  spinning: boolean;
  showDimensions: boolean;
  reducedMotion: boolean;
  statuses: Record<string, Status>;
  onStatus: (id: string, status: Status) => void;
  onOpen: (id: string) => void;
  onGrab: () => void;
  onPick: (part: RacketPart["id"] | null) => void;
};

function Poster({ racket }: { racket: Racket }) {
  return (
    <span className="absolute inset-0 grid place-items-center">
      <Image
        src={racket.poster.src}
        alt={racket.poster.alt}
        fill
        sizes="(min-width: 640px) 640px, 100vw"
        className="object-contain"
      />
      <span role="status" className="relative rounded-md bg-surface px-3 py-2 text-sm">
        The 3D model didn&apos;t load. Here&apos;s a picture instead.
      </span>
    </span>
  );
}

function Loading() {
  return (
    <span
      role="status"
      className="pointer-events-none absolute inset-0 grid place-items-center font-mono text-xs text-foreground/70"
    >
      Loading model…
    </span>
  );
}

export default function RacketStage({
  open,
  last,
  statuses,
  showDimensions,
  onStatus,
  onOpen,
  ...scene
}: Props) {
  const labels = useRef<HTMLUListElement>(null);
  const [hovered, setHovered] = useState<string | null>(null);
  const status = open ? (statuses[open.id] ?? "loading") : null;

  const pick = (id: string) => {
    setHovered(null);
    onOpen(id);
  };

  return (
    <div
      data-pet-ignore
      className="relative -mx-6 select-none [--stage:clamp(20rem,100svh-21rem,34rem)] md:mx-[calc(50%-50vw+3rem)] lg:[--stage:clamp(20rem,100svh-23rem,44rem)]"
    >
      <div
        role={open ? "img" : undefined}
        aria-hidden={!open}
        aria-label={open ? `3D model of the ${open.name}. Drag to turn it; the buttons below do the same.` : undefined}
        className={`h-(--stage) ${status === "failed" ? "invisible" : ""} ${open ? "cursor-grab active:cursor-grabbing" : ""}`}
      >
        <RacketScene
          {...scene}
          open={open}
          hovered={hovered}
          showDimensions={showDimensions}
          labels={labels}
          onReady={(id) => onStatus(id, "ready")}
          onError={(id) => onStatus(id, "failed")}
        />
      </div>

      {open && status === "failed" && <Poster racket={open} />}
      {open && status === "loading" && <Loading />}
      {open && showDimensions && status === "ready" && (
        <ul
          ref={labels}
          key={open.id}
          aria-label="Dimensions"
          className="pointer-events-none absolute inset-0"
        >
          {open.dimensions.map((d) => (
            <li
              key={d.label}
              className="invisible absolute top-0 left-0 rounded bg-surface/90 px-1.5 py-0.5 font-mono text-[11px] leading-snug whitespace-nowrap"
            >
              <span className="block text-muted">{d.label}</span> {d.value}
            </li>
          ))}
        </ul>
      )}

      {!open && (
        <div
          role="group"
          aria-label="Rackets"
          style={{ width: `min(100%, calc(var(--stage) * ${SHOWROOM_WIDTH_RATIO}))` }}
          className="relative mx-auto -mt-(--stage) grid grid-cols-2"
        >
          {rackets.map((r) => (
            <button
              key={r.id}
              type="button"
              autoFocus={r.id === last}
              onClick={() => pick(r.id)}
              onPointerEnter={(e) => e.pointerType === "mouse" && setHovered(r.id)}
              onPointerLeave={() => setHovered(null)}
              onFocus={() => setHovered(r.id)}
              onBlur={() => setHovered(null)}
              className="group flex flex-col items-center rounded-xl px-3 pb-4 text-center"
            >
              <span className="relative block h-(--stage) w-full">
                {(statuses[r.id] ?? "loading") === "loading" && <Loading />}
                {statuses[r.id] === "failed" && <Poster racket={r} />}
              </span>
              <span className="mt-3 font-display text-xl font-semibold tracking-tight sm:text-2xl">
                {r.name.replace(/^Yonex /, "")}
              </span>
              <span className="mt-1 hidden max-w-64 text-sm text-pretty text-muted sm:block">{r.tagline}</span>
              <span className="mt-1.5 text-sm text-foreground/80 underline decoration-foreground/30 underline-offset-4 transition-colors group-hover:decoration-foreground sm:mt-2.5">
                Look closer
              </span>
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
