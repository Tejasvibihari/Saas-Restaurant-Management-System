import { LIMITS, SLUG_PATTERN } from "./constants";

/**
 * Pure helpers for the plan create / edit form: initial state, dependency
 * resolution, validation (matching server rules), and API payload creation.
 */

export function emptyForm(defaultCurrency = "INR") {
  return {
    name: "",
    slug: "",
    slugTouched: false,
    description: "",
    currency: defaultCurrency,
    monthlyPrice: "0",
    yearlyPrice: "0",
    trialDays: "",
    sortOrder: "0",
    isActive: true,
    isPublic: true,
    isFeatured: false,
    selectedFeatures: {},
  };
}

export function formFromPlan(plan) {
  const selectedFeatures = {};
  for (const item of plan.features ?? []) {
    const feat = item.feature;
    const id = typeof feat === "string" ? feat : feat?._id;
    if (!id) continue;
    const isLimit = feat?.valueType === "limit";
    const isUnlimited = item.limit === null || item.limit === undefined;
    selectedFeatures[id] = {
      enabled: item.enabled !== false,
      unlimited: isLimit ? isUnlimited : true,
      limit: isLimit && !isUnlimited ? String(item.limit) : "1",
    };
  }

  return {
    name: plan.name ?? "",
    slug: plan.slug ?? "",
    slugTouched: true,
    description: plan.description ?? "",
    currency: plan.currency ?? "INR",
    monthlyPrice: String(plan.pricing?.monthly ?? 0),
    yearlyPrice: String(plan.pricing?.yearly ?? 0),
    trialDays: plan.trialDays === null || plan.trialDays === undefined ? "" : String(plan.trialDays),
    sortOrder: String(plan.sortOrder ?? 0),
    isActive: plan.isActive !== false,
    isPublic: plan.isPublic !== false,
    isFeatured: plan.isFeatured === true,
    selectedFeatures,
  };
}

/** "Starter Plan!" -> "starter-plan" */
export function slugifyPlanName(name) {
  return name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, LIMITS.slug);
}

function defaultFeatureEntry(feature) {
  const isLimit = feature?.valueType === "limit";
  return {
    enabled: true,
    unlimited: !isLimit,
    limit: isLimit ? "1" : "",
  };
}

/**
 * Enables a feature in `selectedFeatures` along with any transitive `dependsOn`
 * features. Returns { nextSelected, autoEnabledNames, blockedBy }.
 */
export function enableFeatureWithDeps(selectedFeatures, feature, byKey, alreadyInPlanIds) {
  const next = { ...selectedFeatures };
  const autoEnabledNames = [];
  const blockedBy = [];
  const visited = new Set();

  const visit = (item, isRoot) => {
    if (!item || visited.has(item.key)) return;
    visited.add(item.key);

    if (item.isActive === false && !alreadyInPlanIds.has(item._id)) {
      blockedBy.push(item.name || item.key);
      return;
    }

    for (const depKey of item.dependsOn ?? []) {
      const dep = byKey.get(depKey);
      if (!dep) {
        blockedBy.push(depKey);
        continue;
      }
      visit(dep, false);
    }

    const existing = next[item._id];
    if (!existing || !existing.enabled) {
      next[item._id] = existing
        ? { ...existing, enabled: true }
        : defaultFeatureEntry(item);
      if (!isRoot) autoEnabledNames.push(item.name);
    }
  };

  visit(feature, true);

  if (blockedBy.length > 0) {
    return { nextSelected: selectedFeatures, autoEnabledNames: [], blockedBy };
  }
  return { nextSelected: next, autoEnabledNames, blockedBy: [] };
}

/**
 * Removes or switches off a feature and any selected features that transitively
 * depend on it. Returns { nextSelected, affectedNames }.
 */
export function disableFeatureWithDependents(
  selectedFeatures,
  targetFeature,
  allFeatures,
  { remove = true } = {},
) {
  const next = { ...selectedFeatures };
  const affectedKeys = new Set([targetFeature.key]);
  const affectedNames = [];

  let grew = true;
  while (grew) {
    grew = false;
    for (const candidate of allFeatures) {
      if (affectedKeys.has(candidate.key)) continue;
      const entry = next[candidate._id];
      if (!entry?.enabled) continue;
      if ((candidate.dependsOn ?? []).some((dep) => affectedKeys.has(dep))) {
        affectedKeys.add(candidate.key);
        affectedNames.push(candidate.name);
        grew = true;
      }
    }
  }

  for (const key of affectedKeys) {
    const feat = allFeatures.find((item) => item.key === key);
    if (!feat) continue;
    if (key === targetFeature.key && remove) {
      delete next[feat._id];
    } else if (next[feat._id]) {
      if (remove) delete next[feat._id];
      else next[feat._id] = { ...next[feat._id], enabled: false };
    }
  }

  return { nextSelected: next, affectedNames };
}

export function validate(form, featureById) {
  const errors = {};

  const name = form.name.trim();
  if (!name) errors.name = "Give the plan a name.";
  else if (name.length > LIMITS.name) errors.name = `Use ${LIMITS.name} characters or fewer.`;

  const slug = form.slug.trim().toLowerCase();
  if (!slug) errors.slug = "A slug is required.";
  else if (slug.length > LIMITS.slug) errors.slug = `Use ${LIMITS.slug} characters or fewer.`;
  else if (!SLUG_PATTERN.test(slug)) {
    errors.slug = "Use lowercase letters, numbers, and single hyphens only.";
  }

  if (form.description.length > LIMITS.description) {
    errors.description = `Use ${LIMITS.description} characters or fewer.`;
  }

  const currency = form.currency.trim().toUpperCase();
  if (!/^[A-Z]{3}$/.test(currency)) {
    errors.currency = 'Enter a 3-letter currency code, e.g. "INR".';
  }

  const monthly = Number(form.monthlyPrice);
  if (
    form.monthlyPrice.trim() === "" ||
    !Number.isFinite(monthly) ||
    monthly < 0 ||
    monthly > LIMITS.maxPrice
  ) {
    errors.monthlyPrice = "Enter a valid non-negative amount.";
  }

  const yearly = Number(form.yearlyPrice);
  if (
    form.yearlyPrice.trim() === "" ||
    !Number.isFinite(yearly) ||
    yearly < 0 ||
    yearly > LIMITS.maxPrice
  ) {
    errors.yearlyPrice = "Enter a valid non-negative amount.";
  }

  if (form.trialDays.trim() !== "") {
    const trial = Number(form.trialDays);
    if (!Number.isInteger(trial) || trial < 0 || trial > LIMITS.trialDays) {
      errors.trialDays = `Enter a whole number from 0 to ${LIMITS.trialDays}, or leave blank for default.`;
    }
  }

  const sortOrder = Number(form.sortOrder);
  if (
    form.sortOrder.trim() === "" ||
    !Number.isInteger(sortOrder) ||
    Math.abs(sortOrder) > LIMITS.sortOrder
  ) {
    errors.sortOrder = "Enter a whole number, e.g. 10.";
  }

  const enabledKeys = new Set();
  for (const [id, cfg] of Object.entries(form.selectedFeatures)) {
    const feat = featureById.get(id);
    if (feat && cfg.enabled) enabledKeys.add(feat.key);
  }

  for (const [id, cfg] of Object.entries(form.selectedFeatures)) {
    const feat = featureById.get(id);
    if (!feat || !cfg.enabled) continue;

    if (feat.valueType === "limit" && !cfg.unlimited) {
      const raw = String(cfg.limit ?? "").trim();
      const num = Number(raw);
      if (raw === "" || !Number.isInteger(num) || num < 0) {
        errors.features = `Set a valid whole-number limit (0 or more) or Unlimited for “${feat.name}”.`;
        break;
      }
    }

    for (const depKey of feat.dependsOn ?? []) {
      if (!enabledKeys.has(depKey)) {
        errors.features = `“${feat.name}” requires “${depKey}” to also be enabled.`;
        break;
      }
    }
    if (errors.features) break;
  }

  return errors;
}

export function toPayload(form, featureById) {
  const features = Object.entries(form.selectedFeatures).map(([featureId, cfg]) => {
    const feat = featureById.get(featureId);
    const entry = {
      feature: featureId,
      enabled: cfg.enabled,
    };
    if (feat?.valueType === "limit" && cfg.enabled) {
      entry.limit = cfg.unlimited ? null : Number(cfg.limit);
    }
    return entry;
  });

  return {
    name: form.name.trim(),
    slug: form.slug.trim().toLowerCase(),
    description: form.description.trim(),
    currency: form.currency.trim().toUpperCase(),
    pricing: {
      monthly: Number(form.monthlyPrice),
      yearly: Number(form.yearlyPrice),
    },
    trialDays: form.trialDays.trim() === "" ? null : Number(form.trialDays),
    sortOrder: Number(form.sortOrder),
    isActive: form.isActive,
    isPublic: form.isPublic,
    isFeatured: form.isFeatured,
    features,
  };
}

export function isDirty(form, initial) {
  return JSON.stringify(strip(form)) !== JSON.stringify(strip(initial));
}

function strip({ slugTouched, ...rest }) {
  void slugTouched;
  return rest;
}
