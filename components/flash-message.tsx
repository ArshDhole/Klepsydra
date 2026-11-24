import type { Flash } from "@/lib/flash";

export function FlashMessage({ flash }: { flash: Flash | null }) {
  if (!flash) return null;

  return (
    <div
      className={`notice mb-6 ${
        flash.tone === "error"
          ? "notice-error"
          : flash.tone === "ok"
            ? "notice-ok"
            : ""
      }`}
      role={flash.tone === "error" ? "alert" : "status"}
    >
      {flash.message}
    </div>
  );
}
