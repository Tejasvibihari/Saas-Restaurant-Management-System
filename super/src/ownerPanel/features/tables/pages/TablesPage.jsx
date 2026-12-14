import { useMemo, useState } from "react";
import Button from "../../../components/ui/Button";
import DashboardCard from "../../../components/ui/DashboardCard";
import Icon from "../../../components/ui/Icon";
import { inputBase, inputState } from "../../../components/ui/inputStyles";
import PageHeader from "../../../components/ui/PageHeader";
import Spinner from "../../../components/ui/Spinner";
import useConfirm from "../../../hooks/useConfirm";
import cx from "../../../lib/cx";
import useAuth from "../../auth/hooks/useAuth";
import GeofenceBentoTile from "../components/GeofenceBentoTile";
import QrPreviewModal from "../components/QrPreviewModal";
import TableCard from "../components/TableCard";
import TableFormModal from "../components/TableFormModal";
import TakeawayQrBentoTile from "../components/TakeawayQrBentoTile";
import useTables from "../hooks/useTables";
import QrDesignStudio from "../print/QrDesignStudio";
import QrPrintDialog from "../print/QrPrintDialog";
import { normalizeDesign } from "../print/qrDesignTemplates";
import { downloadQrZip } from "../qrUtils";

export default function TablesPage() {
  const { user } = useAuth();
  const confirm = useConfirm();
  const canManageTables =
    user?.userType === "admin" ||
    user?.userType === "branch_manager" ||
    (!user?.userType && user?.role === "admin");
  const {
    branches,
    branch,
    tables,
    status,
    error,
    busyId,
    reload,
    selectBranch,
    createTable,
    bulkCreateTables,
    updateTable,
    deleteTable,
    bulkDeleteTables,
    updateGeofence,
    updateQrDesign,
  } = useTables();

  const [search, setSearch] = useState("");
  const [selectedIds, setSelectedIds] = useState([]);
  const [downloading, setDownloading] = useState(false);
  const [modal, setModal] = useState({ open: false, initial: null });
  const [previewTable, setPreviewTable] = useState(null);
  const [studioOpen, setStudioOpen] = useState(false);
  // Tables queued for printing with the saved print design (null = dialog closed)
  const [printTables, setPrintTables] = useState(null);

  // The print design only affects printing; the page itself keeps showing plain QR codes.
  const printDesign = useMemo(
    () => normalizeDesign(branch?.qrPrintDesign),
    [branch?.qrPrintDesign],
  );

  const restaurantName =
    branch?.restaurantName?.trim() || user?.restaurant?.name || "Restaurant";
  const branchName = branch?.name || "Main Branch";
  const isGeofenceReady =
    branch?.geofence?.latitude !== null &&
    branch?.geofence?.latitude !== undefined &&
    branch?.geofence?.longitude !== null &&
    branch?.geofence?.longitude !== undefined;

  const takeawayTable = useMemo(
    () => tables.find((t) => t.orderType === "takeaway") ?? null,
    [tables],
  );

  const dineInTables = useMemo(() => {
    const q = search.trim().toLowerCase();
    return tables.filter((t) => {
      if (t.orderType !== "dine_in") return false;
      if (!q) return true;
      return `${t.tableNumber} ${t.area} ${t.label}`.toLowerCase().includes(q);
    });
  }, [tables, search]);

  const toggleSelect = (id) => {
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id],
    );
  };

  const allSelected =
    dineInTables.length > 0 &&
    dineInTables.every((t) => selectedIds.includes(t.id));

  const toggleSelectAll = () => {
    setSelectedIds(allSelected ? [] : dineInTables.map((t) => t.id));
  };

  const handleDownloadAll = async () => {
    if (tables.length === 0) return;
    setDownloading(true);
    try {
      await downloadQrZip(
        tables,
        branchName,
        restaurantName,
        `${branchName.toLowerCase().replace(/\s+/g, "-")}-all-qrs.zip`,
      );
    } finally {
      setDownloading(false);
    }
  };

  const handleDownloadSelected = async () => {
    const chosen = dineInTables.filter((t) => selectedIds.includes(t.id));
    if (chosen.length === 0) return;
    setDownloading(true);
    try {
      await downloadQrZip(
        chosen,
        branchName,
        restaurantName,
        `${branchName.toLowerCase().replace(/\s+/g, "-")}-selected-qrs.zip`,
      );
    } finally {
      setDownloading(false);
    }
  };

  const handlePrintSelected = () => {
    const chosen = dineInTables.filter((t) => selectedIds.includes(t.id));
    if (chosen.length > 0) setPrintTables(chosen);
  };

  const handlePrintAll = () => {
    // Dine-in tables first (in page order), then the takeaway card.
    const ordered = [
      ...tables.filter((t) => t.orderType === "dine_in"),
      ...tables.filter((t) => t.orderType === "takeaway"),
    ];
    if (ordered.length > 0) setPrintTables(ordered);
  };

  const handlePrintOne = (table) => setPrintTables([table]);

  const handleDeleteTable = (table) => {
    confirm({
      tone: "danger",
      title: `Delete Table ${table.tableNumber}?`,
      message: "Its QR code will stop working immediately.",
      confirmLabel: "Delete table",
      loadingLabel: "Deleting…",
      onConfirm: () => deleteTable(table.id),
    });
  };

  const handleBulkDelete = () => {
    if (selectedIds.length === 0) return;
    const count = selectedIds.length;
    confirm({
      tone: "danger",
      title: `Delete ${count} selected ${count === 1 ? "table" : "tables"}?`,
      message: "All selected table QR codes will be permanently removed.",
      confirmLabel: `Delete ${count}`,
      loadingLabel: "Deleting…",
      onConfirm: async () => {
        await bulkDeleteTables(selectedIds);
        setSelectedIds([]);
      },
    });
  };

  return (
    <>
      <PageHeader
        title="Tables & QR Codes"
        description="Manage dine-in tables, takeaway QR, and geo-fencing for your branch."
        actions={
          <div className="flex flex-wrap items-center gap-2">
            {branches.length > 1 && (
              <select
                value={branch?._id ?? ""}
                onChange={(e) => selectBranch(e.target.value)}
                className={cx(inputBase, inputState(false), "h-9 w-auto px-3 text-xs")}
              >
                {branches.map((b) => (
                  <option key={b._id} value={b._id} className="bg-card text-primary">
                    {b.name}
                  </option>
                ))}
              </select>
            )}
            <Button
              variant="secondary"
              size="sm"
              loading={downloading}
              disabled={tables.length === 0}
              onClick={handleDownloadAll}
            >
              Download All QRs
            </Button>
            {canManageTables && (
              <Button
                variant="secondary"
                size="sm"
                disabled={status !== "ready"}
                onClick={() => setStudioOpen(true)}
                leftIcon={<Icon name="palette" className="size-4" />}
              >
                Design Print Card
              </Button>
            )}
            <Button
              variant="secondary"
              size="sm"
              disabled={tables.length === 0}
              onClick={handlePrintAll}
              leftIcon={<Icon name="printer" className="size-4" />}
            >
              Print All QRs
            </Button>
            {canManageTables && (
              <Button
                size="sm"
                disabled={!isGeofenceReady}
                title={
                  !isGeofenceReady
                    ? "Configure geo-fence GPS coordinates first"
                    : undefined
                }
                onClick={() => setModal({ open: true, initial: null })}
              >
                + Add Tables
              </Button>
            )}
          </div>
        }
      />

      {status === "loading" && (
        <DashboardCard className="flex items-center justify-center py-16">
          <div className="flex items-center gap-3 text-sm text-secondary">
            <Spinner size="md" />
            <span>Loading tables…</span>
          </div>
        </DashboardCard>
      )}

      {status === "error" && (
        <DashboardCard className="flex flex-col items-start gap-3">
          <p className="text-sm font-semibold text-error">Couldn&apos;t load tables</p>
          <p className="text-xs text-secondary">{error}</p>
          <Button variant="secondary" size="sm" onClick={reload}>
            Try again
          </Button>
        </DashboardCard>
      )}

      {status === "ready" && (
        <div className="flex flex-col gap-5">
          {canManageTables && !isGeofenceReady && (
            <DashboardCard className="border-warning/40 bg-warning/10 px-4 py-3 text-xs text-warning">
              <strong>Geo-fence setup required:</strong> Set your branch GPS
              latitude &amp; longitude and click <strong>Save geo-fence</strong>{" "}
              below before creating tables or QR codes.
            </DashboardCard>
          )}
          {/* Top Bento Row: Geo-fencing (owner/manager only) + Takeaway QR */}
          <div className="grid grid-cols-1 gap-4 xl:grid-cols-12 xl:gap-5">
            {canManageTables && (
              <GeofenceBentoTile
                branch={branch}
                onSave={updateGeofence}
                className="xl:col-span-7"
              />
            )}
            <TakeawayQrBentoTile
              takeawayTable={takeawayTable}
              branchName={branchName}
              restaurantName={restaurantName}
              onCreateTakeaway={
                canManageTables
                  ? () => createTable({ orderType: "takeaway" })
                  : undefined
              }
              onPreviewQr={setPreviewTable}
              onPrint={handlePrintOne}
              className={canManageTables ? "xl:col-span-5" : "xl:col-span-12"}
            />
          </div>

          {/* Search & Bulk Actions Bar */}
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div className="relative flex-1 sm:max-w-md">
              <Icon
                name="search"
                className="pointer-events-none absolute left-3.5 top-1/2 size-4 -translate-y-1/2 text-secondary"
              />
              <input
                type="search"
                value={search}
                placeholder="Search by table number, area, or label…"
                onChange={(e) => setSearch(e.target.value)}
                className={cx(inputBase, inputState(false), "h-11 pl-10 pr-4")}
              />
            </div>

            {dineInTables.length > 0 && (
              <div className="flex flex-wrap items-center gap-2">
                <Button variant="secondary" size="sm" onClick={toggleSelectAll}>
                  {allSelected
                    ? "Unselect all"
                    : `Select all (${dineInTables.length})`}
                </Button>
                {selectedIds.length > 0 && (
                  <>
                    <Button
                      variant="secondary"
                      size="sm"
                      loading={downloading}
                      onClick={handleDownloadSelected}
                    >
                      Download Selected ({selectedIds.length})
                    </Button>
                    <Button
                      variant="secondary"
                      size="sm"
                      onClick={handlePrintSelected}
                      leftIcon={<Icon name="printer" className="size-4" />}
                    >
                      Print Selected ({selectedIds.length})
                    </Button>
                    {canManageTables && (
                      <Button variant="danger" size="sm" onClick={handleBulkDelete}>
                        Delete Selected ({selectedIds.length})
                      </Button>
                    )}
                  </>
                )}
              </div>
            )}
          </div>

          {/* Dine-in Tables Grid */}
          {dineInTables.length === 0 ? (
            <DashboardCard className="flex flex-col items-center gap-3 py-14 text-center">
              <p className="text-base font-semibold text-primary">
                No dine-in tables yet
              </p>
              <p className="max-w-md text-xs text-secondary">
                Create single or batch alphanumeric tables (e.g. T-01, A1, VIP-1) to generate scannable QR codes.
              </p>
              {canManageTables && (
                <Button
                  size="sm"
                  onClick={() => setModal({ open: true, initial: null })}
                >
                  + Add your first table
                </Button>
              )}
            </DashboardCard>
          ) : (
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:gap-5">
              {dineInTables.map((table) => (
                <TableCard
                  key={table.id}
                  table={table}
                  branchName={branchName}
                  restaurantName={restaurantName}
                  busy={busyId === table.id}
                  selected={selectedIds.includes(table.id)}
                  onToggleSelect={toggleSelect}
                  onPreviewQr={setPreviewTable}
                  onPrint={handlePrintOne}
                  onEdit={
                    canManageTables
                      ? (t) => setModal({ open: true, initial: t })
                      : undefined
                  }
                  onDelete={canManageTables ? handleDeleteTable : undefined}
                />
              ))}
            </div>
          )}
        </div>
      )}

      {modal.open && (
        <TableFormModal
          open={modal.open}
          initial={modal.initial}
          onClose={() => setModal({ open: false, initial: null })}
          onCreateSingle={createTable}
          onCreateBulk={bulkCreateTables}
          onUpdate={updateTable}
        />
      )}

      <QrPreviewModal
        table={previewTable}
        branchName={branchName}
        restaurantName={restaurantName}
        onClose={() => setPreviewTable(null)}
        onPrint={(t) => {
          setPreviewTable(null);
          handlePrintOne(t);
        }}
      />

      <QrPrintDialog
        key={printTables ? printTables.map((t) => t.id).join(",") : "closed"}
        tables={printTables}
        design={printDesign}
        restaurantName={restaurantName}
        branchName={branchName}
        onClose={() => setPrintTables(null)}
        onEditDesign={
          canManageTables
            ? () => {
                setPrintTables(null);
                setStudioOpen(true);
              }
            : undefined
        }
      />

      {canManageTables && (
        <QrDesignStudio
          key={branch?._id ?? "branch"}
          open={studioOpen}
          onClose={() => setStudioOpen(false)}
          initialDesign={branch?.qrPrintDesign}
          tables={tables}
          restaurantName={restaurantName}
          branchName={branchName}
          onSave={updateQrDesign}
        />
      )}
    </>
  );
}
