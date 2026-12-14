import { useEffect, useState } from "react";
import Button from "../../../components/ui/Button";
import DashboardCard from "../../../components/ui/DashboardCard";
import Icon from "../../../components/ui/Icon";
import { inputBase, inputState } from "../../../components/ui/inputStyles";
import PageHeader from "../../../components/ui/PageHeader";
import SegmentedTabs from "../../../components/ui/SegmentedTabs";
import StatusBadge from "../../../components/ui/StatusBadge";
import apiClient from "../../../lib/apiClient";
import cx from "../../../lib/cx";
import { getKotStatus, KOT_STATUS_EVENT } from "../kotStatus";
import { printTestKot } from "../kotPrint";
import { KOT_MODES, saveKotSettings, useKotSettings } from "../kotSettings";

const MODES = [
  {
    id: KOT_MODES.auto,
    icon: "printer",
    title: "Print automatically",
    text: "Every new order prints a KOT on its own, plus an add-on KOT when items are added to a running order.",
  },
  {
    id: KOT_MODES.manual,
    icon: "clipboard",
    title: "Print on click",
    text: "Nothing prints by itself. Each order on the Orders page gets a Print KOT button.",
  },
  {
    id: KOT_MODES.off,
    icon: "close",
    title: "No printer",
    text: "This device has no printer. KOT printing is hidden here.",
  },
];

const CHROME_PATH = String.raw`"C:\Program Files\Google\Chrome\Application\chrome.exe"`;
const EDGE_PATH = String.raw`"C:\Program Files (x86)\Microsoft\Edge\Application\msedge.exe"`;

function useKotStatus() {
  const [status, setStatus] = useState(getKotStatus);
  useEffect(() => {
    const on = (e) => setStatus({ ...e.detail });
    window.addEventListener(KOT_STATUS_EVENT, on);
    return () => window.removeEventListener(KOT_STATUS_EVENT, on);
  }, []);
  return status;
}

function timeAgo(ts) {
  if (!ts) return "never";
  const s = Math.round((Date.now() - ts) / 1000);
  if (s < 60) return `${s}s ago`;
  return `${Math.round(s / 60)} min ago`;
}

function CopyLine({ text }) {
  const [copied, setCopied] = useState(false);
  return (
    <div className="flex items-start gap-2 rounded-xl border border-subtle bg-card-2 p-2.5">
      <code className="min-w-0 flex-1 break-all font-mono text-[11.5px] leading-relaxed text-primary">{text}</code>
      <button
        type="button"
        onClick={async () => {
          try {
            await navigator.clipboard.writeText(text);
            setCopied(true);
            setTimeout(() => setCopied(false), 1500);
          } catch {
            /* ignore */
          }
        }}
        className="shrink-0 rounded-full p-1.5 text-secondary hover:bg-card hover:text-primary"
        aria-label="Copy"
      >
        <Icon name={copied ? "check" : "copy"} className="size-4" />
      </button>
    </div>
  );
}

export default function PrinterSetupPage() {
  const settings = useKotSettings();
  const status = useKotStatus();
  const [branches, setBranches] = useState([]);
  const [testing, setTesting] = useState(false);
  const [, tick] = useState(0);
  const appUrl = typeof window !== "undefined" ? `${window.location.origin}/orders` : "";

  // Re-render every few seconds so "last checked" stays fresh.
  useEffect(() => {
    const id = setInterval(() => tick((n) => n + 1), 5000);
    return () => clearInterval(id);
  }, []);

  useEffect(() => {
    apiClient
      .get("/api/v1/admin/tables")
      .then((data) => setBranches(Array.isArray(data?.branches) ? data.branches : []))
      .catch(() => {});
  }, []);

  const statusBadge =
    settings.mode !== KOT_MODES.auto ? null : status.state === "waiting" ? (
      <StatusBadge variant="warning" dot>Another tab is printing</StatusBadge>
    ) : status.error ? (
      <StatusBadge variant="error" dot>{status.error}</StatusBadge>
    ) : (
      <StatusBadge variant="success" dot>
        Watching orders · checked {timeAgo(status.lastCheck)}
        {status.lastPrint ? ` · last print ${timeAgo(status.lastPrint)}` : ""}
      </StatusBadge>
    );

  const runTest = async () => {
    setTesting(true);
    try {
      await printTestKot();
    } finally {
      setTesting(false);
    }
  };

  return (
    <>
      <PageHeader
        title="KOT Printer"
        description="Kitchen order ticket printing for THIS device. Each computer or phone keeps its own setting, so only the counter PC with the printer prints."
        actions={
          settings.mode !== KOT_MODES.off && (
            <Button variant="secondary" size="sm" onClick={runTest} loading={testing} leftIcon={<Icon name="printer" className="size-4" />}>
              Print test KOT
            </Button>
          )
        }
      />

      <div className="space-y-4 sm:space-y-6">
        {/* Mode */}
        <section aria-label="Printing mode" className="grid gap-3 md:grid-cols-3">
          {MODES.map((m) => {
            const active = settings.mode === m.id;
            return (
              <button
                key={m.id}
                type="button"
                aria-pressed={active}
                onClick={() => saveKotSettings({ mode: m.id })}
                className={cx(
                  "rounded-card border p-4 text-left transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent",
                  active ? "border-accent bg-accent/10" : "border-subtle bg-card hover:bg-card-2",
                )}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className={cx("flex size-9 items-center justify-center rounded-full", active ? "bg-accent text-white" : "bg-card-2 text-secondary")}>
                    <Icon name={m.icon} className="size-4" />
                  </span>
                  {active && <StatusBadge variant="accent">Selected</StatusBadge>}
                </div>
                <p className="mt-3 text-sm font-semibold text-primary">{m.title}</p>
                <p className="mt-1 text-[13px] leading-relaxed text-secondary">{m.text}</p>
              </button>
            );
          })}
        </section>

        {statusBadge && <div>{statusBadge}</div>}

        {settings.mode !== KOT_MODES.off && (
          <DashboardCard burst={false} padding="md">
            <h2 className="text-sm font-semibold text-primary">Ticket options</h2>
            <div className="mt-4 grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
              <div>
                <p className="mb-1.5 text-[13px] font-medium text-primary">Paper width</p>
                <SegmentedTabs
                  tabs={[{ id: "80", label: "80 mm" }, { id: "58", label: "58 mm" }]}
                  value={String(settings.paper)}
                  onChange={(v) => saveKotSettings({ paper: v })}
                />
              </div>
              <div>
                <p className="mb-1.5 text-[13px] font-medium text-primary">Copies per ticket</p>
                <SegmentedTabs
                  tabs={[1, 2, 3].map((n) => ({ id: String(n), label: String(n) }))}
                  value={String(settings.copies)}
                  onChange={(v) => saveKotSettings({ copies: Number(v) })}
                />
              </div>
              {branches.length > 1 && (
                <label className="block">
                  <span className="mb-1.5 block text-[13px] font-medium text-primary">Print orders of</span>
                  <select
                    value={settings.branchId}
                    onChange={(e) => saveKotSettings({ branchId: e.target.value })}
                    className={cx(inputBase, inputState(false), "h-10 px-3")}
                  >
                    <option value="">All branches</option>
                    {branches.map((b) => (
                      <option key={b._id} value={b._id}>
                        {b.name}
                      </option>
                    ))}
                  </select>
                </label>
              )}
              {settings.mode === KOT_MODES.auto && (
                <label className="flex items-start gap-2.5 pt-6 text-[13px] text-primary">
                  <input
                    type="checkbox"
                    className="mt-0.5 size-4 accent-[var(--color-accent)]"
                    checked={settings.printAddOns}
                    onChange={(e) => saveKotSettings({ printAddOns: e.target.checked })}
                  />
                  <span>
                    Print add-on KOT
                    <span className="block text-[12px] text-secondary">When a table orders more items.</span>
                  </span>
                </label>
              )}
            </div>
          </DashboardCard>
        )}

        {settings.mode === KOT_MODES.auto && (
          <DashboardCard burst={false} padding="md">
            <h2 className="text-sm font-semibold text-primary">One-time setup for printing without the print dialog</h2>
            <p className="mt-1 text-[13px] text-secondary">
              Browsers normally ask before printing. Chrome and Edge skip that dialog when started with
              <code className="mx-1 rounded bg-card-2 px-1 font-mono text-[12px]">--kiosk-printing</code>, and print straight to the Windows default printer.
            </p>
            <ol className="mt-4 list-decimal space-y-3 pl-5 text-[13px] leading-relaxed text-primary">
              <li>
                Install the thermal printer driver and open <b>Windows Settings → Bluetooth &amp; devices → Printers &amp; scanners</b>.
                Turn off <i>“Let Windows manage my default printer”</i> and set the thermal printer as <b>Default</b>.
                In the printer's <i>Printing preferences</i>, choose the {settings.paper} mm roll.
              </li>
              <li>
                Close every Chrome window (check the system tray too). Then right-click the desktop → <b>New → Shortcut</b> and paste this as the location:
                <div className="mt-2 space-y-2">
                  <CopyLine text={`${CHROME_PATH} --kiosk-printing ${appUrl}`} />
                  <p className="text-[12px] text-secondary">Using Microsoft Edge instead:</p>
                  <CopyLine text={`${EDGE_PATH} --kiosk-printing ${appUrl}`} />
                </div>
              </li>
              <li>Name it “Restaurant POS”, open the admin panel from this shortcut every day, and sign in.</li>
              <li>Click <b>Print test KOT</b> above. It should come out of the printer with no dialog.</li>
              <li>
                Keep that browser window open (it can be on any admin page). Set Windows <b>Power &amp; sleep</b> so the PC never sleeps during
                service. If several tabs are open, only one prints.
              </li>
            </ol>
            <p className="mt-4 text-[12px] text-secondary">
              Without the shortcut, automatic printing still works, but the browser shows its print dialog for each ticket and someone must click Print.
            </p>
          </DashboardCard>
        )}
      </div>
    </>
  );
}
