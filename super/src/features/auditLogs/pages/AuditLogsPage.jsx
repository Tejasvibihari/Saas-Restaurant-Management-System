import { useCallback, useEffect, useId, useState } from "react";
import Button from "../../../components/ui/Button";
import DashboardCard from "../../../components/ui/DashboardCard";
import Icon from "../../../components/ui/Icon";
import { inputBase, inputState } from "../../../components/ui/inputStyles";
import Modal from "../../../components/ui/Modal";
import NoticeCard from "../../../components/ui/NoticeCard";
import PageHeader from "../../../components/ui/PageHeader";
import Spinner from "../../../components/ui/Spinner";
import StatusBadge from "../../../components/ui/StatusBadge";
import useToast from "../../../hooks/useToast";
import axiosClient from "../../../lib/axiosClient";
import cx from "../../../lib/cx";
import UserPagination from "../../users/components/UserPagination";

const CATEGORY_OPTIONS = [
  { value: "all", label: "All categories" },
  { value: "auth", label: "Auth & Security" },
  { value: "features", label: "Features" },
  { value: "plans", label: "Plans" },
  { value: "users", label: "Users & Branches" },
  { value: "subscriptions", label: "Subscriptions" },
  { value: "settings", label: "Settings" },
  { value: "releases", label: "App releases" },
  { value: "system", label: "System" },
];

const SEVERITY_OPTIONS = [
  { value: "all", label: "All severities" },
  { value: "info", label: "Info" },
  { value: "warning", label: "Warning" },
  { value: "critical", label: "Critical" },
];

const STATUS_OPTIONS = [
  { value: "all", label: "All statuses" },
  { value: "success", label: "Success" },
  { value: "failure", label: "Failure" },
];

const SEVERITY_VARIANT = {
  info: "accent",
  warning: "warning",
  critical: "error",
};

const CATEGORY_VARIANT = {
  auth: "accent",
  features: "neutral",
  plans: "neutral",
  users: "warning",
  subscriptions: "success",
  settings: "neutral",
  releases: "accent",
  system: "neutral",
};

const INITIAL_QUERY = {
  page: 1,
  limit: 20,
  search: "",
  category: "all",
  severity: "all",
  status: "all",
  fromDate: "",
  toDate: "",
  sortOrder: "desc",
};

function formatDateTime(value) {
  if (!value) return "—";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "—";
  return date.toLocaleString(undefined, {
    year: "numeric",
    month: "short",
    day: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
  });
}

export default function AuditLogsPage() {
  const searchId = useId();
  const { toast } = useToast();

  const [query, setQuery] = useState(INITIAL_QUERY);
  const [logs, setLogs] = useState([]);
  const [pagination, setPagination] = useState({
    page: 1,
    limit: 20,
    total: 0,
    totalPages: 1,
    hasPrev: false,
    hasNext: false,
  });
  const [summary, setSummary] = useState({
    allTimeTotal: 0,
    todayCount: 0,
    warningOrCriticalCount: 0,
    authCount: 0,
  });
  const [status, setStatus] = useState("loading");
  const [error, setError] = useState("");
  const [exporting, setExporting] = useState(false);
  const [selectedLog, setSelectedLog] = useState(null);

  const loadLogs = useCallback(async () => {
    setStatus("loading");
    setError("");
    try {
      const params = {
        page: query.page,
        limit: query.limit,
        sortOrder: query.sortOrder,
      };
      if (query.search.trim()) params.search = query.search.trim();
      if (query.category !== "all") params.category = query.category;
      if (query.severity !== "all") params.severity = query.severity;
      if (query.status !== "all") params.status = query.status;
      if (query.fromDate) params.fromDate = query.fromDate;
      if (query.toDate) params.toDate = query.toDate;

      const { data } = await axiosClient.get("/api/v1/super-admin/audit-logs", {
        params,
      });
      setLogs(Array.isArray(data?.logs) ? data.logs : []);
      if (data?.pagination) setPagination(data.pagination);
      if (data?.summary) setSummary(data.summary);
      setStatus("ready");
    } catch (err) {
      setError(
        err?.response?.data?.message ||
          err?.message ||
          "Couldn't load audit logs.",
      );
      setStatus("error");
    }
  }, [query]);

  useEffect(() => {
    const timer = setTimeout(() => {
      loadLogs();
    }, 150);
    return () => clearTimeout(timer);
  }, [loadLogs]);

  const updateFilter = (patch) => {
    setQuery((prev) => ({
      ...prev,
      ...patch,
      page: "page" in patch ? patch.page : 1,
    }));
  };

  const resetFilters = () => setQuery(INITIAL_QUERY);

  const hasFilters = Boolean(
    query.search ||
      query.category !== "all" ||
      query.severity !== "all" ||
      query.status !== "all" ||
      query.fromDate ||
      query.toDate,
  );

  const handleExportCsv = async () => {
    setExporting(true);
    try {
      const params = {};
      if (query.search.trim()) params.search = query.search.trim();
      if (query.category !== "all") params.category = query.category;
      if (query.severity !== "all") params.severity = query.severity;
      if (query.status !== "all") params.status = query.status;
      if (query.fromDate) params.fromDate = query.fromDate;
      if (query.toDate) params.toDate = query.toDate;

      const response = await axiosClient.get(
        "/api/v1/super-admin/audit-logs/export",
        { params, responseType: "blob" },
      );
      const url = URL.createObjectURL(new Blob([response.data]));
      const link = document.createElement("a");
      link.href = url;
      link.setAttribute(
        "download",
        `super-audit-logs-${new Date().toISOString().slice(0, 10)}.csv`,
      );
      document.body.appendChild(link);
      link.click();
      link.remove();
      URL.revokeObjectURL(url);
      toast.success("Audit logs exported as CSV.");
    } catch (err) {
      toast.error(
        err?.response?.data?.message || "Failed to export audit logs.",
      );
    } finally {
      setExporting(false);
    }
  };

  return (
    <>
      <PageHeader
        title="Audit logs"
        description="Immutable activity trail of super-admin logins, plan & feature updates, tenant actions, and platform settings."
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <Button
              variant="secondary"
              size="sm"
              onClick={handleExportCsv}
              disabled={exporting}
            >
              {exporting ? "Exporting..." : "Export CSV"}
            </Button>
            <Button
              variant="secondary"
              size="sm"
              leftIcon={<Icon name="audit" className="size-4" />}
              onClick={loadLogs}
              disabled={status === "loading"}
            >
              Refresh
            </Button>
          </div>
        }
      />

      {/* Summary KPI cards */}
      <div className="mb-6 grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <DashboardCard padding="md">
          <p className="text-xs font-medium text-secondary">Total recorded</p>
          <p className="mt-2 text-2xl font-bold tracking-tight text-primary">
            {summary.allTimeTotal}
          </p>
        </DashboardCard>
        <DashboardCard padding="md">
          <p className="text-xs font-medium text-secondary">Events today</p>
          <p className="mt-2 text-2xl font-bold tracking-tight text-primary">
            {summary.todayCount}
          </p>
        </DashboardCard>
        <DashboardCard padding="md">
          <p className="text-xs font-medium text-secondary">Auth & logins</p>
          <p className="mt-2 text-2xl font-bold tracking-tight text-accent">
            {summary.authCount}
          </p>
        </DashboardCard>
        <DashboardCard padding="md">
          <p className="text-xs font-medium text-secondary">
            Warnings & critical
          </p>
          <p className="mt-2 text-2xl font-bold tracking-tight text-warning">
            {summary.warningOrCriticalCount}
          </p>
        </DashboardCard>
      </div>

      {/* Filter bar */}
      <DashboardCard padding="md" burst={false} className="mb-5">
        <div className="grid gap-3 md:grid-cols-2 lg:grid-cols-6">
          <div className="relative lg:col-span-2">
            <label htmlFor={searchId} className="sr-only">
              Search audit logs
            </label>
            <Icon
              name="search"
              className="pointer-events-none absolute left-3.5 top-1/2 size-4 -translate-y-1/2 text-secondary"
            />
            <input
              id={searchId}
              type="text"
              value={query.search}
              onChange={(e) => updateFilter({ search: e.target.value })}
              placeholder="Search actor, action, target, IP..."
              className={cx(inputBase, inputState(false), "pl-10")}
            />
          </div>

          <select
            aria-label="Category filter"
            value={query.category}
            onChange={(e) => updateFilter({ category: e.target.value })}
            className={cx(inputBase, inputState(false))}
          >
            {CATEGORY_OPTIONS.map((opt) => (
              <option key={opt.value} value={opt.value}>
                {opt.label}
              </option>
            ))}
          </select>

          <select
            aria-label="Severity filter"
            value={query.severity}
            onChange={(e) => updateFilter({ severity: e.target.value })}
            className={cx(inputBase, inputState(false))}
          >
            {SEVERITY_OPTIONS.map((opt) => (
              <option key={opt.value} value={opt.value}>
                {opt.label}
              </option>
            ))}
          </select>

          <select
            aria-label="Status filter"
            value={query.status}
            onChange={(e) => updateFilter({ status: e.target.value })}
            className={cx(inputBase, inputState(false))}
          >
            {STATUS_OPTIONS.map((opt) => (
              <option key={opt.value} value={opt.value}>
                {opt.label}
              </option>
            ))}
          </select>

          <div className="flex items-center gap-2">
            <Button
              variant="secondary"
              size="sm"
              onClick={() =>
                updateFilter({
                  sortOrder: query.sortOrder === "desc" ? "asc" : "desc",
                })
              }
              className="w-full"
            >
              {query.sortOrder === "desc" ? "Newest first" : "Oldest first"}
            </Button>
            {hasFilters && (
              <Button variant="ghost" size="sm" onClick={resetFilters}>
                Reset
              </Button>
            )}
          </div>
        </div>

        <div className="mt-3 flex flex-wrap items-center gap-3 text-xs text-secondary">
          <label className="flex items-center gap-2">
            <span>From</span>
            <input
              type="date"
              value={query.fromDate}
              onChange={(e) => updateFilter({ fromDate: e.target.value })}
              className={cx(inputBase, inputState(false), "w-auto py-1.5 text-xs")}
            />
          </label>
          <label className="flex items-center gap-2">
            <span>To</span>
            <input
              type="date"
              value={query.toDate}
              onChange={(e) => updateFilter({ toDate: e.target.value })}
              className={cx(inputBase, inputState(false), "w-auto py-1.5 text-xs")}
            />
          </label>
        </div>
      </DashboardCard>

      {error && (
        <NoticeCard variant="error" title="Could not load audit logs" className="mb-5">
          {error}
        </NoticeCard>
      )}

      {status === "loading" && logs.length === 0 ? (
        <DashboardCard padding="lg" className="flex items-center justify-center py-16">
          <Spinner size="md" label="Loading audit logs..." />
        </DashboardCard>
      ) : logs.length === 0 ? (
        <DashboardCard padding="lg" className="py-14 text-center">
          <p className="text-sm font-medium text-primary">No audit log entries found</p>
          <p className="mt-1 text-xs text-secondary">
            {hasFilters
              ? "Try clearing or adjusting your active filters."
              : "Super-admin actions will appear here automatically."}
          </p>
        </DashboardCard>
      ) : (
        <>
          <DashboardCard padding="none" burst={false} className="overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full min-w-[920px] border-collapse text-left">
                <thead>
                  <tr className="border-b border-subtle bg-card-2/60">
                    <th className="px-5 py-3.5 text-[11px] font-semibold uppercase tracking-wider text-secondary">
                      Timestamp
                    </th>
                    <th className="px-4 py-3.5 text-[11px] font-semibold uppercase tracking-wider text-secondary">
                      Actor
                    </th>
                    <th className="px-4 py-3.5 text-[11px] font-semibold uppercase tracking-wider text-secondary">
                      Category & Action
                    </th>
                    <th className="px-4 py-3.5 text-[11px] font-semibold uppercase tracking-wider text-secondary">
                      Summary
                    </th>
                    <th className="px-4 py-3.5 text-[11px] font-semibold uppercase tracking-wider text-secondary">
                      Severity
                    </th>
                    <th className="px-4 py-3.5 text-[11px] font-semibold uppercase tracking-wider text-secondary">
                      IP
                    </th>
                    <th className="px-5 py-3.5 text-right text-[11px] font-semibold uppercase tracking-wider text-secondary">
                      Details
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-subtle text-sm">
                  {logs.map((log) => (
                    <tr
                      key={log.id}
                      className="transition-colors hover:bg-card-2/40"
                    >
                      <td className="whitespace-nowrap px-5 py-3.5 text-xs text-secondary">
                        {formatDateTime(log.createdAt)}
                      </td>
                      <td className="px-4 py-3.5">
                        <div className="font-medium text-primary">
                          {log.actorName || "Super Admin"}
                        </div>
                        {log.actorEmail && (
                          <div className="text-xs text-secondary">
                            {log.actorEmail}
                          </div>
                        )}
                      </td>
                      <td className="px-4 py-3.5">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <StatusBadge
                            variant={CATEGORY_VARIANT[log.category] ?? "neutral"}
                          >
                            {log.category}
                          </StatusBadge>
                          <code className="rounded bg-card-2 px-1.5 py-0.5 text-[11px] text-primary">
                            {log.action}
                          </code>
                        </div>
                      </td>
                      <td className="max-w-xs px-4 py-3.5 text-xs text-primary">
                        <p className="line-clamp-2">{log.summary}</p>
                        {log.targetLabel && (
                          <p className="mt-0.5 truncate text-[11px] text-secondary">
                            Target: {log.targetLabel}
                          </p>
                        )}
                      </td>
                      <td className="px-4 py-3.5">
                        <div className="flex items-center gap-1.5">
                          <StatusBadge
                            variant={SEVERITY_VARIANT[log.severity] ?? "neutral"}
                            dot
                          >
                            {log.severity}
                          </StatusBadge>
                          {log.status === "failure" && (
                            <StatusBadge variant="error">failure</StatusBadge>
                          )}
                        </div>
                      </td>
                      <td className="whitespace-nowrap px-4 py-3.5 font-mono text-xs text-secondary">
                        {log.ipAddress || "—"}
                      </td>
                      <td className="px-5 py-3.5 text-right">
                        <Button
                          variant="secondary"
                          size="sm"
                          onClick={() => setSelectedLog(log)}
                        >
                          Inspect
                        </Button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </DashboardCard>

          <UserPagination
            pagination={pagination}
            disabled={status === "loading"}
            onPageChange={(nextPage) => updateFilter({ page: nextPage })}
          />
        </>
      )}

      <Modal
        open={Boolean(selectedLog)}
        onClose={() => setSelectedLog(null)}
        labelledBy="audit-log-detail-title"
        size="lg"
      >
        {selectedLog && (
          <div className="p-6">
            <div className="flex items-start justify-between gap-4 border-b border-subtle pb-4">
              <div>
                <h2
                  id="audit-log-detail-title"
                  className="text-lg font-semibold text-primary"
                >
                  Audit Event Details
                </h2>
                <p className="mt-1 text-xs text-secondary">
                  {formatDateTime(selectedLog.createdAt)}
                </p>
              </div>
              <Button
                variant="ghost"
                size="sm"
                onClick={() => setSelectedLog(null)}
                aria-label="Close details"
              >
                <Icon name="close" className="size-4" />
              </Button>
            </div>

            <div className="mt-4 grid gap-3 text-xs sm:grid-cols-2">
              <div className="rounded-xl border border-subtle bg-card-2 p-3">
                <span className="text-secondary">Action</span>
                <p className="mt-1 font-mono font-semibold text-primary">
                  {selectedLog.action}
                </p>
              </div>
              <div className="rounded-xl border border-subtle bg-card-2 p-3">
                <span className="text-secondary">Category / Severity</span>
                <div className="mt-1 flex items-center gap-2">
                  <StatusBadge variant={CATEGORY_VARIANT[selectedLog.category] ?? "neutral"}>
                    {selectedLog.category}
                  </StatusBadge>
                  <StatusBadge
                    variant={SEVERITY_VARIANT[selectedLog.severity] ?? "neutral"}
                    dot
                  >
                    {selectedLog.severity}
                  </StatusBadge>
                </div>
              </div>
              <div className="rounded-xl border border-subtle bg-card-2 p-3">
                <span className="text-secondary">Actor</span>
                <p className="mt-1 font-medium text-primary">
                  {selectedLog.actorName || "Super Admin"}
                </p>
                {selectedLog.actorEmail && (
                  <p className="text-secondary">{selectedLog.actorEmail}</p>
                )}
              </div>
              <div className="rounded-xl border border-subtle bg-card-2 p-3">
                <span className="text-secondary">Target</span>
                <p className="mt-1 font-medium text-primary">
                  {selectedLog.targetType || "—"}
                  {selectedLog.targetLabel ? ` · ${selectedLog.targetLabel}` : ""}
                </p>
                {selectedLog.targetId && (
                  <p className="font-mono text-[11px] text-secondary">
                    ID: {selectedLog.targetId}
                  </p>
                )}
              </div>
              <div className="rounded-xl border border-subtle bg-card-2 p-3 sm:col-span-2">
                <span className="text-secondary">Summary</span>
                <p className="mt-1 text-sm text-primary">{selectedLog.summary}</p>
              </div>
              <div className="rounded-xl border border-subtle bg-card-2 p-3">
                <span className="text-secondary">IP Address</span>
                <p className="mt-1 font-mono text-primary">
                  {selectedLog.ipAddress || "—"}
                </p>
              </div>
              <div className="rounded-xl border border-subtle bg-card-2 p-3">
                <span className="text-secondary">User Agent</span>
                <p className="mt-1 break-all text-primary">
                  {selectedLog.userAgent || "—"}
                </p>
              </div>
            </div>

            {selectedLog.metadata && (
              <div className="mt-4">
                <p className="mb-1.5 text-xs font-semibold uppercase tracking-wider text-secondary">
                  Metadata Payload
                </p>
                <pre className="max-h-56 overflow-auto rounded-xl border border-subtle bg-card-2 p-3 font-mono text-xs text-primary">
                  {JSON.stringify(selectedLog.metadata, null, 2)}
                </pre>
              </div>
            )}

            <div className="mt-5 flex justify-end">
              <Button variant="secondary" size="sm" onClick={() => setSelectedLog(null)}>
                Close
              </Button>
            </div>
          </div>
        )}
      </Modal>
    </>
  );
}
