import useAuth from "../../features/auth/hooks/useAuth";
import useTheme from "../../hooks/useTheme";
import apiClient from "../../lib/apiClient";
import cx from "../../lib/cx";
import Icon from "./Icon";
import Pressable from "./Pressable";

/** Dark / light switch. Sun and moon cross-rotate when the theme changes. */
export default function ThemeToggle({ className = "" }) {
  const { isDark, toggleTheme } = useTheme();
  const { user } = useAuth();
  const label = isDark ? "Switch to light theme" : "Switch to dark theme";

  const handleToggle = () => {
    const nextTheme = isDark ? "light" : "dark";
    toggleTheme();
    const isOwner =
      user?.userType === "admin" || (!user?.userType && user?.role === "admin");
    if (isOwner) {
      apiClient
        .patch("/api/v1/admin/settings", { appearance: { theme: nextTheme } })
        .catch(() => {});
    }
  };

  return (
    <Pressable
      onClick={handleToggle}
      aria-label={label}
      title={label}
      className={cx(
        "flex size-10 items-center justify-center overflow-hidden rounded-full border border-subtle bg-card-2 text-secondary",
        "transition-[background-color,color,transform] duration-150 hover:bg-elevated hover:text-primary active:scale-95",
        "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent",
        className,
      )}
    >
      <span className="relative size-5">
        <Icon
          name="sun"
          className={cx(
            "absolute size-5 transition-all duration-300",
            isDark ? "rotate-90 scale-0 opacity-0" : "rotate-0 scale-100 opacity-100",
          )}
        />
        <Icon
          name="moon"
          className={cx(
            "absolute size-5 transition-all duration-300",
            isDark ? "rotate-0 scale-100 opacity-100" : "-rotate-90 scale-0 opacity-0",
          )}
        />
      </span>
    </Pressable>
  );
}
