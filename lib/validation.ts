import { z } from "zod";
import { isTimeZone, parseDuration } from "./domain";

export const MIN_INTERVAL_SECONDS = 60 * 60;
export const MAX_INTERVAL_SECONDS = 365 * 24 * 60 * 60;
export const MIN_GRACE_SECONDS = 5 * 60;
export const MAX_GRACE_SECONDS = 30 * 24 * 60 * 60;

export const passphraseSchema = z
  .string()
  .min(12, "Use at least 12 characters.")
  .max(200, "Keep the passphrase under 200 characters.");

export function durationsFromInput(
  intervalValue: number,
  intervalUnit: string,
  graceValue: number,
  graceUnit: string,
): { intervalSeconds: number; graceSeconds: number } {
  return {
    intervalSeconds: Math.round(
      parseDuration(intervalValue, intervalUnit) / 1000,
    ),
    graceSeconds: Math.round(parseDuration(graceValue, graceUnit) / 1000),
  };
}

function durationProblem(intervalSeconds: number, graceSeconds: number) {
  if (
    !Number.isFinite(intervalSeconds) ||
    intervalSeconds < MIN_INTERVAL_SECONDS ||
    intervalSeconds > MAX_INTERVAL_SECONDS
  ) {
    return "The check-in interval must be between 1 hour and 365 days.";
  }
  if (
    !Number.isFinite(graceSeconds) ||
    graceSeconds < MIN_GRACE_SECONDS ||
    graceSeconds > MAX_GRACE_SECONDS
  ) {
    return "The grace period must be between 5 minutes and 30 days.";
  }
  return null;
}

const switchTimingFields = {
  intervalValue: z.coerce.number().int().min(1).max(8760),
  intervalUnit: z.enum(["hours", "days"]),
  graceValue: z.coerce.number().int().min(1).max(43200),
  graceUnit: z.enum(["minutes", "hours", "days"]),
};

export const setupSchema = z
  .object({
    name: z.string().trim().min(1, "Your name is required.").max(80),
    email: z.email("Enter a valid email address."),
    passphrase: passphraseSchema,
    confirm: z.string(),
    timezone: z.string().refine(isTimeZone, "Choose a valid timezone."),
    switchName: z
      .string()
      .trim()
      .min(1, "Give your first watch a name.")
      .max(80),
    ...switchTimingFields,
  })
  .superRefine((data, ctx) => {
    if (data.passphrase !== data.confirm) {
      ctx.addIssue({
        code: "custom",
        path: ["confirm"],
        message: "The passphrases do not match.",
      });
    }
    const { intervalSeconds, graceSeconds } = durationsFromInput(
      data.intervalValue,
      data.intervalUnit,
      data.graceValue,
      data.graceUnit,
    );
    const problem = durationProblem(intervalSeconds, graceSeconds);
    if (problem) {
      ctx.addIssue({ code: "custom", path: ["intervalValue"], message: problem });
    }
  });

export const loginSchema = z.object({
  passphrase: z.string().min(1, "Enter your passphrase.").max(200),
});

export const switchSchema = z
  .object({
    name: z.string().trim().min(1, "Give this watch a name.").max(80),
    description: z.string().trim().max(500).optional().default(""),
    ...switchTimingFields,
    webhookUrl: z
      .string()
      .trim()
      .max(2048)
      .optional()
      .default("")
      .refine(
        (value) => value === "" || isHttpUrl(value),
        "Enter a valid http(s) webhook URL.",
      ),
  })
  .superRefine((data, ctx) => {
    const { intervalSeconds, graceSeconds } = durationsFromInput(
      data.intervalValue,
      data.intervalUnit,
      data.graceValue,
      data.graceUnit,
    );
    const problem = durationProblem(intervalSeconds, graceSeconds);
    if (problem) {
      ctx.addIssue({ code: "custom", path: ["intervalValue"], message: problem });
    }
  });

export const releaseSchema = z.object({
  message: z
    .string()
    .max(20_000, "Keep the release message under 20,000 characters.")
    .optional()
    .default(""),
});

export const recipientSchema = z.object({
  name: z.string().trim().min(1, "Recipient name is required.").max(80),
  email: z.email("Enter a valid email address."),
  message: z
    .string()
    .trim()
    .min(1, "Write the message this person should receive.")
    .max(20_000, "Keep the message under 20,000 characters."),
});

export const identitySchema = z.object({
  name: z.string().trim().min(1, "Your name is required.").max(80),
  email: z.email("Enter a valid email address."),
  timezone: z.string().refine(isTimeZone, "Choose a valid timezone."),
});

export const channelKinds = [
  "discord",
  "slack",
  "telegram",
  "whatsapp",
  "instagram",
  "bridge",
] as const;

const channelText = (max: number) =>
  z.string().trim().max(max).optional().default("");

export const channelSchema = z
  .object({
    kind: z.enum(channelKinds),
    label: channelText(80),
    notifyOnOverdue: z.preprocess(
      (value) => value === "on" || value === "true" || value === true,
      z.boolean(),
    ),
    url: channelText(2048),
    secret: channelText(500),
    botToken: channelText(500),
    chatId: channelText(200),
    accessToken: channelText(2000),
    phoneNumberId: channelText(100),
    to: channelText(40),
    igUserId: channelText(100),
    recipientId: channelText(100),
  })
  .superRefine((data, ctx) => {
    const missing = (field: string, message: string) => {
      ctx.addIssue({ code: "custom", path: [field], message });
    };

    if (
      data.kind === "discord" ||
      data.kind === "slack" ||
      data.kind === "bridge"
    ) {
      if (!isHttpUrl(data.url)) {
        missing("url", "Enter a valid http(s) webhook URL.");
      }
      if (data.kind === "bridge" && data.secret.length < 8) {
        missing("secret", "Use a signing secret of at least 8 characters.");
      }
    }

    if (data.kind === "telegram") {
      if (!data.botToken) missing("botToken", "A bot token is required.");
      if (!data.chatId) missing("chatId", "A chat id is required.");
    }

    if (data.kind === "whatsapp") {
      if (!data.accessToken) {
        missing("accessToken", "A Cloud API access token is required.");
      }
      if (!data.phoneNumberId) {
        missing("phoneNumberId", "A phone number id is required.");
      }
      const digits = data.to.replace(/\D/g, "");
      if (digits.length < 7 || digits.length > 15) {
        missing("to", "Enter a phone number in international format.");
      }
    }

    if (data.kind === "instagram") {
      if (!data.accessToken) {
        missing("accessToken", "A Messaging API access token is required.");
      }
      if (!data.igUserId) missing("igUserId", "An Instagram user id is required.");
      if (!data.recipientId) {
        missing("recipientId", "An Instagram recipient id is required.");
      }
    }
  });

export type ChannelInput = z.infer<typeof channelSchema>;

export const smtpSchema = z
  .object({
    host: z.string().trim().max(255).optional().default(""),
    port: z.coerce.number().int().min(1).max(65535),
    secure: z.preprocess(
      (value) => value === "true" || value === "on" || value === true,
      z.boolean(),
    ),
    user: z.string().trim().max(255).optional().default(""),
    pass: z.string().max(500).optional().default(""),
    from: z
      .string()
      .trim()
      .max(255)
      .optional()
      .default("")
      .refine(
        (value) => value === "" || z.email().safeParse(value).success,
        "Enter a valid From address.",
      ),
  })
  .superRefine((data, ctx) => {
    if (data.host !== "" && data.from === "") {
      ctx.addIssue({
        code: "custom",
        path: ["from"],
        message: "A From address is required when SMTP is configured.",
      });
    }
  });

export const monitoringSchema = z.object({
  siteUrl: z
    .string()
    .trim()
    .min(1, "The public site URL is required.")
    .max(2048)
    .refine(isHttpUrl, "Enter a valid http(s) URL."),
  watchdogUrl: z
    .string()
    .trim()
    .max(2048)
    .optional()
    .default("")
    .refine(
      (value) => value === "" || isHttpUrl(value),
      "Enter a valid http(s) URL.",
    ),
});

export const passphraseChangeSchema = z
  .object({
    current: z.string().min(1, "Enter your current passphrase."),
    next: passphraseSchema,
    confirm: z.string(),
  })
  .superRefine((data, ctx) => {
    if (data.next !== data.confirm) {
      ctx.addIssue({
        code: "custom",
        path: ["confirm"],
        message: "The new passphrases do not match.",
      });
    }
    if (data.next === data.current) {
      ctx.addIssue({
        code: "custom",
        path: ["next"],
        message: "Choose a passphrase you have not used before.",
      });
    }
  });

export function isHttpUrl(value: string): boolean {
  try {
    const url = new URL(value);
    return url.protocol === "http:" || url.protocol === "https:";
  } catch {
    return false;
  }
}

export function formToObject(formData: FormData): Record<string, string> {
  const object: Record<string, string> = {};
  for (const [key, value] of formData.entries()) {
    if (typeof value === "string") object[key] = value;
  }
  return object;
}

export function firstError(error: z.ZodError): string {
  return error.issues[0]?.message ?? "That input does not look right.";
}

export type FormState = {
  error?: string;
  ok?: string;
};

export const emptyFormState: FormState = {};
