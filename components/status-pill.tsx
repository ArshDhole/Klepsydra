import type { SwitchStatus } from "@/lib/types";
import { statusLabel } from "@/lib/domain";

const styles: Record<SwitchStatus, string> = {
  watching: "pill-watching",
  overdue: "pill-overdue",
  triggered: "pill-triggered",
  paused: "pill-paused",
};

export function StatusPill({ status }: { status: SwitchStatus }) {
  return (
    <span className={`pill ${styles[status]}`}>
      <span className="dot" />
      {statusLabel(status)}
    </span>
  );
}
