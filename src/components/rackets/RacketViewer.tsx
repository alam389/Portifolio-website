"use client";

import Link from "next/link";
import { useEffect, useEffectEvent, useRef, useState } from "react";
import { rackets, type RacketPart } from "@/data";
import { useReducedMotion } from "../useReducedMotion";
import PartStrip from "./PartStrip";
import RacketDetails from "./RacketDetails";
import RacketPicker from "./RacketPicker";
import type { Look, Zoom } from "./RacketScene";
import RacketStage, { type Status } from "./RacketStage";
import StageTools from "./StageTools";

const START_LOOK: Look = { kind: "start" };
const NO_ZOOM: Zoom = { factor: 1, count: 0 };
const COLUMN = "lg:mx-[calc(50%-min(32.5rem,50vw-4.5rem))]";
const BACK = "text-sm text-foreground/60 transition-colors hover:text-foreground";

export default function RacketViewer({ title, description }: { title: string; description: string }) {
  const reducedMotion = useReducedMotion();
  const root = useRef<HTMLDivElement>(null);
  const [id, setId] = useState<string | null>(null);
  const [last, setLast] = useState<string | null>(null);
  const [look, setLook] = useState<Look>(START_LOOK);
  const [zoom, setZoom] = useState<Zoom>(NO_ZOOM);
  const [spin, setSpin] = useState(false);
  const [showDimensions, setShowDimensions] = useState(false);
  const [statuses, setStatuses] = useState<Record<string, Status>>({});

  const racket = rackets.find((r) => r.id === id) ?? null;
  const part = look.kind === "part" ? look.part : null;

  const show = (next: Look) => {
    setLook(next);
    setSpin(false);
  };
  const choose = (next: string) => {
    setId(next);
    setLast(next);
    setZoom(NO_ZOOM);
  };
  const close = () => {
    setId(null);
    setZoom(NO_ZOOM);
    setShowDimensions(false);
    show(START_LOOK);
  };
  const togglePart = (next: RacketPart["id"]) => {
    setShowDimensions(false);
    show(part === next ? START_LOOK : { kind: "part", part: next });
  };
  const toggleDimensions = () => {
    if (!showDimensions) show({ kind: "side", side: "front" });
    setShowDimensions(!showDimensions);
  };

  const onEscape = useEffectEvent((e: KeyboardEvent) => {
    if (e.key !== "Escape" || !(e.target instanceof Node)) return;
    if (e.target === document.body || root.current?.contains(e.target)) close();
  });

  useEffect(() => {
    if (!id) return;
    const listen = (e: KeyboardEvent) => onEscape(e);
    window.addEventListener("keydown", listen);
    return () => window.removeEventListener("keydown", listen);
  }, [id]);

  return (
    <div ref={root}>
      <div className={`relative ${COLUMN}`}>
        {racket ? (
          <button
            type="button"
            autoFocus
            aria-label="Back to both rackets"
            onClick={close}
            className={`relative block after:absolute after:-inset-x-2 after:-inset-y-3 ${BACK}`}
          >
            ← <span className="sm:hidden">Back</span>
            <span className="hidden sm:inline">Both rackets</span>
          </button>
        ) : (
          <Link href="/interests/active" className={`block w-fit ${BACK}`}>
            ← Active
          </Link>
        )}
        <h1 className="mt-3 text-[min(2.25rem,8.5vw)] leading-tight font-semibold tracking-tight lg:mt-4 lg:text-[3.5rem] lg:leading-none">
          {racket?.name ?? title}
        </h1>
        <p className="mt-1 min-h-12 text-foreground/70 sm:min-h-0 lg:mt-2">
          {racket?.tagline ?? description}
        </p>
        {racket && (
          <div className="absolute -top-3 right-0 lg:top-auto lg:bottom-0">
            <RacketPicker id={racket.id} onChoose={choose} />
          </div>
        )}
      </div>

      <RacketStage
        open={racket}
        last={last}
        look={look}
        zoom={zoom}
        spinning={spin && !reducedMotion}
        showDimensions={showDimensions}
        reducedMotion={reducedMotion}
        statuses={statuses}
        onStatus={(which, status) => setStatuses((s) => ({ ...s, [which]: status }))}
        onOpen={choose}
        onGrab={() => setSpin(false)}
        onPick={(hit) => hit && hit !== part && togglePart(hit)}
      />

      {racket && (
        <div className={COLUMN}>
          <div className={statuses[racket.id] === "failed" ? "invisible" : ""}>
            <StageTools
              side={look.kind === "side" ? look.side : null}
              showDimensions={showDimensions}
              spin={spin}
              canSpin={!reducedMotion}
              onSide={(side) => show({ kind: "side", side })}
              onDimensions={toggleDimensions}
              onZoom={(factor) => setZoom((z) => ({ factor, count: z.count + 1 }))}
              onSpin={() => setSpin(!spin)}
            />
          </div>
          <PartStrip parts={racket.parts} selected={part} onToggle={togglePart} />
          <RacketDetails racket={racket} />
        </div>
      )}
    </div>
  );
}
