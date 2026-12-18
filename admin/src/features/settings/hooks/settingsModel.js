export const SECTION_TITLES = {
  appearance: "Appearance & Wave",
  general: "General & Region",
  notifications: "Notifications",
  operations: "Operations",
  security: "Security",
  billing: "Billing & Receipts",
};

export const DEFAULTS = {
  appearance: {
    theme: "dark",
    cuisineTheme: "custom",
    primaryColor: "#165823",
    waveEnabled: true,
    waveOpacity: 0.6,
    waveMode: "random",
    waveColor: "#165823",
    waveGradient: {
      colors: ["#8ab4ff", "#a78bfa"],
      angle: 135,
    },
    sidebarCollapsed: false,
    compactMode: false,
    logoUrl: "",
    squareLogoUrl: "",
    horizontalLogoUrl: "",
    iconLogoUrl: "",
    faviconUrl: "",
    customerLogo: "square",
  },
  general: {
    defaultTimezone: "Asia/Kolkata",
    defaultLanguage: "en",
    defaultCurrency: "INR",
    dateFormat: "DD/MM/YYYY",
    timeFormat: "12h",
  },
  restaurant: {
    name: "",
    cuisine: "",
    city: "",
    country: "",
  },
  notifications: {
    emailEnabled: true,
    whatsappEnabled: false,
    pushEnabled: true,
    soundEnabled: true,
    customerAlertsEnabled: true,
    whatsapp: {
      phoneNumberId: "",
      businessAccountId: "",
      accessToken: "",
      recipientPhone: "",
    },
    events: {
      newOrder: true,
      orderCancelled: true,
      lowInventory: true,
      dailySummary: true,
      staffAlert: true,
      securityAlert: true,
    },
  },
  operations: {
    autoAcceptOrders: false,
    defaultTaxRate: 5,
    taxInclusivePricing: false,
    serviceChargePercent: 0,
    deliveryCharge: 0,
    freeDeliveryThreshold: 0,
    defaultPrepTimeMinutes: 15,
    allowTableReservations: true,
  },
  security: {
    twoFactorEnabled: false,
    sessionTimeoutMinutes: 60,
    loginAlerts: true,
  },
  billing: {
    businessTaxId: "",
    invoicePrefix: "INV",
    receiptFooter: "Thank you for dining with us!",
    receiptNameDisplay: "both",
  },
};

const HEX_COLOR = /^#(?:[0-9a-fA-F]{3}|[0-9a-fA-F]{6})$/;

export function getIn(obj, path) {
  let cur = obj;
  for (const key of path.split(".")) {
    if (cur == null || typeof cur !== "object") return undefined;
    cur = cur[key];
  }
  return cur;
}

export function setIn(obj, path, value) {
  const keys = path.split(".");
  const clone = structuredClone(obj);
  let cur = clone;
  for (let i = 0; i < keys.length - 1; i++) {
    const k = keys[i];
    if (cur[k] == null || typeof cur[k] !== "object") cur[k] = {};
    cur = cur[k];
  }
  cur[keys[keys.length - 1]] = value;
  return clone;
}

function mergeDeep(base, override) {
  if (!override || typeof override !== "object") return structuredClone(base);
  const out = structuredClone(base);
  for (const [k, v] of Object.entries(override)) {
    if (v === undefined) continue;
    if (
      v !== null &&
      typeof v === "object" &&
      !Array.isArray(v) &&
      typeof out[k] === "object" &&
      out[k] !== null &&
      !Array.isArray(out[k])
    ) {
      out[k] = mergeDeep(out[k], v);
    } else {
      out[k] = v;
    }
  }
  return out;
}

export function toDraft(settings) {
  return mergeDeep(DEFAULTS, settings);
}

function sameValue(a, b) {
  if (Array.isArray(a) && Array.isArray(b)) {
    return a.length === b.length && a.every((v, i) => sameValue(v, b[i]));
  }
  return a === b;
}

function collectLeafPaths(obj, prefix = "", out = []) {
  for (const [k, v] of Object.entries(obj)) {
    const path = prefix ? `${prefix}.${k}` : k;
    if (v !== null && typeof v === "object" && !Array.isArray(v)) {
      collectLeafPaths(v, path, out);
    } else {
      out.push(path);
    }
  }
  return out;
}

export function diffDraft(baseline, draft) {
  const paths = collectLeafPaths(baseline);
  return paths.filter((p) => !sameValue(getIn(baseline, p), getIn(draft, p)));
}

export function buildPatch(draft, changedPaths) {
  let patch = {};
  for (const path of changedPaths) {
    patch = setIn(patch, path, getIn(draft, path));
  }
  return patch;
}

export function countBySection(changedPaths) {
  const counts = {};
  for (const path of changedPaths) {
    const section = path.split(".")[0];
    counts[section] = (counts[section] ?? 0) + 1;
  }
  return counts;
}

export function validateDraft(draft, changedPaths) {
  const errors = {};
  const check = new Set(changedPaths);

  if (check.has("appearance.primaryColor")) {
    const c = getIn(draft, "appearance.primaryColor");
    if (!HEX_COLOR.test(String(c ?? ""))) {
      errors["appearance.primaryColor"] = "Enter a valid hex color (e.g. #8ab4ff).";
    }
  }

  if (check.has("appearance.waveColor")) {
    const c = getIn(draft, "appearance.waveColor");
    if (!HEX_COLOR.test(String(c ?? ""))) {
      errors["appearance.waveColor"] = "Enter a valid hex color (e.g. #8ab4ff).";
    }
  }

  if (check.has("appearance.waveOpacity")) {
    const op = Number(getIn(draft, "appearance.waveOpacity"));
    if (Number.isNaN(op) || op < 0.1 || op > 1) {
      errors["appearance.waveOpacity"] = "Opacity must be between 0.1 and 1.0.";
    }
  }

  if (check.has("operations.defaultTaxRate")) {
    const rate = Number(getIn(draft, "operations.defaultTaxRate"));
    if (Number.isNaN(rate) || rate < 0 || rate > 100) {
      errors["operations.defaultTaxRate"] = "Tax rate must be between 0 and 100%.";
    }
  }

  if (check.has("operations.serviceChargePercent")) {
    const sc = Number(getIn(draft, "operations.serviceChargePercent"));
    if (Number.isNaN(sc) || sc < 0 || sc > 50) {
      errors["operations.serviceChargePercent"] = "Service charge must be between 0 and 50%.";
    }
  }

  if (check.has("operations.defaultPrepTimeMinutes")) {
    const mins = Number(getIn(draft, "operations.defaultPrepTimeMinutes"));
    if (!Number.isInteger(mins) || mins < 1 || mins > 240) {
      errors["operations.defaultPrepTimeMinutes"] = "Enter a whole number between 1 and 240 mins.";
    }
  }

  if (check.has("security.sessionTimeoutMinutes")) {
    const mins = Number(getIn(draft, "security.sessionTimeoutMinutes"));
    if (!Number.isInteger(mins) || mins < 5 || mins > 1440) {
      errors["security.sessionTimeoutMinutes"] = "Timeout must be between 5 and 1440 minutes.";
    }
  }

  return errors;
}
