import { useEffect, useMemo, useRef, useState } from "react";
import { useBlocker } from "react-router-dom";
import Button from "../../../components/ui/Button";
import ConfirmDialog from "../../../components/ui/ConfirmDialog";
import DashboardCard from "../../../components/ui/DashboardCard";
import { inputBase, inputState } from "../../../components/ui/inputStyles";
import PageHeader from "../../../components/ui/PageHeader";
import Spinner from "../../../components/ui/Spinner";
import useConfirm from "../../../hooks/useConfirm";
import cx from "../../../lib/cx";
import useAuth from "../../auth/hooks/useAuth";
import useCustomerLogo from "../../settings/hooks/useCustomerLogo";
import BranchOrderSettingsPanel from "../components/BranchOrderSettingsPanel";
import BranchSplashPanel from "../components/BranchSplashPanel";
import useTables from "../hooks/useTables";

const THEME_PRESETS = [
  {
    id: "classic",
    label: "Classic Bistro",
    primaryColor: "#165823",
    secondaryColor: "#f59e0b",
    backgroundColor: "#f8fafc",
    surfaceColor: "#ffffff",
    textColor: "#0f172a",
  },
  {
    id: "tandoor",
    label: "Spicy Tandoor",
    primaryColor: "#b91c1c",
    secondaryColor: "#f97316",
    backgroundColor: "#fff7ed",
    surfaceColor: "#ffffff",
    textColor: "#27140d",
  },
  {
    id: "coastal",
    label: "Coastal Fresh",
    primaryColor: "#0f766e",
    secondaryColor: "#0ea5e9",
    backgroundColor: "#f0fdfa",
    surfaceColor: "#ffffff",
    textColor: "#0f2926",
  },
  {
    id: "cafe",
    label: "Cafe Latte",
    primaryColor: "#78350f",
    secondaryColor: "#d97706",
    backgroundColor: "#fefce8",
    surfaceColor: "#ffffff",
    textColor: "#291808",
  },
  {
    id: "midnight",
    label: "Midnight Lounge",
    primaryColor: "#8b5cf6",
    secondaryColor: "#ec4899",
    backgroundColor: "#0f172a",
    surfaceColor: "#1e293b",
    textColor: "#f8fafc",
  },
];

const AI_STEPS = [
  {
    key: "branchName",
    title: "1. Branch / Brand Name",
    question: "What name should this theme represent?",
    placeholder: "e.g. Spice Garden — Boring Road",
    options: [],
  },
  {
    key: "cuisine",
    title: "2. Cuisine",
    question: "What is the primary cuisine of this branch?",
    placeholder: "Or type a custom cuisine…",
    options: [
      "North Indian",
      "South Indian",
      "Chinese / Pan-Asian",
      "Italian",
      "Mexican",
      "Cafe & Bakery",
      "Multi-Cuisine",
      "Fast Food",
    ],
  },
  {
    key: "restaurantType",
    title: "3. Restaurant Type",
    question: "What kind of dining experience does this branch offer?",
    placeholder: "Or type a custom format…",
    options: [
      "Fine Dining",
      "Casual Dining",
      "QSR / Fast Casual",
      "Cafe / Bistro",
      "Lounge / Bar",
      "Cloud Kitchen / Takeaway",
    ],
  },
  {
    key: "emotion",
    title: "4. Emotion & Vibe",
    question: "How should customers feel when they scan the QR menu?",
    placeholder: "Or describe the mood…",
    options: [
      "Warm & Cozy",
      "Luxury & Royal",
      "Fresh & Organic",
      "Energetic & Vibrant",
      "Bold & Dark",
      "Calm & Minimal",
    ],
  },
  {
    key: "foodType",
    title: "5. Food Type",
    question: "What best describes the menu focus?",
    placeholder: "Or enter custom food focus…",
    options: [
      "Pure Veg",
      "Veg & Non-Veg",
      "Grill & Tandoor",
      "Vegan / Plant-Based",
      "Seafood",
      "Desserts & Beverages",
    ],
  },
  {
    key: "themeMode",
    title: "6. Theme Brightness",
    question: "Should the customer QR menu be Light Mode or Dark Mode?",
    placeholder: "Light Mode or Dark Mode",
    options: ["Light Mode", "Dark Mode"],
  },
  {
    key: "description",
    title: "7. Final Description",
    question: "Any extra details (decor, signature colors, target audience)?",
    placeholder:
      "e.g. Warm brass accents, banana leaf green highlights, easy to read in bright daylight",
    options: [],
  },
];

const COLOR_FIELDS = [
  { key: "primaryColor", label: "Primary" },
  { key: "secondaryColor", label: "Accent" },
  { key: "backgroundColor", label: "Background" },
  { key: "surfaceColor", label: "Card / Surface" },
  { key: "textColor", label: "Text" },
];

function normalizeTheme(raw) {
  const src = raw ?? THEME_PRESETS[0];
  return {
    preset: src.preset || "classic",
    primaryColor: (src.primaryColor || "#165823").toLowerCase(),
    secondaryColor: (src.secondaryColor || "#f59e0b").toLowerCase(),
    backgroundColor: (src.backgroundColor || "#f8fafc").toLowerCase(),
    surfaceColor: (src.surfaceColor || "#ffffff").toLowerCase(),
    textColor: (src.textColor || "#0f172a").toLowerCase(),
  };
}

function areThemesEqual(a, b) {
  return (
    a.preset === b.preset &&
    a.primaryColor === b.primaryColor &&
    a.secondaryColor === b.secondaryColor &&
    a.backgroundColor === b.backgroundColor &&
    a.surfaceColor === b.surfaceColor &&
    a.textColor === b.textColor
  );
}

function normalizeSplash(raw) {
  const src = raw ?? {};
  return {
    enabled: src.enabled !== false,
    useMainBranchSplash: Boolean(src.useMainBranchSplash),
    header: src.header ?? "Namaste & Welcome",
    heading: src.heading ?? "",
    extraImageUrl: src.extraImageUrl ?? "",
    quote: src.quote ?? "Good food is the foundation of genuine happiness.",
    description:
      src.description ?? "Freshly prepared dishes crafted for your table.",
    footer: src.footer ?? "Tap below or wait a moment to explore the menu",
    floatingIcon: src.floatingIcon ?? "food",
    durationSeconds: Number(src.durationSeconds) || 3,
  };
}

function areSplashesEqual(a, b) {
  return (
    a.enabled === b.enabled &&
    a.useMainBranchSplash === b.useMainBranchSplash &&
    a.header === b.header &&
    a.heading === b.heading &&
    a.extraImageUrl === b.extraImageUrl &&
    a.quote === b.quote &&
    a.description === b.description &&
    a.footer === b.footer &&
    a.floatingIcon === b.floatingIcon &&
    a.durationSeconds === b.durationSeconds
  );
}

function normalizeOrderSettings(raw) {
  const src = raw ?? {};
  const notif = src.notifications ?? {};
  const paymentModes =
    Array.isArray(src.paymentModes) && src.paymentModes.length > 0
      ? src.paymentModes
      : [src.paymentMode || "pay_at_desk"];
  return {
    orderingEnabled: src.orderingEnabled !== false,
    paymentMode: paymentModes[0],
    paymentModes,
    upiId: src.upiId ?? "",
    upiMerchantName: src.upiMerchantName ?? "",
    merchantPhone: src.merchantPhone ?? "",
    notifications: {
      orderCreatedRoles: notif.orderCreatedRoles ?? [
        "owner",
        "branch_manager",
        "kitchen",
        "waiter",
      ],
      orderCancelledRoles: notif.orderCancelledRoles ?? [
        "owner",
        "branch_manager",
        "kitchen",
        "waiter",
      ],
      paymentRoles: notif.paymentRoles ?? [
        "owner",
        "branch_manager",
        "cashier",
        "waiter",
      ],
    },
  };
}

function areOrderSettingsEqual(a, b) {
  return JSON.stringify(a) === JSON.stringify(b);
}

export default function BranchThemePage() {
  const { user } = useAuth();
  const confirm = useConfirm();
  const customerLogo = useCustomerLogo();
  const {
    branches,
    branch,
    status,
    error,
    reload,
    selectBranch,
    updateTheme,
    updateSplash,
    updateOrderSettings,
    generateThemeAi,
  } = useTables();

  const [activeSection, setActiveSection] = useState("theme"); // theme | splash | orders

  const savedTheme = useMemo(
    () => normalizeTheme(branch?.customerTheme),
    [branch?.customerTheme],
  );
  const savedSplash = useMemo(
    () => normalizeSplash(branch?.splashScreen),
    [branch?.splashScreen],
  );
  const savedOrderSettings = useMemo(
    () => normalizeOrderSettings(branch?.orderSettings),
    [branch?.orderSettings],
  );
  const mainBranchSplash = useMemo(
    () => branches.find((b) => b.isMainBranch)?.splashScreen ?? null,
    [branches],
  );

  const [theme, setTheme] = useState(() => normalizeTheme(null));
  const [splash, setSplash] = useState(() => normalizeSplash(null));
  const [orderSettings, setOrderSettings] = useState(() =>
    normalizeOrderSettings(null),
  );
  const [wizardStep, setWizardStep] = useState(0);
  const [aiAnswers, setAiAnswers] = useState({
    branchName: "",
    cuisine: "",
    restaurantType: "",
    emotion: "",
    foodType: "",
    themeMode: "Light Mode",
    description: "",
  });
  const [aiDraft, setAiDraft] = useState(null); // { themeName, rationale, theme }
  const [aiLoading, setAiLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState("");
  const [saveNotice, setSaveNotice] = useState("");
  const lastBranchIdRef = useRef("");

  useEffect(() => {
    if (!branch?._id) return;
    const branchId = String(branch._id);
    if (lastBranchIdRef.current === branchId) return;
    lastBranchIdRef.current = branchId;

    setTheme(normalizeTheme(branch.customerTheme));
    setSplash(normalizeSplash(branch.splashScreen));
    setOrderSettings(normalizeOrderSettings(branch.orderSettings));
    setAiAnswers({
      branchName: branch.name || "",
      cuisine: "",
      restaurantType: "",
      emotion: "",
      foodType: "",
      themeMode: "Light Mode",
      description: "",
    });
    setAiDraft(null);
    setWizardStep(0);
    setSaveError("");
    setSaveNotice("");
  }, [branch]);

  const themeModified = Boolean(branch) && !areThemesEqual(theme, savedTheme);
  const splashModified =
    Boolean(branch) && (!areSplashesEqual(splash, savedSplash) || customerLogo.modified);
  const orderSettingsModified =
    Boolean(branch) && !areOrderSettingsEqual(orderSettings, savedOrderSettings);
  const aiInteracted = Boolean(
    aiDraft ||
      aiAnswers.cuisine ||
      aiAnswers.restaurantType ||
      aiAnswers.emotion ||
      aiAnswers.foodType ||
      aiAnswers.description,
  );
  const changedSections = [];
  if (themeModified || aiInteracted) changedSections.push("Color Theme");
  if (splashModified) changedSections.push("Splash Screen");
  if (orderSettingsModified) changedSections.push("Order & Payment");
  const changedSummary = changedSections.join(", ");
  const hasUnsavedChanges = changedSections.length > 0;

  // Warn before navigating away to another page in the admin panel
  const blocker = useBlocker(hasUnsavedChanges);

  // Warn before closing/reloading browser tab
  useEffect(() => {
    if (!hasUnsavedChanges) return undefined;
    const onBeforeUnload = (e) => {
      e.preventDefault();
      e.returnValue = "";
    };
    window.addEventListener("beforeunload", onBeforeUnload);
    return () => window.removeEventListener("beforeunload", onBeforeUnload);
  }, [hasUnsavedChanges]);

  const handleBranchSwitch = (nextBranchId) => {
    if (String(nextBranchId) === String(branch?._id)) return;
    if (!hasUnsavedChanges) {
      selectBranch(nextBranchId);
      return;
    }
    confirm({
      tone: "warning",
      title: `Unsaved ${changedSummary || "branch"} changes`,
      message: `You haven't saved your ${changedSummary || "branch"} changes for "${branch?.name}" yet. Switching branches will discard them.`,
      confirmLabel: "Discard & Switch",
      cancelLabel: "Stay & Save",
      onConfirm: () => {
        customerLogo.discard();
        selectBranch(nextBranchId);
      },
    });
  };

  const applyPreset = (preset) => {
    setTheme(
      normalizeTheme({
        preset: preset.id,
        primaryColor: preset.primaryColor,
        secondaryColor: preset.secondaryColor,
        backgroundColor: preset.backgroundColor,
        surfaceColor: preset.surfaceColor,
        textColor: preset.textColor,
      }),
    );
    setSaveNotice("");
    setSaveError("");
  };

  const currentStep = AI_STEPS[wizardStep];
  const currentValue = aiAnswers[currentStep.key] ?? "";

  const updateAnswer = (key, value) => {
    setAiAnswers((prev) => ({ ...prev, [key]: value }));
    setSaveError("");
    setSaveNotice("");
  };

  const handleGenerateAi = async () => {
    setSaveError("");
    setSaveNotice("");
    setAiLoading(true);
    try {
      const data = await generateThemeAi(aiAnswers);
      if (data?.theme) {
        setAiDraft({
          themeName: data.themeName || "AI Custom Theme",
          rationale: data.rationale || "",
          theme: normalizeTheme(data.theme),
        });
      }
    } catch (err) {
      setSaveError(err?.message || "Couldn't generate AI theme.");
    } finally {
      setAiLoading(false);
    }
  };

  const handleUseAiTheme = () => {
    if (!aiDraft?.theme) return;
    setTheme(aiDraft.theme);
    setSaveNotice(
      `Applied "${aiDraft.themeName}" to preview. Click "Save Theme" to save it to the database.`,
    );
    setSaveError("");
  };

  const handleSave = async () => {
    if (!branch?._id) return;
    setSaveError("");
    setSaveNotice("");
    setSaving(true);
    try {
      await updateTheme(theme);
      setAiDraft(null);
      setAiAnswers({
        branchName: branch.name || "",
        cuisine: "",
        restaurantType: "",
        emotion: "",
        foodType: "",
        themeMode: "Light Mode",
        description: "",
      });
      setSaveNotice(`Saved customer theme for "${branch.name}" to the database.`);
    } catch (err) {
      setSaveError(err?.message || "Couldn't save branch theme.");
    } finally {
      setSaving(false);
    }
  };

  const handleSaveSplash = async () => {
    if (!branch?._id) return;
    setSaveError("");
    setSaveNotice("");
    setSaving(true);
    try {
      await customerLogo.save();
      await updateSplash(splash);
      setSaveNotice(`Saved splash screen for "${branch.name}".`);
    } catch (err) {
      setSaveError(err?.message || "Couldn't save splash screen.");
    } finally {
      setSaving(false);
    }
  };

  const handleSaveOrderSettings = async () => {
    if (!branch?._id) return;
    setSaveError("");
    setSaveNotice("");
    setSaving(true);
    try {
      await updateOrderSettings(orderSettings);
      setSaveNotice(`Saved order & payment settings for "${branch.name}".`);
    } catch (err) {
      setSaveError(err?.message || "Couldn't save order settings.");
    } finally {
      setSaving(false);
    }
  };

  const handleSaveActiveSection = () => {
    if (activeSection === "splash") return handleSaveSplash();
    if (activeSection === "orders") return handleSaveOrderSettings();
    return handleSave();
  };

  return (
    <>
      <PageHeader
        title="Branch Settings"
        description="Customize each branch's customer QR menu theme, splash screen, ordering & payment rules."
        actions={
          <div className="flex flex-wrap items-center gap-2">
            {branches.length > 1 && (
              <select
                value={branch?._id ?? ""}
                onChange={(e) => handleBranchSwitch(e.target.value)}
                aria-label="Select branch"
                className="h-9 rounded-full border border-subtle bg-card px-3 text-xs font-medium text-primary outline-none"
              >
                {branches.map((b) => (
                  <option key={b._id} value={b._id}>
                    {b.name} {b.isMainBranch ? "(Main)" : ""}
                  </option>
                ))}
              </select>
            )}
            <Button
              size="sm"
              loading={saving}
              disabled={!branch}
              onClick={handleSaveActiveSection}
            >
              {activeSection === "splash"
                ? "Save Splash Screen"
                : activeSection === "orders"
                  ? "Save Order Settings"
                  : "Save Theme"}
            </Button>
          </div>
        }
      />

      {status === "loading" && (
        <DashboardCard className="flex items-center justify-center py-16">
          <div className="flex items-center gap-3 text-sm text-secondary">
            <Spinner size="md" />
            <span>Loading branch themes…</span>
          </div>
        </DashboardCard>
      )}

      {status === "error" && (
        <DashboardCard className="flex flex-col items-start gap-3">
          <p className="text-sm font-semibold text-error">Couldn&apos;t load branches</p>
          <p className="text-xs text-secondary">{error}</p>
          <Button variant="secondary" size="sm" onClick={reload}>
            Try again
          </Button>
        </DashboardCard>
      )}

      {status === "ready" && branch && (
        <div className="flex flex-col gap-5">
          {/* Unsaved Changes Warning Banner */}
          {hasUnsavedChanges && (
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-warning/40 bg-warning/10 px-4 py-3 text-xs">
              <p className="font-medium text-primary">
                You have unsaved{" "}
                <span className="font-semibold">{changedSummary}</span>{" "}
                {changedSections.length === 1 ? "change" : "changes"} for{" "}
                <span className="font-semibold">{branch.name}</span>. Save your
                changes so they apply to the customer QR menu.
              </p>
              <Button
                size="sm"
                loading={saving}
                onClick={handleSaveActiveSection}
              >
                Save Changes
              </Button>
            </div>
          )}

          {branches.length > 1 && (
            <DashboardCard className="flex flex-wrap items-center gap-2 p-4">
              <span className="mr-2 text-xs font-semibold uppercase tracking-wider text-secondary">
                Select Branch:
              </span>
              {branches.map((b) => {
                const active = String(b._id) === String(branch._id);
                return (
                  <button
                    key={b._id}
                    type="button"
                    onClick={() => handleBranchSwitch(b._id)}
                    className={cx(
                      "flex items-center gap-2 rounded-full border px-3.5 py-1.5 text-xs font-semibold transition-colors",
                      active
                        ? "border-accent/60 bg-accent/15 text-accent"
                        : "border-subtle bg-card-2 text-secondary hover:text-primary",
                    )}
                  >
                    <span
                      className="size-2.5 rounded-full"
                      style={{
                        backgroundColor: b.customerTheme?.primaryColor || "#165823",
                      }}
                    />
                    {b.name}
                    {b.isMainBranch ? " (Main)" : ""}
                  </button>
                );
              })}
            </DashboardCard>
          )}

          {/* Section Selector: Theme (default) | Splash Screen | Order & Payment */}
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setActiveSection("theme")}
              className={cx(
                "rounded-full border px-4 py-2 text-xs font-semibold transition-colors",
                activeSection === "theme"
                  ? "border-accent/60 bg-accent/15 text-accent"
                  : "border-subtle bg-card text-secondary hover:text-primary",
              )}
            >
              Color Theme
            </button>
            <button
              type="button"
              onClick={() => setActiveSection("splash")}
              className={cx(
                "rounded-full border px-4 py-2 text-xs font-semibold transition-colors",
                activeSection === "splash"
                  ? "border-accent/60 bg-accent/15 text-accent"
                  : "border-subtle bg-card text-secondary hover:text-primary",
              )}
            >
              Splash Screen
            </button>
            <button
              type="button"
              onClick={() => setActiveSection("orders")}
              className={cx(
                "rounded-full border px-4 py-2 text-xs font-semibold transition-colors",
                activeSection === "orders"
                  ? "border-accent/60 bg-accent/15 text-accent"
                  : "border-subtle bg-card text-secondary hover:text-primary",
              )}
            >
              Order &amp; Payment
            </button>
          </div>

          {activeSection === "orders" ? (
            <BranchOrderSettingsPanel
              branch={branch}
              settings={orderSettings}
              onChange={(patch) => {
                setSaveNotice("");
                setSaveError("");
                setOrderSettings((prev) => ({ ...prev, ...patch }));
              }}
              onSave={handleSaveOrderSettings}
              saving={saving}
              error={saveError}
              notice={saveNotice}
            />
          ) : activeSection === "splash" ? (
            <BranchSplashPanel
              branch={branch}
              mainBranchSplash={mainBranchSplash}
              restaurantName={user?.restaurantName}
              theme={theme}
              splash={splash}
              logo={customerLogo}
              canEditLogo={user?.userType !== "branch_manager" && user?.userType !== "staff"}
              onChange={(patch) => {
                setSaveNotice("");
                setSaveError("");
                setSplash((prev) => ({ ...prev, ...patch }));
              }}
              onSave={handleSaveSplash}
              saving={saving}
              error={saveError}
              notice={saveNotice}
            />
          ) : (
            <div className="grid grid-cols-1 gap-5 xl:grid-cols-12">
            {/* Left: Guided AI Wizard + Presets + Custom Pickers */}
            <div className="flex flex-col gap-5 xl:col-span-7">
              <DashboardCard className="flex flex-col gap-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <p className="text-[11px] font-semibold uppercase tracking-wider text-secondary">
                      AI Theme Assistant ({wizardStep + 1} / {AI_STEPS.length})
                    </p>
                    <h2 className="mt-0.5 text-sm font-semibold text-primary">
                      {currentStep.title}
                    </h2>
                  </div>
                  <div className="flex gap-1">
                    {AI_STEPS.map((st, idx) => (
                      <button
                        key={st.key}
                        type="button"
                        onClick={() => setWizardStep(idx)}
                        aria-label={st.title}
                        className={cx(
                          "h-2 rounded-full transition-all",
                          idx === wizardStep
                            ? "w-6 bg-accent"
                            : aiAnswers[st.key]?.trim()
                              ? "w-2 bg-accent/50"
                              : "w-2 bg-card-2",
                        )}
                      />
                    ))}
                  </div>
                </div>

                <p className="text-xs text-secondary">{currentStep.question}</p>

                {currentStep.options.length > 0 && (
                  <div className="flex flex-wrap gap-2">
                    {currentStep.options.map((opt) => {
                      const selected = currentValue === opt;
                      return (
                        <button
                          key={opt}
                          type="button"
                          onClick={() => updateAnswer(currentStep.key, opt)}
                          className={cx(
                            "rounded-full border px-3 py-1.5 text-xs font-medium transition-colors",
                            selected
                              ? "border-accent/60 bg-accent/15 text-accent"
                              : "border-subtle bg-card-2 text-secondary hover:text-primary",
                          )}
                        >
                          {opt}
                        </button>
                      );
                    })}
                  </div>
                )}

                {currentStep.key === "description" ? (
                  <textarea
                    rows={3}
                    value={currentValue}
                    onChange={(e) => updateAnswer(currentStep.key, e.target.value)}
                    placeholder={currentStep.placeholder}
                    className={cx(inputBase, inputState(false), "p-3 text-xs")}
                  />
                ) : (
                  <input
                    type="text"
                    value={currentValue}
                    onChange={(e) => updateAnswer(currentStep.key, e.target.value)}
                    placeholder={currentStep.placeholder}
                    className={cx(inputBase, inputState(false), "h-10 px-3.5 text-xs")}
                  />
                )}

                <div className="flex flex-wrap gap-1.5 text-[11px] text-secondary">
                  {AI_STEPS.filter((s) => aiAnswers[s.key]?.trim()).map((s) => (
                    <button
                      key={s.key}
                      type="button"
                      onClick={() => setWizardStep(AI_STEPS.indexOf(s))}
                      className="rounded-md border border-subtle bg-card-2/60 px-2 py-0.5 hover:text-primary"
                    >
                      <span className="font-semibold capitalize">{s.key}:</span>{" "}
                      {aiAnswers[s.key].slice(0, 28)}
                    </button>
                  ))}
                </div>

                <div className="flex items-center justify-between gap-2 pt-1">
                  <Button
                    variant="secondary"
                    size="sm"
                    disabled={wizardStep === 0}
                    onClick={() => setWizardStep((s) => Math.max(0, s - 1))}
                  >
                    Back
                  </Button>

                  <div className="flex items-center gap-2">
                    {wizardStep < AI_STEPS.length - 1 ? (
                      <Button
                        size="sm"
                        onClick={() =>
                          setWizardStep((s) => Math.min(AI_STEPS.length - 1, s + 1))
                        }
                      >
                        Next Question
                      </Button>
                    ) : (
                      <Button size="sm" loading={aiLoading} onClick={handleGenerateAi}>
                        Generate Color Theme
                      </Button>
                    )}
                  </div>
                </div>

                {/* AI Generated Preview at bottom of box (before applying) */}
                {aiDraft && (
                  <div className="mt-2 rounded-2xl border border-accent/35 bg-card-2/50 p-4">
                    <div className="grid grid-cols-1 gap-4 md:grid-cols-12">
                      {/* Left: Palette Swatches + Use This Theme button */}
                      <div className="flex flex-col justify-between gap-3 md:col-span-6">
                        <div>
                          <p className="text-xs font-bold text-primary">
                            {aiDraft.themeName}
                          </p>
                          {aiDraft.rationale && (
                            <p className="mt-1 text-[11px] text-secondary">
                              {aiDraft.rationale}
                            </p>
                          )}
                        </div>

                        <div className="grid grid-cols-5 gap-1.5">
                          {COLOR_FIELDS.map((field) => (
                            <div
                              key={field.key}
                              className="flex flex-col items-center gap-1"
                            >
                              <div
                                className="h-7 w-full rounded-lg border border-black/15"
                                style={{ backgroundColor: aiDraft.theme[field.key] }}
                              />
                              <span className="font-mono text-[9px] uppercase text-secondary">
                                {aiDraft.theme[field.key]}
                              </span>
                            </div>
                          ))}
                        </div>

                        <div className="flex flex-wrap gap-2">
                          <Button size="sm" onClick={handleUseAiTheme}>
                            Use This Theme
                          </Button>
                          <Button
                            variant="ghost"
                            size="sm"
                            loading={aiLoading}
                            onClick={handleGenerateAi}
                          >
                            Regenerate
                          </Button>
                        </div>
                      </div>

                      {/* Right: Dummy Mini Menu Design */}
                      <div
                        className="flex flex-col gap-2.5 rounded-2xl border border-black/10 p-3 md:col-span-6"
                        style={{
                          backgroundColor: aiDraft.theme.backgroundColor,
                          color: aiDraft.theme.textColor,
                        }}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-[11px] font-bold truncate">
                            {branch.name}
                          </span>
                          <span
                            className="rounded-full px-2 py-0.5 text-[9px] font-bold text-white"
                            style={{ backgroundColor: aiDraft.theme.primaryColor }}
                          >
                            Dine-In
                          </span>
                        </div>

                        <div
                          className="flex items-center justify-between gap-2 rounded-xl border border-black/10 p-2.5 shadow-sm"
                          style={{ backgroundColor: aiDraft.theme.surfaceColor }}
                        >
                          <div className="min-w-0">
                            <p className="truncate text-[11px] font-semibold">
                              Chef&apos;s Special Platter
                            </p>
                            <p className="text-[10px] opacity-75">₹280</p>
                          </div>
                          <span
                            className="shrink-0 rounded-full px-2.5 py-1 text-[10px] font-bold text-white"
                            style={{ backgroundColor: aiDraft.theme.secondaryColor }}
                          >
                            + Add
                          </span>
                        </div>

                        <div
                          className="flex items-center justify-between rounded-xl px-3 py-1.5 text-[10px] font-semibold text-white"
                          style={{ backgroundColor: aiDraft.theme.primaryColor }}
                        >
                          <span>1 item</span>
                          <span>View Order →</span>
                        </div>
                      </div>
                    </div>
                  </div>
                )}
              </DashboardCard>

              {/* Presets & Manual Color Pickers */}
              <DashboardCard className="flex flex-col gap-4">
                <div>
                  <p className="text-[11px] font-semibold uppercase tracking-wider text-secondary">
                    Presets &amp; Custom Colors
                  </p>
                  <p className="mt-1 text-xs text-secondary">
                    Start from a preset or fine-tune any hex color below.
                  </p>
                </div>

                <div className="flex flex-wrap gap-2">
                  {THEME_PRESETS.map((preset) => {
                    const active = theme.preset === preset.id;
                    return (
                      <button
                        key={preset.id}
                        type="button"
                        onClick={() => applyPreset(preset)}
                        className={cx(
                          "flex items-center gap-2 rounded-full border px-3 py-1.5 text-xs font-medium transition-colors",
                          active
                            ? "border-accent/60 bg-accent/15 text-accent"
                            : "border-subtle bg-card-2 text-secondary hover:text-primary",
                        )}
                      >
                        <span
                          className="size-3 rounded-full border border-black/15"
                          style={{ backgroundColor: preset.primaryColor }}
                        />
                        {preset.label}
                      </button>
                    );
                  })}
                </div>

                <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
                  {COLOR_FIELDS.map((field) => (
                    <label
                      key={field.key}
                      className="flex flex-col gap-2 rounded-xl border border-subtle bg-card-2/60 p-3 text-xs"
                    >
                      <span className="font-medium text-secondary">{field.label}</span>
                      <div className="flex items-center gap-2.5">
                        <input
                          type="color"
                          value={theme[field.key]}
                          onChange={(e) => {
                            setSaveNotice("");
                            setTheme((prev) => ({
                              ...prev,
                              preset: "custom",
                              [field.key]: e.target.value.toLowerCase(),
                            }));
                          }}
                          className="h-8 w-10 cursor-pointer rounded border border-subtle bg-transparent p-0"
                        />
                        <span className="font-mono text-xs uppercase text-primary">
                          {theme[field.key]}
                        </span>
                      </div>
                    </label>
                  ))}
                </div>

                {saveError && <p className="text-xs text-error">{saveError}</p>}
                {saveNotice && <p className="text-xs text-accent">{saveNotice}</p>}
              </DashboardCard>
            </div>

            {/* Right: Live Customer QR Mobile Preview */}
            <DashboardCard className="flex flex-col gap-4 xl:col-span-5">
              <div className="flex items-center justify-between gap-2">
                <p className="text-[11px] font-semibold uppercase tracking-wider text-secondary">
                  Active Customer QR Preview
                </p>
                <span className="rounded-full bg-card-2 px-2.5 py-0.5 text-[11px] font-medium capitalize text-secondary">
                  {theme.preset}
                </span>
              </div>

              <div
                className="flex flex-col gap-4 rounded-3xl border border-subtle p-5 transition-colors"
                style={{
                  backgroundColor: theme.backgroundColor,
                  color: theme.textColor,
                }}
              >
                <div
                  className="overflow-hidden rounded-2xl border border-black/10 shadow-sm"
                  style={{ backgroundColor: theme.surfaceColor }}
                >
                  <div
                    className="h-2 w-full"
                    style={{ backgroundColor: theme.primaryColor }}
                  />
                  <div className="p-4">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[11px] font-semibold uppercase tracking-wider opacity-70">
                        {user?.restaurantName || "Restaurant"}
                      </span>
                      <span
                        className="rounded-full px-2.5 py-0.5 text-[10px] font-semibold text-white"
                        style={{ backgroundColor: theme.primaryColor }}
                      >
                        {branch.isMainBranch ? "Main Branch" : "Branch"}
                      </span>
                    </div>
                    <h3 className="mt-1.5 text-xl font-bold">{branch.name}</h3>
                    <div className="mt-3 flex flex-wrap gap-2">
                      <span
                        className="rounded-full px-3 py-1 text-[11px] font-bold text-white"
                        style={{ backgroundColor: theme.secondaryColor }}
                      >
                        Dine-In · Table T-01
                      </span>
                    </div>
                  </div>
                </div>

                <div
                  className="rounded-2xl border border-black/10 p-4 shadow-sm"
                  style={{ backgroundColor: theme.surfaceColor }}
                >
                  <p className="text-xs font-bold">Palette Swatches</p>
                  <div className="mt-3 grid grid-cols-5 gap-2">
                    {COLOR_FIELDS.map((field) => (
                      <div key={field.key} className="flex flex-col items-center gap-1">
                        <div
                          className="h-8 w-full rounded-lg border border-black/10"
                          style={{ backgroundColor: theme[field.key] }}
                        />
                        <span className="text-[10px] opacity-75">{field.label}</span>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            </DashboardCard>
            </div>
          )}
        </div>
      )}

      {/* Unsaved Navigation Warning Popup */}
      <ConfirmDialog
        open={blocker.state === "blocked"}
        tone="warning"
        title={`Save your ${changedSummary || "branch"} changes?`}
        message={`You have unsaved ${changedSummary || "branch"} changes for "${branch?.name}". If you leave this page without saving, your updates will not apply to the customer QR menu.`}
        confirmLabel="Leave without Saving"
        cancelLabel="Stay & Save"
        onConfirm={() => blocker.proceed?.()}
        onCancel={() => blocker.reset?.()}
      />
    </>
  );
}
