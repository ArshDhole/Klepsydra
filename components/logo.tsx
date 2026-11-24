export function Logo({ compact = false }: { compact?: boolean }) {
  return (
    <span className="inline-flex items-center gap-2.5">
      <svg
        viewBox="0 0 32 32"
        className="h-7 w-7 text-forest"
        fill="none"
        aria-hidden="true"
      >
        <path
          d="M8 4.5h16M8 27.5h16M10.5 4.5v3.2c0 3.8 2.7 5.9 5.5 8.3-2.8 2.4-5.5 4.5-5.5 8.3v3.2M21.5 4.5v3.2c0 3.8-2.7 5.9-5.5 8.3 2.8 2.4 5.5 4.5 5.5 8.3v3.2"
          stroke="currentColor"
          strokeWidth="1.25"
          strokeLinecap="round"
        />
        <path d="M12.5 9.2c0 2.1 1.4 3.4 3.5 5 2.1-1.6 3.5-2.9 3.5-5h-7Z" fill="currentColor" opacity=".8" />
        <path d="M13.4 27.5h5.2c-.5-2.6-1.5-4.4-2.6-5.7-1.1 1.3-2.1 3.1-2.6 5.7Z" fill="currentColor" opacity=".45" />
      </svg>
      <span className="flex flex-col leading-none">
        <span className="mono text-[12px] tracking-[0.32em] text-ink">
          KLEPSYDRA
        </span>
        {!compact && (
          <span className="mono mt-1.5 text-[7.5px] tracking-[0.26em] text-muted-2">
            DEAD MAN&apos;S SWITCH
          </span>
        )}
      </span>
    </span>
  );
}
