import { eventIcon } from "@/lib/domain";

const paths: Record<string, React.ReactNode> = {
  check: <path d="M3 8.5l3 3L13 5" />,
  release: (
    <>
      <rect x="3.5" y="7" width="9" height="6.5" rx="1.4" />
      <path d="M5.8 7V5.6a2.6 2.6 0 015.2 0" />
    </>
  ),
  mail: (
    <>
      <rect x="2.5" y="4" width="11" height="8.5" rx="1.4" />
      <path d="M3 4.9l5 3.9 5-3.9" />
    </>
  ),
  people: (
    <>
      <circle cx="6" cy="6" r="2" />
      <path d="M2.8 13c.4-2.1 1.7-3.2 3.2-3.2s2.8 1.1 3.2 3.2" />
      <circle cx="11.2" cy="6.4" r="1.5" />
      <path d="M10.3 9.5c1.5 0 2.6 1 3 2.8" />
    </>
  ),
  pause: <path d="M6 4v8M10 4v8" />,
  pulse: <path d="M2 8h2.4L6 3.8l2.6 8.4L10.2 8H14" />,
  signal: (
    <>
      <circle cx="8" cy="8" r="1.3" fill="currentColor" stroke="none" />
      <path d="M5.5 5.5a3.5 3.5 0 000 5M10.5 5.5a3.5 3.5 0 010 5" />
      <path d="M3.4 3.4a6.5 6.5 0 000 9.2M12.6 3.4a6.5 6.5 0 010 9.2" />
    </>
  ),
  dot: <circle cx="8" cy="8" r="2.1" fill="currentColor" stroke="none" />,
};

export function EventGlyph({ type }: { type: string }) {
  const icon = eventIcon(type);
  return (
    <span
      className="mt-0.5 grid h-8 w-8 shrink-0 place-items-center rounded-full border text-sage-deep"
      style={{
        borderColor: "var(--line)",
        background: "rgba(111, 134, 104, 0.1)",
      }}
      aria-hidden="true"
    >
      <svg
        viewBox="0 0 16 16"
        className="h-[15px] w-[15px]"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.3"
        strokeLinecap="round"
        strokeLinejoin="round"
      >
        {paths[icon] ?? paths.dot}
      </svg>
    </span>
  );
}
