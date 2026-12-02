import AppearanceSection from "./sections/AppearanceSection";
import BillingSection from "./sections/BillingSection";
import GeneralSection from "./sections/GeneralSection";
import NotificationsSection from "./sections/NotificationsSection";
import OperationsSection from "./sections/OperationsSection";
import SecuritySection from "./sections/SecuritySection";

export const GRID = "grid grid-cols-1 gap-4 xl:grid-cols-12 xl:gap-5";

export const TILES = [
  { key: "appearance", Component: AppearanceSection, span: "xl:col-span-7" },
  { key: "general", Component: GeneralSection, span: "xl:col-span-5" },
  { key: "operations", Component: OperationsSection, span: "xl:col-span-6" },
  { key: "notifications", Component: NotificationsSection, span: "xl:col-span-6" },
  { key: "security", Component: SecuritySection, span: "xl:col-span-6" },
  { key: "billing", Component: BillingSection, span: "xl:col-span-6" },
];
