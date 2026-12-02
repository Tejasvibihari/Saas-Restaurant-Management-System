import { KEY_PATTERN, LIMITS } from "./constants";

/**
 * Pure helpers for the create / edit form: initial values, validation (same
 * rules as the API, so mistakes are caught before a request is sent) and the
 * request body.
 */

export function emptyForm() {
  return {
    name: "",
    key: "",
    keyTouched: false, // once the user types a key, stop auto-filling it
    valueType: "boolean",
    unit: "",
    category: "service",
    description: "",
    dependsOn: [],
    sortOrder: "0",
    isActive: true,
  };
}

export function formFromFeature(feature) {
  return {
    name: feature.name ?? "",
    key: feature.key ?? "",
    keyTouched: true,
    valueType: feature.valueType ?? "boolean",
    unit: feature.unit ?? "",
    category: feature.category ?? "other",
    description: feature.description ?? "",
    dependsOn: [...(feature.dependsOn ?? [])],
    sortOrder: String(feature.sortOrder ?? 0),
    isActive: feature.isActive !== false,
  };
}

/** "Max branches!" -> "max_branches" (a valid key suggestion). */
export function slugifyKey(name) {
  const slug = name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "_")
    .replace(/^_+|_+$/g, "")
    .replace(/^[^a-z]+/, "")
    .slice(0, 64);
  return slug;
}

export function validate(form, mode) {
  const errors = {};

  const name = form.name.trim();
  if (!name) errors.name = "Give the feature a name.";
  else if (name.length > LIMITS.name) errors.name = `Use ${LIMITS.name} characters or fewer.`;

  if (mode === "create") {
    const key = form.key.trim().toLowerCase();
    if (!key) errors.key = "A key is required.";
    else if (!KEY_PATTERN.test(key)) {
      errors.key =
        "Start with a letter; use only lowercase letters, numbers and underscores (2–64 characters).";
    }
  }

  if (form.valueType === "limit" && !form.unit.trim()) {
    errors.unit = 'Say what is being counted, e.g. "branches".';
  } else if (form.unit.trim().length > LIMITS.unit) {
    errors.unit = `Use ${LIMITS.unit} characters or fewer.`;
  }

  if (form.description.length > LIMITS.description) {
    errors.description = `Use ${LIMITS.description} characters or fewer.`;
  }

  const order = Number(form.sortOrder);
  if (
    form.sortOrder.trim() === "" ||
    !Number.isInteger(order) ||
    Math.abs(order) > LIMITS.sortOrder
  ) {
    errors.sortOrder = "Enter a whole number, e.g. 10.";
  }

  return errors;
}

/** Body for POST (create) or PATCH (update). key / valueType never change later. */
export function toPayload(form, mode) {
  const payload = {
    name: form.name.trim(),
    description: form.description.trim(),
    category: form.category,
    dependsOn: form.dependsOn,
    isActive: form.isActive,
    sortOrder: Number(form.sortOrder),
  };
  if (form.valueType === "limit") payload.unit = form.unit.trim();
  if (mode === "create") {
    payload.key = form.key.trim().toLowerCase();
    payload.valueType = form.valueType;
  }
  return payload;
}

/** Has anything changed compared with the values the form opened with? */
export function isDirty(form, initial) {
  return JSON.stringify(strip(form)) !== JSON.stringify(strip(initial));
}

function strip({ keyTouched, ...rest }) {
  void keyTouched;
  return rest;
}

/**
 * Keys that may NOT be picked as a dependency of `key`: itself and every
 * feature that already depends on it (directly or not), because that would
 * create a circle the server rejects.
 */
export function blockedDependencies(features, key) {
  const blocked = new Set(key ? [key] : []);
  let grew = true;
  while (grew) {
    grew = false;
    for (const feature of features) {
      if (blocked.has(feature.key)) continue;
      if ((feature.dependsOn ?? []).some((dep) => blocked.has(dep))) {
        blocked.add(feature.key);
        grew = true;
      }
    }
  }
  return blocked;
}
