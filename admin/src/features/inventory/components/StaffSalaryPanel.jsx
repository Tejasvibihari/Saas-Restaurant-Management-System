import { useCallback, useEffect, useState } from "react";
import Button from "../../../components/ui/Button";
import DashboardCard from "../../../components/ui/DashboardCard";
import Icon from "../../../components/ui/Icon";
import Modal from "../../../components/ui/Modal";
import Spinner from "../../../components/ui/Spinner";
import StatusBadge from "../../../components/ui/StatusBadge";
import useConfirm from "../../../hooks/useConfirm";
import cx from "../../../lib/cx";
import inventoryApi from "../api/inventoryApi";
import { formatCurrency } from "../inventoryConfig";
import { EmptyState, FieldLabel, ModalHeader, Notice, TextInput } from "./InventoryShared";

const TZ = Intl.DateTimeFormat().resolvedOptions().timeZone;

/**
 * "Salary day" view: for every staff member, how much cash they took today, this month and
 * last month, and how much is still to be cut from their salary — with one button to settle it.
 */
export default function StaffSalaryPanel({ scopeParams, canUpdate, refreshKey, onChanged, compact = false }) {
  const confirm = useConfirm();
  const [data, setData] = useState(null);
  const [error, setError] = useState("");
  const [deducting, setDeducting] = useState(null); // staff row
  const [notice, setNotice] = useState("");
  const scopeKey = JSON.stringify(scopeParams);

  const load = useCallback(async () => {
    try {
      const res = await inventoryApi.staffCashSummary({ ...JSON.parse(scopeKey), tz: TZ });
      setData(res);
      setError("");
    } catch (err) {
      setError(err?.message || "Couldn't load staff cash.");
    }
  }, [scopeKey]);

  useEffect(() => {
    load();
  }, [load, refreshKey]);

  const undo = async (row, month) => {
    const ok = await confirm({
      title: `Undo ${month.label} salary deduction?`,
      message: `${row.staffName}'s ${formatCurrency(
        month.key === data.months.thisMonth.key ? row.deductedThisMonthSalary : row.deductedLastMonthSalary,
      )} will go back to "pending". Use this only if the salary was not actually cut.`,
      confirmLabel: "Undo deduction",
      destructive: true,
    });
    if (!ok) return;
    try {
      await inventoryApi.undoSalary({
        branchId: row.branchId,
        staffId: row.staffId,
        staffName: row.staffName,
        salaryMonth: month.key,
      });
      setNotice(`Deduction undone for ${row.staffName}.`);
      load();
      onChanged?.();
    } catch (err) {
      setError(err?.message || "Couldn't undo.");
    }
  };

  if (!data && !error) {
    return (
      <DashboardCard className="flex items-center justify-center gap-2 py-12 text-sm text-secondary">
        <Spinner /> Loading staff cash…
      </DashboardCard>
    );
  }

  const rows = (data?.staff ?? []).filter(
    (r) => !compact || r.pendingTotal > 0 || r.thisMonth > 0 || r.lastMonth > 0,
  );
  const months = data?.months;
  const t = data?.totals ?? {};
  const showBranch = !data?.scope?.branchId;

  return (
    <DashboardCard padding="none" burst={false}>
      <div className="flex flex-wrap items-start justify-between gap-3 border-b border-subtle px-5 py-4">
        <div>
          <h2 className="text-sm font-semibold text-primary">Staff cash &amp; salary deduction</h2>
          <p className="text-xs text-secondary">
            Money staff took as advance. On salary day, press <strong className="text-primary">Deduct from salary</strong> —
            pay them their salary minus the amount shown.
          </p>
        </div>
        {data && (
          <StatusBadge variant={t.pendingTotal > 0 ? "warning" : "success"} dot>
            {t.pendingTotal > 0 ? `${formatCurrency(t.pendingTotal)} to deduct` : "Nothing pending"}
          </StatusBadge>
        )}
      </div>

      {error && <Notice tone="error" className="m-4" onClose={() => setError("")}>{error}</Notice>}
      {notice && <Notice tone="success" className="m-4" onClose={() => setNotice("")}>{notice}</Notice>}

      {data && (
        <section className="grid grid-cols-2 gap-px border-b border-subtle bg-subtle sm:grid-cols-4">
          {[
            { label: "Taken today", value: t.today },
            { label: `Taken in ${months.thisMonth.label}`, value: t.thisMonth },
            { label: `Taken in ${months.lastMonth.label}`, value: t.lastMonth },
            { label: "Still to deduct (all)", value: t.pendingTotal, tone: t.pendingTotal > 0 ? "text-warning" : "text-success" },
          ].map((s) => (
            <div key={s.label} className="bg-card px-5 py-3">
              <p className="truncate text-[11px] text-secondary">{s.label}</p>
              <p className={cx("mt-0.5 text-lg font-semibold tabular-nums", s.tone || "text-primary")}>{formatCurrency(s.value)}</p>
            </div>
          ))}
        </section>
      )}

      {data && rows.length === 0 ? (
        <EmptyState icon="user" title="No staff cash this month or last month">
          When you give cash to a staff member (Stock → Staff cash), it appears here for salary day.
        </EmptyState>
      ) : (
        data && (
          <>
            {/* Header for wide screens */}
            <div className="hidden grid-cols-[minmax(0,1.6fr)_repeat(4,minmax(0,1fr))_minmax(170px,auto)] gap-3 border-b border-subtle bg-card-2/50 px-5 py-2.5 text-[11px] font-semibold uppercase tracking-wider text-secondary lg:grid">
              <span>Staff</span>
              <span className="text-right">Today</span>
              <span className="text-right">{months.thisMonth.label}</span>
              <span className="text-right">{months.lastMonth.label}</span>
              <span className="text-right">To deduct</span>
              <span className="text-right">Salary</span>
            </div>
            <ul className="divide-y divide-subtle">
              {rows.map((r) => (
                <li
                  key={r.key}
                  className="grid grid-cols-2 gap-x-3 gap-y-2 px-5 py-3.5 lg:grid-cols-[minmax(0,1.6fr)_repeat(4,minmax(0,1fr))_minmax(170px,auto)] lg:items-center"
                >
                  <div className="col-span-2 min-w-0 lg:col-span-1">
                    <p className="truncate text-[14px] font-semibold text-primary">{r.staffName}</p>
                    <p className="truncate text-[11px] capitalize text-secondary">
                      {[r.staffRole, showBranch ? r.branchName : ""].filter(Boolean).join(" · ") || "Staff"}
                    </p>
                  </div>
                  {[
                    { label: "Today", value: r.today },
                    { label: months.thisMonth.label, value: r.thisMonth },
                    { label: months.lastMonth.label, value: r.lastMonth },
                  ].map((c) => (
                    <p key={c.label} className="flex justify-between text-xs lg:block lg:text-right">
                      <span className="text-secondary lg:hidden">{c.label}</span>
                      <span className={cx("tabular-nums", c.value > 0 ? "font-semibold text-primary" : "text-secondary")}>
                        {formatCurrency(c.value)}
                      </span>
                    </p>
                  ))}
                  <p className="flex justify-between text-xs lg:block lg:text-right">
                    <span className="text-secondary lg:hidden">To deduct</span>
                    <span className={cx("text-[14px] font-semibold tabular-nums", r.pendingTotal > 0 ? "text-warning" : "text-secondary")}>
                      {formatCurrency(r.pendingTotal)}
                    </span>
                  </p>
                  <div className="col-span-2 flex flex-wrap items-center justify-end gap-1.5 lg:col-span-1">
                    {r.deductedThisMonthSalary > 0 && (
                      <button type="button" onClick={() => canUpdate && undo(r, months.thisMonth)} title={canUpdate ? "Tap to undo" : undefined}>
                        <StatusBadge variant="success" icon="check">
                          {formatCurrency(r.deductedThisMonthSalary)} cut · {months.thisMonth.label}
                        </StatusBadge>
                      </button>
                    )}
                    {r.deductedLastMonthSalary > 0 && (
                      <button type="button" onClick={() => canUpdate && undo(r, months.lastMonth)} title={canUpdate ? "Tap to undo" : undefined}>
                        <StatusBadge variant="success" icon="check">
                          {formatCurrency(r.deductedLastMonthSalary)} cut · {months.lastMonth.label}
                        </StatusBadge>
                      </button>
                    )}
                    {canUpdate && r.pendingTotal > 0 && (
                      <Button size="sm" onClick={() => setDeducting(r)}>
                        Deduct from salary
                      </Button>
                    )}
                    {r.pendingTotal <= 0 && r.deductedThisMonthSalary <= 0 && r.deductedLastMonthSalary <= 0 && (
                      <span className="text-[11px] text-secondary">Nothing to deduct</span>
                    )}
                  </div>
                </li>
              ))}
            </ul>
          </>
        )
      )}

      <Modal open={Boolean(deducting)} onClose={() => setDeducting(null)} size="sm">
        {deducting && (
          <DeductForm
            row={deducting}
            months={months}
            onClose={() => setDeducting(null)}
            onDone={(res) => {
              setDeducting(null);
              setNotice(
                `${formatCurrency(res.total)} marked as deducted from ${res.staffName}'s ${res.salaryMonthLabel} salary (${res.count} record${res.count === 1 ? "" : "s"}).`,
              );
              load();
              onChanged?.();
            }}
          />
        )}
      </Modal>
    </DashboardCard>
  );
}

function DeductForm({ row, months, onClose, onDone }) {
  // Salaries are usually paid at the start of the next month, so default to last month in the first 10 days.
  const [month, setMonth] = useState(() => (new Date().getDate() <= 10 ? months.lastMonth.key : months.thisMonth.key));
  const [include, setInclude] = useState("upto_month");
  const [salary, setSalary] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  const monthLabel = month === months.thisMonth.key ? months.thisMonth.label : months.lastMonth.label;
  const amount =
    include === "all" || month === months.thisMonth.key ? row.pendingTotal : row.pendingLastMonthAndBefore;
  const salaryNum = Number(salary) || 0;

  const submit = async (e) => {
    e.preventDefault();
    if (!(amount > 0)) {
      setError(`Nothing pending up to ${monthLabel}. Choose "Everything pending" to include this month's cash.`);
      return;
    }
    setSaving(true);
    setError("");
    try {
      const res = await inventoryApi.settleSalary({
        branchId: row.branchId,
        staffId: row.staffId,
        staffName: row.staffName,
        salaryMonth: month,
        include,
        tz: TZ,
      });
      onDone(res);
    } catch (err) {
      setError(err?.message || "Couldn't save.");
    } finally {
      setSaving(false);
    }
  };

  return (
    <form onSubmit={submit} className="flex min-h-0 flex-1 flex-col">
      <ModalHeader title={`Deduct from ${row.staffName}'s salary`} subtitle="Settle staff cash while paying salary." onClose={onClose} disabled={saving} />
      <div className="min-h-0 flex-1 space-y-4 overflow-y-auto px-5 py-4">
        {error && <Notice tone="error">{error}</Notice>}

        <div>
          <FieldLabel>Which month's salary are you paying?</FieldLabel>
          <div className="grid grid-cols-2 gap-2">
            {[months.lastMonth, months.thisMonth].map((m) => (
              <button
                key={m.key}
                type="button"
                onClick={() => setMonth(m.key)}
                className={cx(
                  "h-11 rounded-xl border text-[13px] font-semibold",
                  month === m.key ? "border-accent bg-accent text-white" : "border-subtle bg-card-2 text-secondary",
                )}
              >
                {m.label}
              </button>
            ))}
          </div>
        </div>

        <div>
          <FieldLabel>What should be deducted?</FieldLabel>
          <div className="space-y-2">
            {[
              {
                id: "upto_month",
                title: `Cash taken up to end of ${monthLabel}`,
                value: month === months.thisMonth.key ? row.pendingTotal : row.pendingLastMonthAndBefore,
              },
              { id: "all", title: "Everything pending (including this month)", value: row.pendingTotal },
            ].map((opt) => (
              <label
                key={opt.id}
                className={cx(
                  "flex cursor-pointer items-center justify-between gap-3 rounded-xl border p-3",
                  include === opt.id ? "border-accent bg-accent/10" : "border-subtle bg-card-2/50",
                )}
              >
                <span className="flex items-center gap-2.5">
                  <input
                    type="radio"
                    name="include"
                    checked={include === opt.id}
                    onChange={() => setInclude(opt.id)}
                    className="size-4 accent-[var(--color-accent)]"
                  />
                  <span className="text-[13px] text-primary">{opt.title}</span>
                </span>
                <span className="text-[13px] font-semibold text-primary tabular-nums">{formatCurrency(opt.value)}</span>
              </label>
            ))}
          </div>
        </div>

        <div>
          <FieldLabel htmlFor="salary-amt" hint="Optional — only to show you how much to pay in hand. Not saved.">
            {row.staffName}'s monthly salary (₹)
          </FieldLabel>
          <TextInput
            id="salary-amt"
            type="number"
            inputMode="decimal"
            min="0"
            value={salary}
            onChange={(e) => setSalary(e.target.value)}
            placeholder="e.g. 12000"
          />
        </div>

        <div className="space-y-1.5 rounded-xl border border-warning/30 bg-warning/10 p-3.5 text-[13px]">
          <p className="flex justify-between text-secondary">
            <span>Cut from {monthLabel} salary</span>
            <strong className="text-warning tabular-nums">− {formatCurrency(amount)}</strong>
          </p>
          {salaryNum > 0 && (
            <>
              <p className="flex justify-between text-secondary">
                <span>Salary</span>
                <span className="text-primary tabular-nums">{formatCurrency(salaryNum)}</span>
              </p>
              <p className="flex justify-between border-t border-warning/30 pt-1.5 text-primary">
                <span className="font-semibold">Pay in hand</span>
                <strong className="text-base tabular-nums">{formatCurrency(Math.max(0, salaryNum - amount))}</strong>
              </p>
              {amount > salaryNum && (
                <p className="text-[11px] text-error">
                  The advance is more than the salary. {formatCurrency(amount - salaryNum)} will still be owed — consider
                  deducting only up to the salary month.
                </p>
              )}
            </>
          )}
          <p className="flex items-start gap-1.5 pt-1 text-[11px] text-secondary">
            <Icon name="info" className="mt-0.5 size-3.5 shrink-0" />
            These records will be marked “Settled — deducted from {monthLabel} salary”. You can undo it from the badge.
          </p>
        </div>
      </div>
      <div className="flex justify-end gap-2 border-t border-subtle px-5 py-4">
        <Button variant="ghost" onClick={onClose} disabled={saving}>
          Cancel
        </Button>
        <Button type="submit" loading={saving} disabled={!(amount > 0)}>
          Deduct {formatCurrency(amount)} from salary
        </Button>
      </div>
    </form>
  );
}
