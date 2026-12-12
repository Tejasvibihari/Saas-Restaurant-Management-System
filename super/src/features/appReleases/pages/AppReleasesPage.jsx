import { useMemo, useState } from "react";
import Button from "../../../components/ui/Button";
import DashboardCard from "../../../components/ui/DashboardCard";
import Icon from "../../../components/ui/Icon";
import NoticeCard from "../../../components/ui/NoticeCard";
import PageHeader from "../../../components/ui/PageHeader";
import Pressable from "../../../components/ui/Pressable";
import Segmented from "../../../components/ui/Segmented";
import Spinner from "../../../components/ui/Spinner";
import StatusBadge from "../../../components/ui/StatusBadge";
import Switch from "../../../components/ui/Switch";
import useConfirm from "../../../hooks/useConfirm";
import useToast from "../../../hooks/useToast";
import ReleaseFormModal from "../components/ReleaseFormModal";
import { PLATFORM_LABEL, PLATFORM_OPTIONS } from "../constants";
import useAppReleases from "../hooks/useAppReleases";

const FILTER_OPTIONS = [{ value: "all", label: "All" }, ...PLATFORM_OPTIONS];

const formatDate = (value) =>
  new Date(value).toLocaleString(undefined, {
    day: "numeric",
    month: "short",
    year: "numeric",
    hour: "numeric",
    minute: "2-digit",
  });

const isLive = (release, now) => release.isActive && new Date(release.releasedAt) <= now;

/** Releases are sorted by app, platform, newest version: group in that order. */
function groupReleases(list) {
  const groups = [];
  for (const release of list) {
    const key = `${release.app}:${release.platform}`;
    const last = groups[groups.length - 1];
    if (last && last.key === key) last.items.push(release);
    else groups.push({ key, app: release.app, platform: release.platform, items: [release] });
  }
  return groups;
}

function ReleaseRow({ release, now, busy, onEdit, onDelete, onToggle }) {
  const scheduled = release.isActive && new Date(release.releasedAt) > now;
  const label = `v${release.version}`;

  return (
    <li className="flex flex-col gap-3 px-4 py-4 sm:flex-row sm:items-center sm:gap-5 sm:px-6">
      <div className="min-w-0 flex-1">
        <div className="flex flex-wrap items-center gap-2">
          <span className="font-mono text-[15px] font-semibold text-primary">{label}</span>
          {release.buildNumber !== null && (
            <span className="font-mono text-xs text-secondary">build {release.buildNumber}</span>
          )}
          {release.updateType === "force" ? (
            <StatusBadge variant="warning" icon="lock">Force</StatusBadge>
          ) : (
            <StatusBadge variant="accent">Optional</StatusBadge>
          )}
          {!release.isActive && <StatusBadge>Inactive</StatusBadge>}
          {scheduled && <StatusBadge variant="neutral" dot>Scheduled</StatusBadge>}
        </div>
        {release.title && <p className="mt-1 truncate text-[13px] text-primary">{release.title}</p>}
        <p className="mt-0.5 text-xs text-secondary">
          {scheduled ? "Goes live" : "Released"} {formatDate(release.releasedAt)}
        </p>
      </div>

      <div className="flex items-center gap-2">
        <Switch
          aria-label={`${label} active`}
          checked={release.isActive}
          busy={busy}
          onChange={() => onToggle(release)}
        />
        <Pressable
          aria-label={`Edit ${label}`}
          onClick={() => onEdit(release)}
          burst={{ opacity: 0.5 }}
          className="flex size-9 items-center justify-center rounded-full text-secondary transition-colors hover:bg-card-2 hover:text-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
        >
          <Icon name="edit" className="size-4" />
        </Pressable>
        <Pressable
          aria-label={`Delete ${label}`}
          onClick={() => onDelete(release)}
          burst={{ opacity: 0.5 }}
          className="flex size-9 items-center justify-center rounded-full text-secondary transition-colors hover:bg-error/10 hover:text-error focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
        >
          <Icon name="trash" className="size-4" />
        </Pressable>
      </div>
    </li>
  );
}

/**
 * Mobile app releases (/api/v1/super-admin/app-releases). The mobile app's
 * launch-time version check (/api/v1/public/app-version/check) reads this list.
 */
export default function AppReleasesPage() {
  const { releases, status, error, reload, create, update, remove } = useAppReleases();
  const confirm = useConfirm();
  const toast = useToast();

  const [platform, setPlatform] = useState("all");
  const [editor, setEditor] = useState(null); // null | { release?, defaults? }
  const [busyIds, setBusyIds] = useState(() => new Set());

  // Re-read whenever the list changes, so a just-published release shows as live.
  const [now, setNow] = useState(() => new Date());

  const refreshNow = () => setNow(new Date());

  const visible = useMemo(
    () => (platform === "all" ? releases : releases.filter((r) => r.platform === platform)),
    [releases, platform],
  );
  const groups = useMemo(() => groupReleases(visible), [visible]);

  const setBusy = (id, on) =>
    setBusyIds((current) => {
      const next = new Set(current);
      if (on) next.add(id);
      else next.delete(id);
      return next;
    });

  const openCreate = (group) => {
    const source = group?.items.find((r) => r.storeUrl);
    setEditor({
      defaults: group
        ? { app: group.app, platform: group.platform, storeUrl: source?.storeUrl ?? "" }
        : platform !== "all"
          ? { platform }
          : undefined,
    });
  };

  const handleSave = async (payload) => {
    if (editor?.release) {
      await update(editor.release._id, payload);
      toast.success(`Saved v${payload.version}`);
    } else {
      await create(payload);
      toast.success(`Published v${payload.version} for ${PLATFORM_LABEL[payload.platform]}`);
    }
    refreshNow();
    setEditor(null);
  };

  const handleDelete = (release) =>
    confirm({
      tone: "danger",
      title: `Delete v${release.version}?`,
      message:
        "Installed apps will stop being told about this release. To pause it without losing it, switch it off instead.",
      confirmLabel: "Delete release",
      cancelLabel: "Keep it",
      loadingLabel: "Deleting…",
      onConfirm: () => remove(release._id),
    }).then((deleted) => {
      if (deleted) toast.success(`Deleted v${release.version}`);
    });

  const handleToggle = async (release) => {
    const turningOn = !release.isActive;
    if (turningOn && release.updateType === "force") {
      const ok = await confirm({
        tone: "warning",
        title: `Turn on force update v${release.version}?`,
        message: "Every install older than this version will be blocked until it updates.",
        confirmLabel: "Turn on",
        cancelLabel: "Cancel",
      });
      if (!ok) return;
    }

    setBusy(release._id, true);
    try {
      await update(release._id, { isActive: turningOn });
      refreshNow();
      toast.success(`v${release.version} is now ${turningOn ? "active" : "inactive"}`);
    } catch (err) {
      toast.error(err.message);
    } finally {
      setBusy(release._id, false);
    }
  };

  const newRelease = (
    <Button leftIcon={<Icon name="plus" className="size-4" />} onClick={() => openCreate()}>
      New release
    </Button>
  );

  return (
    <>
      <PageHeader
        title="App releases"
        description="Publish mobile app versions and choose whether installs must update."
        actions={status === "ready" && releases.length > 0 ? newRelease : null}
      />

      {status === "loading" && (
        <div className="flex justify-center py-20 text-secondary">
          <Spinner size="lg" />
        </div>
      )}

      {status === "error" && (
        <NoticeCard
          tone="error"
          title="Couldn't load app releases"
          message={error}
          actionLabel="Try again"
          actionIcon="refresh"
          onAction={reload}
        />
      )}

      {status === "ready" && releases.length === 0 && (
        <NoticeCard
          icon="phone"
          title="No releases yet"
          message="Add the version that's live on the store now. When you ship a new build, add it here and pick Optional or Force."
          actionLabel="Add a release"
          actionIcon="plus"
          onAction={() => openCreate()}
        />
      )}

      {status === "ready" && releases.length > 0 && (
        <>
          <div className="mb-6">
            <Segmented label="Platform" value={platform} options={FILTER_OPTIONS} onChange={setPlatform} />
          </div>

          {groups.length === 0 ? (
            <NoticeCard
              icon="search"
              title={`No ${PLATFORM_LABEL[platform]} releases`}
              message="Add one, or switch the filter back to All."
              actionLabel="Add a release"
              actionIcon="plus"
              onAction={() => openCreate()}
            />
          ) : (
            <div className="space-y-6">
              {groups.map((group) => {
                const live = group.items.filter((r) => isLive(r, now));
                const latest = live[0];
                const minimum = live.find((r) => r.updateType === "force");
                return (
                  <DashboardCard key={group.key} as="section" padding="none" burst={false}>
                    <header className="flex flex-wrap items-center justify-between gap-3 border-b border-subtle px-4 py-4 sm:px-6">
                      <div className="min-w-0">
                        <h2 className="flex items-center gap-2 text-base font-semibold text-primary">
                          <Icon name="phone" className="size-4 text-secondary" />
                          {PLATFORM_LABEL[group.platform]}
                          <span className="font-mono text-xs font-normal text-secondary">{group.app}</span>
                        </h2>
                        <p className="mt-1 text-xs text-secondary">
                          Latest live:{" "}
                          <span className="font-mono text-primary">{latest ? `v${latest.version}` : "none"}</span>
                          {" · "}Minimum supported:{" "}
                          <span className="font-mono text-primary">
                            {minimum ? `v${minimum.version}` : "any version"}
                          </span>
                        </p>
                      </div>
                      <Button
                        size="sm"
                        variant="secondary"
                        leftIcon={<Icon name="plus" className="size-4" />}
                        onClick={() => openCreate(group)}
                      >
                        Add version
                      </Button>
                    </header>
                    <ul className="divide-y divide-subtle">
                      {group.items.map((release) => (
                        <ReleaseRow
                          key={release._id}
                          release={release}
                          now={now}
                          busy={busyIds.has(release._id)}
                          onEdit={(item) => setEditor({ release: item })}
                          onDelete={handleDelete}
                          onToggle={handleToggle}
                        />
                      ))}
                    </ul>
                  </DashboardCard>
                );
              })}
            </div>
          )}
        </>
      )}

      {editor && (
        <ReleaseFormModal
          key={editor.release?._id ?? "new"}
          release={editor.release}
          defaults={editor.defaults}
          onSave={handleSave}
          onClose={() => setEditor(null)}
        />
      )}
    </>
  );
}
