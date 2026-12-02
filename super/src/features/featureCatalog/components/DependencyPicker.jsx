import { useId, useMemo, useState } from "react";
import Icon from "../../../components/ui/Icon";
import { inputBase, inputState } from "../../../components/ui/inputStyles";
import Pressable from "../../../components/ui/Pressable";
import useTheme from "../../../hooks/useTheme";
import cx from "../../../lib/cx";
import { categoryLabel } from "../constants";

const VISIBLE_ROWS = 6;

/**
 * Pick the features that must ALSO be on in a plan for this one to work.
 *
 *   options   features that may be chosen (the caller already left out the
 *             feature itself and anything that would create a circle)
 *   value     selected keys
 *   onChange  called with the new list of keys
 */
export default function DependencyPicker({ options, byKey, value, onChange }) {
  const searchId = useId();
  const { isDark } = useTheme();
  const [query, setQuery] = useState("");

  const matches = useMemo(() => {
    const needle = query.trim().toLowerCase();
    return options.filter(
      (feature) =>
        !value.includes(feature.key) &&
        (!needle ||
          feature.name.toLowerCase().includes(needle) ||
          feature.key.includes(needle)),
    );
  }, [options, value, query]);

  const add = (key) => onChange([...value, key]);
  const remove = (key) => onChange(value.filter((item) => item !== key));

  return (
    <div className="space-y-2.5">
      {value.length > 0 && (
        <ul className="flex flex-wrap gap-1.5" aria-label="Required features">
          {value.map((key) => (
            <li key={key}>
              <Pressable
                onClick={() => remove(key)}
                aria-label={`Remove ${byKey.get(key)?.name ?? key}`}
                burst={{ opacity: 0.5 }}
                className="inline-flex items-center gap-1.5 rounded-full border border-accent/30 bg-accent/10 py-1 pl-3 pr-2 text-xs font-medium text-accent transition-colors hover:bg-accent/15 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
              >
                {byKey.get(key)?.name ?? key}
                <Icon name="close" className="size-3" />
              </Pressable>
            </li>
          ))}
        </ul>
      )}

      <div className="rounded-xl border border-subtle bg-card-2">
        <div className="relative border-b border-subtle">
          <label htmlFor={searchId} className="sr-only">
            Search features to require
          </label>
          <Icon
            name="search"
            className="pointer-events-none absolute left-3.5 top-1/2 size-4 -translate-y-1/2 text-secondary"
          />
          <input
            id={searchId}
            type="search"
            value={query}
            placeholder="Search features to require"
            autoComplete="off"
            spellCheck={false}
            onChange={(e) => setQuery(e.target.value)}
            style={{ colorScheme: isDark ? "dark" : "light" }}
            className={cx(
              inputBase,
              inputState(false),
              "h-10 rounded-b-none rounded-t-xl border-0 bg-transparent pl-10 focus:ring-0 [&::-webkit-search-cancel-button]:hidden",
            )}
          />
        </div>

        {options.length === 0 ? (
          <p className="px-3.5 py-3 text-xs text-secondary">
            There are no other features to depend on yet.
          </p>
        ) : matches.length === 0 ? (
          <p className="px-3.5 py-3 text-xs text-secondary">
            {query ? "No feature matches your search." : "Every available feature is already selected."}
          </p>
        ) : (
          <ul
            className="overflow-y-auto p-1"
            style={{ maxHeight: `${VISIBLE_ROWS * 2.75}rem` }}
          >
            {matches.map((feature) => (
              <li key={feature.key}>
                <Pressable
                  onClick={() => add(feature.key)}
                  burst={{ opacity: 0.4 }}
                  className="flex h-11 w-full items-center justify-between gap-3 rounded-lg px-2.5 text-left transition-colors hover:bg-elevated focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
                >
                  <span className="min-w-0">
                    <span className="block truncate text-[13px] font-medium text-primary">
                      {feature.name}
                      {!feature.isActive && (
                        <span className="ml-2 text-[11px] font-normal text-secondary">Inactive</span>
                      )}
                    </span>
                    <span className="block truncate font-mono text-[11px] text-secondary">
                      {feature.key}
                    </span>
                  </span>
                  <span className="flex shrink-0 items-center gap-2 text-[11px] text-secondary">
                    {categoryLabel(feature.category)}
                    <Icon name="plus" className="size-3.5 text-accent" />
                  </span>
                </Pressable>
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}
