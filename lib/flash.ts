export type Flash = {
  tone: "ok" | "error" | "info";
  message: string;
};

type Params = Record<string, string | string[] | undefined>;

export function flashFromParams(params: Params): Flash | null {
  const get = (key: string): string | undefined => {
    const value = params[key];
    return typeof value === "string" ? value : undefined;
  };

  if (get("checked") === "1" || get("done") === "1") {
    return {
      tone: "ok",
      message: "The hourglass is full again. Check-in recorded.",
    };
  }

  if (get("released") === "1") {
    return {
      tone: "error",
      message:
        "The grace period had already ended, so the check-in could not stop the release. The watch was released.",
    };
  }

  if (get("paused") === "1") {
    return { tone: "ok", message: "Watch paused. The sand is held still." };
  }

  if (get("resumed") === "1") {
    return {
      tone: "ok",
      message: "Watch resumed. The sand starts from now.",
    };
  }

  if (get("deleted") === "1") {
    return { tone: "ok", message: "Watch deleted." };
  }

  if (get("created") === "1") {
    return {
      tone: "ok",
      message:
        "Watch created. Add at least one recipient so it has somewhere to send.",
    };
  }

  if (get("cleared") === "1") {
    return { tone: "ok", message: "The local outbox was cleared." };
  }

  const rotated = get("rotated");
  if (rotated === "heartbeat") {
    return {
      tone: "ok",
      message:
        "Heartbeat token rotated. Every old check-in link and API call stopped working.",
    };
  }
  if (rotated === "webhook") {
    return {
      tone: "ok",
      message:
        "Webhook secret rotated. Update your receiver before the next delivery.",
    };
  }

  const error = get("error");
  if (error === "confirmation") {
    return {
      tone: "error",
      message: "The name did not match, so nothing was deleted.",
    };
  }
  if (error === "delete") {
    return { tone: "error", message: "The watch could not be deleted." };
  }
  if (error === "recipient-delete") {
    return { tone: "error", message: "The recipient could not be removed." };
  }
  if (error === "missing") {
    return { tone: "error", message: "The request was missing a watch id." };
  }

  const state = get("state");
  if (state === "paused") {
    return {
      tone: "error",
      message:
        "This watch is paused. Resume it from the dashboard before checking in.",
    };
  }
  if (state === "triggered" || state === "released") {
    return {
      tone: "error",
      message: "This watch has already been released.",
    };
  }
  if (state === "not_found") {
    return { tone: "error", message: "That check-in link is not valid." };
  }

  return null;
}
