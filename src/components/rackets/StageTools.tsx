import { Minus, Pause, Play, Plus, Ruler } from "lucide-react";
import type { ReactNode } from "react";
import type { Side } from "@/lib/racketView";

const SIDES: { id: Side; label: string }[] = [
  { id: "front", label: "Front" },
  { id: "side", label: "Side" },
  { id: "back", label: "Back" },
];
const ZOOM_STEP = 0.7;

type ToolProps = {
  label?: string;
  pressed?: boolean;
  onClick: () => void;
  children: ReactNode;
};

function Tool({ label, pressed, onClick, children }: ToolProps) {
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      aria-pressed={pressed}
      onClick={onClick}
      className="flex h-11 min-w-11 items-center justify-center rounded-md px-2 text-xs text-foreground/70 transition-colors hover:bg-foreground/10 hover:text-foreground aria-pressed:bg-foreground/15 aria-pressed:text-foreground"
    >
      {children}
    </button>
  );
}

type Props = {
  side: Side | null;
  showDimensions: boolean;
  spin: boolean;
  canSpin: boolean;
  onSide: (side: Side) => void;
  onDimensions: () => void;
  onZoom: (factor: number) => void;
  onSpin: () => void;
};

export default function StageTools({
  side,
  showDimensions,
  spin,
  canSpin,
  onSide,
  onDimensions,
  onZoom,
  onSpin,
}: Props) {
  return (
    <div role="group" aria-label="View" className="mt-1 flex flex-wrap justify-center">
      {SIDES.map((s) => (
        <Tool key={s.id} pressed={side === s.id} onClick={() => onSide(s.id)}>
          {s.label}
        </Tool>
      ))}
      <Tool label="Dimensions" pressed={showDimensions} onClick={onDimensions}>
        <Ruler size={16} aria-hidden />
      </Tool>
      <Tool label="Zoom in" onClick={() => onZoom(ZOOM_STEP)}>
        <Plus size={16} aria-hidden />
      </Tool>
      <Tool label="Zoom out" onClick={() => onZoom(1 / ZOOM_STEP)}>
        <Minus size={16} aria-hidden />
      </Tool>
      {canSpin && (
        <Tool label={spin ? "Stop turning" : "Turn slowly"} onClick={onSpin}>
          {spin ? <Pause size={16} aria-hidden /> : <Play size={16} aria-hidden />}
        </Tool>
      )}
    </div>
  );
}
