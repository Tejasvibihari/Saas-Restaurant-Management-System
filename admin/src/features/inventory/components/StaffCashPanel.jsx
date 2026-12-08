import { useCallback, useEffect, useState } from "react";
import Button from "../../../components/ui/Button";
import DashboardCard from "../../../components/ui/DashboardCard";
import Icon from "../../../components/ui/Icon";
import { inputBase, inputState } from "../../../components/ui/inputStyles";
import Modal from "../../../components/ui/Modal";
import Spinner from "../../../components/ui/Spinner";
import StatusBadge from "../../../components/ui/StatusBadge";
import useConfirm from "../../../hooks/useConfirm";
import cx from "../../../lib/cx";
import inventoryApi from "../api/inventoryApi";
import { formatCurrency } from "../inventoryConfig";
import { EmptyState, FieldLabel, ModalHeader, Notice, TextInput } from "./InventoryShared";
import StaffSalaryPanel from "./StaffSalaryPanel";

function salaryMonthLabel(key) {
  if (!/^\d{4}-\d{2}$/.test(key || "")) return "";
  const [y, m] = key.split("-").map(Number);
  return new Date(y, m - 1, 1).toLocaleDateString([], { month: "short", year: "numeric" });
}

const EMPTY_FORM = { staffId: "", staffName: "", staffRole: "", category: "Personal Expense", amount: "", note: "" };

/** Cash given to staff (advances, petty cash) and whether it has been settled. */
export default function StaffCashPanel({ branchParam, canUpdate, onPendingChange }) {
  const confirm = useConfirm();
  const [data, setData] = useState(null);
  const [status, setStatus] = useState("all");
  const [error, setError] = useState("");
  const [modalOpen, setModalOpen] = useState(false);
  const [salaryRefresh, setSalaryRefresh] = useState(0);
  const branchKey = branchParam.branchId;

  const load = useCallback(async () => {
    try {
      const res = await inventoryApi.expenses({ ...(branchKey ? { branchId: branchKey } : {}), status });
      setData(res);
      onPendingChange?.(res.summary?.pendingTotal ?? 0);
      setError("");
    } catch (err) {
      setError(err?.message || "Couldn't load staff cash.");
    }
  }, [branchKey, onPendingChange, status]);

  useEffect(() => {
    load();
  }, [load]);

  const settle = async (exp) => {
    if (exp.status === "settled") {
      const ok = await confirm({
        title: "Mark as pending again?",
        message:
          exp.settlementMethod === "salary_deduction"
            ? `This was deducted from the ${salaryMonthLabel(exp.salaryMonth)} salary. Undo only if the salary was not actually cut.`
            : "Use this if the cash was not actually returned.",
        confirmLabel: "Mark pending",
      });
      if (!ok) return;
    }
    try {
      await inventoryApi.settleExpense(exp.id, { method: "cash_returned" });
      setSalaryRefresh((x) => x + 1);
      load();
    } catch (err) {
      setError(err?.message || "Couldn't update.");
    }
  };

  const remove = async (exp) => {
    const ok = await confirm({
      title: "Delete this record?",
      message: `${exp.staffName} · ${formatCurrency(exp.amount)}. This cannot be undone.`,
      confirmLabel: "Delete",
      destructive: true,
    });
    if (!ok) return;
    try {
      await inventoryApi.deleteExpense(exp.id);
      setSalaryRefresh((x) => x + 1);
      load();
    } catch (err) {
      setError(err?.message || "Couldn't delete.");
    }
  };

  if (!data && !error) {
    return (
      <DashboardCard className="flex items-center justify-center gap-2 py-14 text-sm text-secondary">
        <Spinner /> Loading…
      </DashboardCard>
    );
  }

  const expenses = data?.expenses ?? [];

  return (
    <div className="space-y-4">
      {error && <Notice tone="error" onClose={() => setError("")}>{error}</Notice>}

      <StaffSalaryPanel
        scopeParams={branchKey ? { branchId: branchKey } : {}}
        canUpdate={canUpdate}
        refreshKey={salaryRefresh}
        onChanged={load}
      />

      <h3 className="pt-2 text-sm font-semibold text-primary">All cash records</h3>

      <section className="grid grid-cols-2 gap-3">
        <DashboardCard padding="sm" burst={false}>
          <p className="text-[11px] text-secondary">To get back (pending)</p>
          <p className="mt-1 text-xl font-semibold text-warning tabular-nums">{formatCurrency(data?.summary?.pendingTotal)}</p>
        </DashboardCard>
        <DashboardCard padding="sm" burst={false}>
          <p className="text-[11px] text-secondary">Settled</p>
          <p className="mt-1 text-xl font-semibold text-success tabular-nums">{formatCurrency(data?.summary?.settledTotal)}</p>
        </DashboardCard>
      </section>

      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex gap-2">
          {[
            { id: "all", label: "All" },
            { id: "pending", label: "Pending" },
            { id: "settled", label: "Settled" },
          ].map((f) => (
            <button
              key={f.id}
              type="button"
              onClick={() => setStatus(f.id)}
              className={cx(
                "h-9 rounded-full border px-3.5 text-[13px] font-semibold",
                status === f.id ? "border-accent bg-accent text-white" : "border-subtle bg-card-2 text-secondary",
              )}
            >
              {f.label}
            </button>
          ))}
        </div>
        {canUpdate && (
          <Button size="sm" onClick={() => setModalOpen(true)} leftIcon={<Icon name="plus" className="size-4" />}>
            Give staff cash
          </Button>
        )}
      </div>

      <DashboardCard padding="none" burst={false}>
        {expenses.length === 0 ? (
          <EmptyState icon="user" title="No staff cash recorded">
            Record cash advances or money given to staff, and mark it settled when it's returned or adjusted.
          </EmptyState>
        ) : (
          <ul className="divide-y divide-subtle">
            {expenses.map((exp) => (
              <li key={exp.id} className="flex flex-wrap items-center gap-3 px-4 py-3">
                <div className="min-w-0 flex-1">
                  <p className="truncate text-[14px] font-semibold text-primary">
                    {exp.staffName}
                    {exp.staffRole && <span className="ml-1.5 text-[11px] font-normal capitalize text-secondary">{exp.staffRole}</span>}
                  </p>
                  <p className="truncate text-[11px] text-secondary">
                    {new Date(exp.createdAt).toLocaleDateString([], { day: "numeric", month: "short" })} · {exp.category}
                    {exp.note ? ` · ${exp.note}` : ""}
                  </p>
                </div>
                <p className="text-[15px] font-semibold text-primary tabular-nums">{formatCurrency(exp.amount)}</p>
                <StatusBadge
                  variant={exp.status === "settled" ? "success" : "warning"}
                  dot
                  title={exp.settledByName ? `By ${exp.settledByName}` : undefined}
                >
                  {exp.status !== "settled"
                    ? "Pending — to deduct"
                    : exp.settlementMethod === "salary_deduction"
                      ? `Cut from ${salaryMonthLabel(exp.salaryMonth)} salary`
                      : "Cash returned"}
                </StatusBadge>
                {canUpdate && (
                  <div className="flex gap-1.5">
                    <Button size="sm" variant="secondary" onClick={() => settle(exp)}>
                      {exp.status === "settled" ? "Undo" : "Cash returned"}
                    </Button>
                    <button
                      type="button"
                      onClick={() => remove(exp)}
                      aria-label="Delete record"
                      className="flex size-9 items-center justify-center rounded-full text-secondary hover:bg-card-2 hover:text-error"
                    >
                      <Icon name="trash" className="size-4" />
                    </button>
                  </div>
                )}
              </li>
            ))}
          </ul>
        )}
      </DashboardCard>

      <Modal open={modalOpen} onClose={() => setModalOpen(false)} size="sm">
        {modalOpen && (
          <ExpenseForm
            data={data}
            branchParam={branchParam}
            onClose={() => setModalOpen(false)}
            onSaved={() => {
              setModalOpen(false);
              setSalaryRefresh((x) => x + 1);
              load();
            }}
          />
        )}
      </Modal>
    </div>
  );
}

function ExpenseForm({ data, branchParam, onClose, onSaved }) {
  const [form, setForm] = useState(EMPTY_FORM);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const set = (k, v) => setForm((p) => ({ ...p, [k]: v }));

  const submit = async (e) => {
    e.preventDefault();
    const amount = Number(form.amount);
    if (!form.staffName.trim()) return setError("Pick or type the staff member's name.");
    if (!(amount > 0)) return setError("Enter an amount greater than ₹0.");
    setSaving(true);
    setError("");
    try {
      await inventoryApi.createExpense({ ...form, amount, ...branchParam });
      onSaved();
    } catch (err) {
      setError(err?.message || "Couldn't save.");
    } finally {
      setSaving(false);
    }
  };

  return (
    <form onSubmit={submit} className="flex min-h-0 flex-1 flex-col">
      <ModalHeader title="Give staff cash" subtitle="Record money given to a staff member." onClose={onClose} disabled={saving} />
      <div className="min-h-0 flex-1 space-y-4 overflow-y-auto px-5 py-4">
        {error && <Notice tone="error">{error}</Notice>}
        {(data?.staff ?? []).length > 0 && (
          <div>
            <FieldLabel>Who?</FieldLabel>
            <div className="flex flex-wrap gap-2">
              {data.staff.map((s) => (
                <button
                  key={s.id}
                  type="button"
                  onClick={() => setForm((p) => ({ ...p, staffId: s.id, staffName: s.name, staffRole: s.role }))}
                  className={cx(
                    "h-10 rounded-full border px-3.5 text-[13px] font-medium",
                    form.staffId === s.id ? "border-accent bg-accent text-white" : "border-subtle bg-card-2 text-primary",
                  )}
                >
                  {s.name}
                </button>
              ))}
            </div>
          </div>
        )}
        <div>
          <FieldLabel htmlFor="exp-name">Staff name</FieldLabel>
          <TextInput
            id="exp-name"
            value={form.staffName}
            onChange={(e) => setForm((p) => ({ ...p, staffId: "", staffName: e.target.value }))}
            placeholder="e.g. Rahul"
          />
        </div>
        <div>
          <FieldLabel htmlFor="exp-amount">Amount (₹)</FieldLabel>
          <TextInput
            id="exp-amount"
            type="number"
            inputMode="decimal"
            min="1"
            step="any"
            value={form.amount}
            onChange={(e) => set("amount", e.target.value)}
            placeholder="e.g. 500"
            className="text-lg font-semibold"
          />
        </div>
        <div>
          <FieldLabel>Reason</FieldLabel>
          <div className="flex flex-wrap gap-2">
            {(data?.categories ?? []).map((c) => (
              <button
                key={c}
                type="button"
                onClick={() => set("category", c)}
                className={cx(
                  "h-9 rounded-full border px-3 text-[12px] font-medium",
                  form.category === c ? "border-accent bg-accent text-white" : "border-subtle bg-card-2 text-secondary",
                )}
              >
                {c}
              </button>
            ))}
          </div>
        </div>
        <div>
          <FieldLabel htmlFor="exp-note">Note (optional)</FieldLabel>
          <input
            id="exp-note"
            value={form.note}
            onChange={(e) => set("note", e.target.value)}
            maxLength={300}
            className={cx(inputBase, inputState(false), "h-11 px-3.5")}
          />
        </div>
      </div>
      <div className="flex justify-end gap-2 border-t border-subtle px-5 py-4">
        <Button variant="ghost" onClick={onClose} disabled={saving}>
          Cancel
        </Button>
        <Button type="submit" loading={saving}>
          Save
        </Button>
      </div>
    </form>
  );
}
