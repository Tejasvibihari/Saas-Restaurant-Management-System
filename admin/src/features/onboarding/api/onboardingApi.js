import apiClient, { ApiError } from "../../../lib/apiClient";

/**
 * Onboarding API layer — the ONLY file that talks to the backend for onboarding.
 *
 * Every step endpoint is an idempotent upsert (users can go back and re-submit)
 * and returns `{ user }` where `user` is Admin.toPublic() including
 * `onboarding: { isComplete, currentStep, menuSetupChoice }`.
 *
 * ── Public (no session yet) ───────────────────────────────────────────────
 * POST  /api/v1/admin/auth/signup/otp       { name, identifier:{type,value} }
 *                                           -> { resendInSeconds }
 * POST  /api/v1/admin/auth/signup/verify    { identifier, code }
 *                                           -> { verificationToken }
 * POST  /api/v1/admin/auth/signup/complete  { name, identifier, verificationToken, password }
 *                                           -> { user }   (sets the session cookie)
 *
 * ── Authenticated (requireAdmin) ──────────────────────────────────────────
 * GET   /api/v1/admin/onboarding            -> { branch|null, manager|null }  (resume data)
 * PATCH /api/v1/admin/onboarding/restaurant { name, category, cuisine, country, city }
 * PATCH /api/v1/admin/onboarding/branch     { name, address, contactNumber }  -> { user, branch }
 * PATCH /api/v1/admin/onboarding/manager    { managerType:"owner" }
 *                                        or { managerType:"assigned", manager:{ name, identifier:{type,value} } }
 * PATCH /api/v1/admin/onboarding/menu       { choice, categories:[string], items:[{name,price,category|null}] }
 * PATCH /api/v1/admin/onboarding/theme      { cuisineTheme, primaryColor }
 * POST  /api/v1/admin/onboarding/complete   -> { user }  (sets onboarding.isComplete = true)
 *
 * `category` = business type ("restaurant" | "cafe" | "bakery" | "cloud_kitchen").
 *
 * Mock mode: VITE_ONBOARDING_MOCK=true (set in .env.development) runs the whole
 * flow in the browser with no backend. OTP code in mock mode is 123456.
 */
export const IS_MOCK = import.meta.env.VITE_ONBOARDING_MOCK === "true";
export const MOCK_OTP = "123456";

const BASE = "/api/v1/admin";

/* ------------------------------------------------------------------ */
/* Mock backend (in-memory; resets on page refresh)                    */
/* ------------------------------------------------------------------ */

const wait = (ms = 600) => new Promise((r) => setTimeout(r, ms));

const mock = {
  user: null,
  branch: null,
  manager: null,
};

function mockAdvance(step, patch = {}) {
  mock.user = {
    ...mock.user,
    ...patch,
    onboarding: {
      ...mock.user.onboarding,
      ...(patch.onboarding ?? {}),
      currentStep: step,
    },
  };
  return { user: mock.user };
}

const mockApi = {
  async requestOtp() {
    await wait();
    return { resendInSeconds: 30 };
  },
  async verifyOtp({ code }) {
    await wait();
    if (code !== MOCK_OTP) throw new ApiError(400, "That code is incorrect. Please try again.");
    return { verificationToken: "mock-token" };
  },
  async createAccount({ name, identifier }) {
    await wait(800);
    mock.user = {
      id: "mock-owner",
      name,
      email: identifier.type === "email" ? identifier.value : null,
      phone: identifier.type === "phone" ? identifier.value : null,
      role: "admin",
      restaurant: { name: "", category: "", cuisine: "", country: "", city: "" },
      onboarding: { isComplete: false, currentStep: "restaurant", menuSetupChoice: null },
    };
    return { user: mock.user };
  },
  async getState() {
    return { branch: mock.branch, manager: mock.manager };
  },
  async saveRestaurant(body) {
    await wait();
    return mockAdvance("branch", { restaurant: { ...mock.user.restaurant, ...body } });
  },
  async saveBranch(body) {
    await wait();
    mock.branch = { id: "mock-branch", ...body, isMainBranch: true };
    return { ...mockAdvance("manager"), branch: mock.branch };
  },
  async saveManager(body) {
    await wait();
    mock.manager = body.managerType === "assigned" ? body.manager : null;
    return mockAdvance("menu");
  },
  async saveMenu(body) {
    await wait();
    return mockAdvance("theme", { onboarding: { menuSetupChoice: body.choice } });
  },
  async saveTheme() {
    await wait();
    return mockAdvance("completed");
  },
  async complete() {
    await wait(700);
    return mockAdvance("completed", {
      onboarding: { isComplete: true, completedAt: new Date().toISOString() },
    });
  },
  async getPlans() {
    await wait(300);
    return { plans: [], razorpay: { enabled: false }, defaultSubscription: { planName: "Free Trial", trialDays: 365 } };
  },
  async createRazorpayOrder(body) {
    await wait(300);
    return { freePlan: true, ...body };
  },
  async verifyRazorpayPayment() {
    await wait(400);
    return mockAdvance("completed", {
      onboarding: { isComplete: true, completedAt: new Date().toISOString() },
    });
  },
};

/* ------------------------------------------------------------------ */
/* Real backend                                                        */
/* ------------------------------------------------------------------ */

const realApi = {
  requestOtp: (body) => apiClient.post(`${BASE}/auth/signup/otp`, body),
  verifyOtp: (body) => apiClient.post(`${BASE}/auth/signup/verify`, body),
  createAccount: (body) => apiClient.post(`${BASE}/auth/signup/complete`, body),
  getState: () => apiClient.get(`${BASE}/onboarding`),
  saveRestaurant: (body) => apiClient.patch(`${BASE}/onboarding/restaurant`, body),
  saveBranch: (body) => apiClient.patch(`${BASE}/onboarding/branch`, body),
  saveManager: (body) => apiClient.patch(`${BASE}/onboarding/manager`, body),
  saveMenu: (body) => apiClient.patch(`${BASE}/onboarding/menu`, body),
  saveTheme: (body) => apiClient.patch(`${BASE}/onboarding/theme`, body),
  getPlans: () => apiClient.get(`${BASE}/onboarding/plans`),
  createRazorpayOrder: (body) =>
    apiClient.post(`${BASE}/onboarding/razorpay/order`, body),
  verifyRazorpayPayment: (body) =>
    apiClient.post(`${BASE}/onboarding/razorpay/verify`, body),
  complete: () => apiClient.post(`${BASE}/onboarding/complete`),
};

const onboardingApi = IS_MOCK ? mockApi : realApi;

export default onboardingApi;
