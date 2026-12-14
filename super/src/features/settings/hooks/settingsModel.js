/**
 * Pure helpers for the platform-settings form (no React, no network).
 *
 * The API model (SuperSetting) is a nested document. The form keeps a "draft"
 * copy of it, compares the draft with the last saved copy ("baseline") and
 * sends ONLY the changed fields as a partial PATCH, which is exactly what
 * PATCH /super-admin/settings expects.
 *
 * Paths are dot strings: "security.passwordPolicy.minLength".
 */

export const SECTION_KEYS = [
  "general",
  "security",
  "maintenance",
  "onboarding",
  "subscription",
  "billing",
  "payments",
  "notifications",
  "limits",
  "dataRetention",
  "legal",
];

export const SECTION_TITLES = {
  general: "General",
  security: "Security",
  maintenance: "Maintenance",
  onboarding: "Onboarding",
  subscription: "Subscription",
  billing: "Billing",
  payments: "Payments",
  notifications: "Notifications",
  limits: "Limits",
  dataRetention: "Data retention",
  legal: "Legal",
};

// <input type="datetime-local"> values: empty string <-> null on the server.
const DATE_PATHS = new Set(["maintenance.startsAt", "maintenance.endsAt"]);
// Empty string is sent as null for these.
const NULLABLE_PATHS = new Set([...DATE_PATHS, "onboarding.defaultPlanId"]);

/* ------------------------------------------------------------------ */
/* Path helpers                                                        */
/* ------------------------------------------------------------------ */

const isObject = (v) => v !== null && typeof v === "object" && !Array.isArray(v);

export function getIn(obj, path) {
  return path.split(".").reduce((acc, key) => (acc == null ? undefined : acc[key]), obj);
}

/** Immutable set: returns a copy of `obj` with `path` set to `value`. */
export function setIn(obj, path, value) {
  const [head, ...rest] = path.split(".");
  const next = { ...(obj ?? {}) };
  next[head] = rest.length ? setIn(next[head], rest.join("."), value) : value;
  return next;
}

/** { a: { b: 1 } } -> { "a.b": 1 }. Arrays are leaves. */
export function flatten(obj, prefix = "", out = {}) {
  for (const [key, value] of Object.entries(obj ?? {})) {
    const path = prefix ? `${prefix}.${key}` : key;
    if (isObject(value) && Object.keys(value).length > 0) flatten(value, path, out);
    else out[path] = value;
  }
  return out;
}

/* ------------------------------------------------------------------ */
/* Date helpers                                                        */
/* ------------------------------------------------------------------ */

const pad = (n) => String(n).padStart(2, "0");

/** ISO string -> "YYYY-MM-DDTHH:mm" in the browser's time zone. */
export function toLocalInput(iso) {
  if (!iso) return "";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

/** "YYYY-MM-DDTHH:mm" (local) -> ISO string, or null when empty/invalid. */
export function fromLocalInput(local) {
  if (!local) return null;
  const d = new Date(local);
  return Number.isNaN(d.getTime()) ? null : d.toISOString();
}

/* ------------------------------------------------------------------ */
/* Draft <-> server                                                    */
/* ------------------------------------------------------------------ */

/** Keep only the editable sections and convert values into form shape. */
export function toDraft(settings) {
  const draft = {};
  for (const section of SECTION_KEYS) {
    draft[section] = JSON.parse(JSON.stringify(settings?.[section] ?? {}));
  }
  for (const path of DATE_PATHS) {
    draft.maintenance ??= {};
    const [section, field] = path.split(".");
    draft[section][field] = toLocalInput(draft[section][field]);
  }
  if (draft.onboarding.defaultPlanId == null) draft.onboarding.defaultPlanId = "";
  // The server never sends the SMTP password, only passSet (BUG-014). The field starts empty
  // ("keep the saved one"); clearPass is a form-only switch that is sent as pass: null.
  draft.notifications ??= {};
  draft.notifications.smtp = { ...(draft.notifications.smtp ?? {}), pass: "", clearPass: false };
  return draft;
}

// Treat undefined / null / "" as the same "empty" so untouched optional
// fields never count as changes.
const normalize = (v) => {
  if (v === undefined || v === null) return "";
  return Array.isArray(v) ? JSON.stringify(v) : v;
};

/** Paths whose value differs between baseline and draft. */
export function diffDraft(baseline, draft) {
  const a = flatten(baseline);
  const b = flatten(draft);
  const paths = new Set([...Object.keys(a), ...Object.keys(b)]);
  return [...paths].filter((p) => normalize(a[p]) !== normalize(b[p]));
}

const SMTP_CLEAR_PASS = "notifications.smtp.clearPass";
const SMTP_PASS_SET = "notifications.smtp.passSet";

/** Convert one draft value into what the API stores. */
function toServerValue(path, value) {
  if (DATE_PATHS.has(path)) return fromLocalInput(value);
  if (NULLABLE_PATHS.has(path) && value === "") return null;
  if (typeof value === "string") return value.trim();
  return value;
}

/** Nested partial update containing only `paths`: { security: { pinLength: 6 } }. */
export function buildPatch(draft, paths) {
  let patch = {};
  for (const path of paths) {
    if (path === SMTP_CLEAR_PASS || path === SMTP_PASS_SET) continue;
    patch = setIn(patch, path, toServerValue(path, getIn(draft, path)));
  }
  // "Remove saved password" wins over a typed one.
  if (getIn(draft, SMTP_CLEAR_PASS) === true) {
    patch = setIn(patch, "notifications.smtp.pass", null);
  }
  return patch;
}

/** Number of changed fields per section: { general: 2, security: 1 }. */
export function countBySection(paths) {
  const counts = {};
  for (const path of paths) {
    const section = path.split(".")[0];
    counts[section] = (counts[section] ?? 0) + 1;
  }
  return counts;
}

/* ------------------------------------------------------------------ */
/* Validation                                                          */
/* ------------------------------------------------------------------ */
// The API only checks a few enums, so range/format checks live here.

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const IPV4 = /^(25[0-5]|2[0-4]\d|1?\d?\d)(\.(25[0-5]|2[0-4]\d|1?\d?\d)){3}$/;
const IPV6 = /^[0-9a-fA-F:]+$/;
const MIME = /^[\w.+-]+\/[\w.+*-]+$/;

export const isEmail = (v) => EMAIL.test(v);
export const isMime = (v) => MIME.test(v);

export function isIpOrCidr(value) {
  const [ip, mask, extra] = value.split("/");
  if (extra !== undefined) return false;
  const v4 = IPV4.test(ip);
  const v6 = !v4 && ip.includes(":") && IPV6.test(ip);
  if (!v4 && !v6) return false;
  if (mask === undefined) return true;
  const n = Number(mask);
  return /^\d+$/.test(mask) && n >= 0 && n <= (v4 ? 32 : 128);
}

function isUrl(v) {
  try {
    const u = new URL(v);
    return u.protocol === "http:" || u.protocol === "https:";
  } catch {
    return false;
  }
}

function isTimeZone(v) {
  try {
    new Intl.DateTimeFormat("en", { timeZone: v });
    return true;
  } catch {
    return false;
  }
}

const empty = (v) => v === "" || v === undefined || v === null;

const required = (label) => (v) => (String(v ?? "").trim() ? null : `${label} is required.`);

const optional = (check, message) => (v) => (empty(v) || check(String(v).trim()) ? null : message);

function intIn(min, max, label) {
  return (v) => {
    if (typeof v !== "number" || !Number.isFinite(v)) return `${label} must be a number.`;
    if (!Number.isInteger(v)) return `${label} must be a whole number.`;
    if (v < min || v > max) return `${label} must be between ${min} and ${max}.`;
    return null;
  };
}

function numIn(min, max, label) {
  return (v) => {
    if (typeof v !== "number" || !Number.isFinite(v)) return `${label} must be a number.`;
    if (v < min || v > max) return `${label} must be between ${min} and ${max}.`;
    return null;
  };
}

function eachItem(check, message) {
  return (list) => {
    const bad = (list ?? []).find((item) => !check(item));
    return bad === undefined ? null : `${message}: "${bad}"`;
  };
}

const url = optional(isUrl, "Enter a full URL starting with https://");
const email = optional(isEmail, "Enter a valid email address.");

const RULES = {
  "general.platformName": required("Platform name"),
  "general.qrCreditText": (v) => (String(v ?? "").trim().length > 60 ? "Keep the credit to 60 characters or fewer." : null),
  "general.logoUrl": url,
  "general.faviconUrl": url,
  "general.websiteUrl": url,
  "general.supportEmail": email,
  "general.supportPhone": optional((v) => /^[+()\d\s.-]{6,20}$/.test(v), "Enter a valid phone number."),
  "general.defaultTimezone": (v) => (isTimeZone(v) ? null : "Use an IANA time zone, e.g. Asia/Kolkata."),
  "general.defaultLanguage": (v) =>
    /^[a-z]{2,3}(-[A-Za-z0-9]{2,8})*$/.test(v ?? "") ? null : "Use a language code, e.g. en or en-IN.",
  "general.defaultCurrency": (v) => (/^[A-Z]{3}$/.test(v ?? "") ? null : "Use a 3-letter ISO code, e.g. USD."),

  "security.passwordPolicy.minLength": intIn(6, 128, "Minimum length"),
  "security.maxLoginAttempts": intIn(1, 20, "Attempts"),
  "security.lockoutMinutes": intIn(1, 1440, "Lockout"),
  "security.sessionTimeoutMinutes": intIn(5, 1440, "Session timeout"),
  "security.refreshTokenDays": intIn(1, 90, "Refresh token lifetime"),
  "security.ipAllowlist": eachItem(isIpOrCidr, "Not a valid IP or CIDR range"),

  "maintenance.endsAt": (v, draft) => {
    const start = getIn(draft, "maintenance.startsAt");
    if (empty(v) || empty(start)) return null;
    return new Date(v) > new Date(start) ? null : "End time must be after the start time.";
  },
  "onboarding.defaultPlanId": optional((v) => /^[a-fA-F0-9]{24}$/.test(v), "Enter a 24-character plan ID."),

  "subscription.trialDays": intIn(0, 365, "Trial length"),
  "subscription.gracePeriodDays": intIn(0, 90, "Grace period"),
  "subscription.renewalReminderDays": (list) => {
    const bad = (list ?? []).find((n) => !Number.isInteger(n) || n < 1 || n > 365);
    return bad === undefined ? null : `Reminder days must be whole numbers from 1 to 365: "${bad}"`;
  },

  "billing.taxName": required("Tax name"),
  "billing.defaultTaxRate": numIn(0, 100, "Tax rate"),
  "billing.invoicePrefix": optional((v) => /^[A-Za-z0-9_-]{1,10}$/.test(v), "Up to 10 letters, numbers, - or _."),
  "billing.invoiceFooter": optional((v) => v.length <= 500, "Keep the footer under 500 characters."),

  "notifications.fromEmail": email,
  "notifications.replyToEmail": email,
  "notifications.adminAlertEmails": eachItem(isEmail, "Not a valid email address"),

  "limits.apiRateLimit.windowSeconds": intIn(1, 3600, "Window"),
  "limits.apiRateLimit.maxRequests": intIn(1, 100000, "Max requests"),
  "limits.upload.maxFileSizeMB": numIn(0.1, 100, "Max file size"),
  "limits.upload.allowedMimeTypes": eachItem(isMime, "Not a valid MIME type"),

  "dataRetention.auditLogRetentionDays": intIn(30, 3650, "Audit log retention"),
  "dataRetention.deletedRestaurantRetentionDays": intIn(0, 365, "Deleted restaurant retention"),

  "legal.termsUrl": url,
  "legal.privacyUrl": url,
  "legal.cookiePolicyUrl": url,
};

/**
 * Validate only the changed fields (so old data that predates a rule never
 * blocks saving something unrelated). Returns { path: "message" }.
 */
export function validateDraft(draft, changedPaths) {
  const paths = new Set(changedPaths);
  // The end time depends on the start time.
  if (paths.has("maintenance.startsAt")) paths.add("maintenance.endsAt");

  const errors = {};
  for (const path of paths) {
    const rule = RULES[path];
    if (!rule) continue;
    const message = rule(getIn(draft, path), draft);
    if (message) errors[path] = message;
  }
  return errors;
}
