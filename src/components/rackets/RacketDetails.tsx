import type { Racket } from "@/data";

function Uses({ id, title, items }: { id: string; title: string; items: string[] }) {
  return (
    <section aria-labelledby={id}>
      <h2 id={id} className="font-sans font-semibold">
        {title}
      </h2>
      <ul className="mt-3 space-y-2.5 text-sm leading-relaxed text-foreground/80">
        {items.map((item) => (
          <li key={item}>{item}</li>
        ))}
      </ul>
    </section>
  );
}

export default function RacketDetails({ racket }: { racket: Racket }) {
  return (
    <>
      <div className="mt-14 grid gap-10 lg:mt-20 lg:grid-cols-[1fr_1fr_1.4fr] lg:gap-14">
        <Uses id="good-for" title="Good for" items={racket.goodFor} />
        <Uses id="not-for" title="Not ideal for" items={racket.notFor} />
        <section aria-labelledby="specs">
          <h2 id="specs" className="font-sans font-semibold">
            Specifications
          </h2>
          <dl className="mt-3 divide-y divide-foreground/10 border-y border-foreground/10 text-sm">
            {racket.specs.map((s) => (
              <div key={s.label} className="grid grid-cols-[7.5rem_1fr] gap-3 py-2">
                <dt className="text-muted">{s.label}</dt>
                <dd>{s.value}</dd>
              </div>
            ))}
          </dl>
        </section>
      </div>

      <section aria-labelledby="about-model" className="mt-14 max-w-prose text-sm text-muted">
        <h2 id="about-model" className="font-sans font-semibold text-foreground">
          About the model
        </h2>
        <p className="mt-2 leading-relaxed">
          I made it in Blender with Claude Code. {racket.modelNote} Specs and measurements:{" "}
          {racket.sources.map((s, i) => (
            <span key={s.href}>
              {i > 0 && ", "}
              <a
                href={s.href}
                target="_blank"
                rel="noopener noreferrer"
                className="underline underline-offset-4 hover:text-foreground"
              >
                {s.label}
                <span className="sr-only"> (opens in a new tab)</span>
              </a>
            </span>
          ))}
          .
        </p>
      </section>
    </>
  );
}
