import { rackets } from "@/data";

type Props = { id: string; onChoose: (id: string) => void };

export default function RacketPicker({ id, onChoose }: Props) {
  return (
    <div role="group" aria-label="Racket" className="flex shrink-0 gap-5 lg:gap-7">
      {rackets.map((r) => (
        <button
          key={r.id}
          type="button"
          aria-pressed={r.id === id}
          onClick={() => onChoose(r.id)}
          className="h-11 border-b border-transparent text-sm text-muted transition-colors hover:text-foreground aria-pressed:border-foreground aria-pressed:text-foreground"
        >
          {r.name.replace(/^Yonex /, "")}
        </button>
      ))}
    </div>
  );
}
