import { Hourglass } from "./hourglass";

export function EmptyState({
  title,
  description,
  children,
}: {
  title: string;
  description: string;
  children?: React.ReactNode;
}) {
  return (
    <div className="card flex flex-col items-center px-6 py-14 text-center">
      <div className="scene w-[104px] opacity-70">
        <Hourglass id="empty-state" progress={0.34} status="paused" />
      </div>
      <h2 className="display mt-6 text-2xl text-ink">{title}</h2>
      <p className="mt-2 max-w-md text-sm leading-relaxed text-muted">
        {description}
      </p>
      {children && <div className="mt-6 flex flex-wrap justify-center gap-2">{children}</div>}
    </div>
  );
}
