import AiModelsSection from "./sections/AiModelsSection";
import BillingSection from "./sections/BillingSection";
import DataRetentionSection from "./sections/DataRetentionSection";
import GeneralSection from "./sections/GeneralSection";
import LegalSection from "./sections/LegalSection";
import LimitsSection from "./sections/LimitsSection";
import MaintenanceSection from "./sections/MaintenanceSection";
import NotificationsSection from "./sections/NotificationsSection";
import OnboardingSection from "./sections/OnboardingSection";
import PaymentsSection from "./sections/PaymentsSection";
import SecuritySection from "./sections/SecuritySection";
import SubscriptionSection from "./sections/SubscriptionSection";

/**
 * The bento grid.
 *   mobile   1 column
 *   tablet   6 columns (md)   tiles are full width or half width
 *   desktop  12 columns (xl)  General is a tall tile beside Maintenance and Onboarding
 *
 * Tailwind only generates classes it can read as whole strings, so every
 * span is written out in full here.
 */
export const GRID = "grid grid-cols-1 gap-4 md:grid-cols-6 md:gap-5 xl:grid-cols-12 xl:grid-flow-dense";

export const TILES = [
  { key: "general", Component: GeneralSection, span: "md:col-span-6 xl:col-span-8 xl:row-span-2" },
  { key: "maintenance", Component: MaintenanceSection, span: "md:col-span-3 xl:col-span-4" },
  { key: "onboarding", Component: OnboardingSection, span: "md:col-span-3 xl:col-span-4" },
  { key: "security", Component: SecuritySection, span: "md:col-span-6 xl:col-span-7" },
  { key: "subscription", Component: SubscriptionSection, span: "md:col-span-3 xl:col-span-5" },
  { key: "billing", Component: BillingSection, span: "md:col-span-3 xl:col-span-4" },
  { key: "payments", Component: PaymentsSection, span: "md:col-span-3 xl:col-span-4" },
  { key: "limits", Component: LimitsSection, span: "md:col-span-3 xl:col-span-4" },
  { key: "notifications", Component: NotificationsSection, span: "md:col-span-6 xl:col-span-6" },
  { key: "dataRetention", Component: DataRetentionSection, span: "md:col-span-3 xl:col-span-3" },
  { key: "legal", Component: LegalSection, span: "md:col-span-3 xl:col-span-3" },
  { key: "ai", Component: AiModelsSection, span: "md:col-span-6 xl:col-span-12" },
];
