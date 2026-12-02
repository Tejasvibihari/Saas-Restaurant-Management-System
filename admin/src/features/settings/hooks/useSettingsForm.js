import { useCallback, useMemo, useState } from "react";
import {
  buildPatch,
  countBySection,
  diffDraft,
  getIn,
  setIn,
  toDraft,
  validateDraft,
} from "./settingsModel";

/**
 * Editable copy of the admin settings.
 */
export default function useSettingsForm(settings) {
  const baseline = useMemo(() => toDraft(settings), [settings]);
  const [draft, setDraft] = useState(baseline);
  const [seenBaseline, setSeenBaseline] = useState(baseline);

  if (seenBaseline !== baseline) {
    setSeenBaseline(baseline);
    setDraft(baseline);
  }

  const changedPaths = useMemo(() => diffDraft(baseline, draft), [baseline, draft]);
  const changed = useMemo(() => new Set(changedPaths), [changedPaths]);
  const errors = useMemo(() => validateDraft(draft, changedPaths), [draft, changedPaths]);
  const patch = useMemo(() => buildPatch(draft, changedPaths), [draft, changedPaths]);
  const dirtyBySection = useMemo(() => countBySection(changedPaths), [changedPaths]);

  const get = useCallback((path, fallback = "") => getIn(draft, path) ?? fallback, [draft]);
  const set = useCallback((path, value) => setDraft((d) => setIn(d, path, value)), []);
  const isChanged = useCallback((path) => changed.has(path), [changed]);
  const discard = useCallback(() => setDraft(baseline), [baseline]);

  return {
    get,
    set,
    isChanged,
    discard,
    errors,
    patch,
    dirtyBySection,
    dirtyCount: changedPaths.length,
    hasErrors: Object.keys(errors).length > 0,
  };
}
