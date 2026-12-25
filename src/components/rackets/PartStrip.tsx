import type { RacketPart } from "@/data";

type Props = {
  parts: RacketPart[];
  selected: RacketPart["id"] | null;
  onToggle: (part: RacketPart["id"]) => void;
};

export default function PartStrip({ parts, selected, onToggle }: Props) {
  return (
    <section aria-label="Parts and materials" className="mt-2">
      <div role="group" aria-label="Part" className="grid grid-cols-5 border-t border-foreground/15">
        {parts.map((p) => (
          <button
            key={p.id}
            type="button"
            aria-pressed={selected === p.id}
            onClick={() => onToggle(p.id)}
            className="-mt-px h-12 border-t border-transparent text-sm text-muted transition-colors hover:text-foreground aria-pressed:border-foreground aria-pressed:text-foreground lg:text-base"
          >
            {p.name}
          </button>
        ))}
      </div>
      <div aria-live="polite" className="mt-2 grid max-w-2xl lg:mx-auto lg:text-center">
        <p className={`col-start-1 row-start-1 text-sm text-muted ${selected ? "invisible" : ""}`}>
          Pick a part here, or tap it on the racket.
        </p>
        {parts.map((p) => (
          <div
            key={p.id}
            className={`col-start-1 row-start-1 text-sm ${selected === p.id ? "" : "invisible"}`}
          >
            <p className="font-mono text-xs text-muted">{p.material}</p>
            <p className="mt-1.5 leading-relaxed text-pretty text-foreground/80">{p.role}</p>
          </div>
        ))}
      </div>
    </section>
  );
}
