import { useId, useState } from "react";
import Button from "../../../components/ui/Button";
import Icon from "../../../components/ui/Icon";
import { inputBase, inputState } from "../../../components/ui/inputStyles";
import Modal from "../../../components/ui/Modal";
import cx from "../../../lib/cx";

export default function BranchFormModal({
  open,
  globalRestaurantName = "",
  ownerAlreadyManagesOne,
  onClose,
  onCreate,
}) {
  const titleId = useId();
  const [name, setName] = useState("");
  const [restaurantName, setRestaurantName] = useState(globalRestaurantName);
  const [contactNumber, setContactNumber] = useState("");
  const [address, setAddress] = useState("");
  const [managerType, setManagerType] = useState(
    ownerAlreadyManagesOne ? "assigned" : "owner",
  );
  const [managerName, setManagerName] = useState("");
  const [managerEmail, setManagerEmail] = useState("");
  const [managerPhone, setManagerPhone] = useState("");
  const [copyMenuFromMainBranch, setCopyMenuFromMainBranch] = useState(true);
  const [createTablesNow, setCreateTablesNow] = useState(false);
  const [tablePrefix, setTablePrefix] = useState("T-");
  const [tableStart, setTableStart] = useState(1);
  const [tableCount, setTableCount] = useState(8);
  const [tableArea, setTableArea] = useState("Main Hall");
  const [tableCapacity, setTableCapacity] = useState(4);
  const [createTakeaway, setCreateTakeaway] = useState(true);
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError("");
    if (!name.trim()) {
      setError("Branch name is required.");
      return;
    }
    if (!contactNumber.trim()) {
      setError("Branch contact number is required.");
      return;
    }
    if (managerType === "assigned") {
      if (!managerName.trim()) {
        setError("Branch manager name is required.");
        return;
      }
      if (!managerPhone.trim()) {
        setError("Manager mobile number is required.");
        return;
      }
    }

    setSaving(true);
    try {
      await onCreate({
        name: name.trim(),
        restaurantName: restaurantName.trim() || globalRestaurantName,
        contactNumber: contactNumber.trim(),
        address: { fullAddress: address.trim() },
        managerType,
        ...(managerType === "assigned"
          ? {
              manager: {
                name: managerName.trim(),
                email: managerEmail.trim(),
                phone: managerPhone.trim(),
              },
            }
          : {}),
        copyMenuFromMainBranch,
        tables: {
          enabled: createTablesNow,
          prefix: tablePrefix.trim() || "T-",
          startNumber: Number(tableStart) || 1,
          count: Number(tableCount) || 0,
          area: tableArea.trim() || "Main Hall",
          capacity: Number(tableCapacity) || 4,
          createTakeaway,
        },
      });
      onClose();
    } catch (err) {
      setError(err?.message || "Couldn't create branch.");
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal open={open} onClose={onClose} dismissible={!saving} labelledBy={titleId} size="md">
      <div className="flex items-center justify-between border-b border-subtle px-5 py-4">
        <div>
          <h2 id={titleId} className="text-base font-semibold text-primary">
            Create New Branch
          </h2>
          <p className="mt-0.5 text-xs text-secondary">
            Every branch must have one dedicated manager (1 branch per manager).
          </p>
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label="Close"
          className="flex size-8 items-center justify-center rounded-full text-secondary hover:bg-card-2 hover:text-primary"
        >
          <Icon name="close" className="size-4" />
        </button>
      </div>

      <form onSubmit={handleSubmit} className="flex flex-col gap-4 overflow-y-auto p-5">
        {error && (
          <p role="alert" className="rounded-xl border border-error/30 bg-error/10 px-3 py-2 text-xs text-error">
            {error}
          </p>
        )}

        <div className="grid gap-3 sm:grid-cols-2">
          <div>
            <label className="mb-1.5 block text-[13px] font-medium text-primary">
              Branch identifier (Internal)
            </label>
            <input
              type="text"
              value={name}
              placeholder="e.g. Boring Road Outlet"
              onChange={(e) => setName(e.target.value)}
              className={cx(inputBase, inputState(false), "h-11 px-3.5")}
            />
            <p className="mt-1 text-[11px] text-secondary">
              Internal label to identify this branch by location (not shown as restaurant brand).
            </p>
          </div>
          <div>
            <label className="mb-1.5 block text-[13px] font-medium text-primary">
              Contact number
            </label>
            <input
              type="text"
              value={contactNumber}
              placeholder="+91 98765 43210"
              onChange={(e) => setContactNumber(e.target.value)}
              className={cx(inputBase, inputState(false), "h-11 px-3.5")}
            />
          </div>
        </div>

        <div>
          <label className="mb-1.5 block text-[13px] font-medium text-primary">
            Restaurant name for this branch (Customer-facing)
          </label>
          <input
            type="text"
            value={restaurantName}
            placeholder={globalRestaurantName || "Uses global restaurant name"}
            onChange={(e) => setRestaurantName(e.target.value)}
            className={cx(inputBase, inputState(false), "h-11 px-3.5")}
          />
          <p className="mt-1 text-[11px] text-secondary">
            Shown on customer QR menu, splash screen, and thermal invoices for this branch. Defaults to your global restaurant name.
          </p>
        </div>

        <div>
          <label className="mb-1.5 block text-[13px] font-medium text-primary">
            Address
          </label>
          <input
            type="text"
            value={address}
            placeholder="Street, area, city"
            onChange={(e) => setAddress(e.target.value)}
            className={cx(inputBase, inputState(false), "h-11 px-3.5")}
          />
        </div>

        <div className="rounded-2xl border border-subtle bg-card-2/60 p-4">
          <p className="text-xs font-semibold text-primary">
            Who will manage this branch?
          </p>
          {ownerAlreadyManagesOne && (
            <p className="mt-1 text-[11px] text-warning">
              You already manage another branch. When running 2 or more branches,
              each additional branch must have its own dedicated manager.
            </p>
          )}

          <div className="mt-3 grid grid-cols-1 gap-2 sm:grid-cols-2">
            <button
              type="button"
              disabled={ownerAlreadyManagesOne}
              onClick={() => setManagerType("owner")}
              className={cx(
                "rounded-xl border px-3 py-2.5 text-left text-xs font-semibold transition-colors",
                managerType === "owner"
                  ? "border-accent/50 bg-accent/15 text-accent"
                  : "border-subtle bg-card text-secondary",
                ownerAlreadyManagesOne && "cursor-not-allowed opacity-45",
              )}
            >
              I will manage this branch
            </button>
            <button
              type="button"
              onClick={() => setManagerType("assigned")}
              className={cx(
                "rounded-xl border px-3 py-2.5 text-left text-xs font-semibold transition-colors",
                managerType === "assigned"
                  ? "border-accent/50 bg-accent/15 text-accent"
                  : "border-subtle bg-card text-secondary",
              )}
            >
              Assign a branch manager
            </button>
          </div>

          {managerType === "assigned" && (
            <div className="mt-3 grid gap-3 sm:grid-cols-2">
              <div className="sm:col-span-2">
                <label className="mb-1 block text-xs font-medium text-primary">
                  Manager full name
                </label>
                <input
                  type="text"
                  value={managerName}
                  placeholder="e.g. Rahul Kumar"
                  onChange={(e) => setManagerName(e.target.value)}
                  className={cx(inputBase, inputState(false), "h-10 px-3 text-xs")}
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-primary">
                  Mobile number * (a login PIN is generated and shown once)
                </label>
                <input
                  type="text"
                  value={managerPhone}
                  placeholder="+91 98765 00000"
                  onChange={(e) => setManagerPhone(e.target.value)}
                  className={cx(inputBase, inputState(false), "h-10 px-3 text-xs")}
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-primary">
                  Email (optional)
                </label>
                <input
                  type="email"
                  value={managerEmail}
                  placeholder="manager@restaurant.com"
                  onChange={(e) => setManagerEmail(e.target.value)}
                  className={cx(inputBase, inputState(false), "h-10 px-3 text-xs")}
                />
              </div>
            </div>
          )}
        </div>

        {/* Menu Setup */}
        <div className="rounded-2xl border border-subtle bg-card-2/60 p-4">
          <p className="text-xs font-semibold text-primary">
            Use the menu of the main branch?
          </p>
          <p className="mt-1 text-[11px] text-secondary">
            Copies dishes and categories only. Stock &amp; item availability stay separate for each branch.
          </p>
          <div className="mt-3 grid grid-cols-1 gap-2 sm:grid-cols-2">
            <button
              type="button"
              onClick={() => setCopyMenuFromMainBranch(true)}
              className={cx(
                "rounded-xl border px-3 py-2 text-left text-xs font-semibold transition-colors",
                copyMenuFromMainBranch
                  ? "border-accent/50 bg-accent/15 text-accent"
                  : "border-subtle bg-card text-secondary",
              )}
            >
              Yes, copy main branch menu
            </button>
            <button
              type="button"
              onClick={() => setCopyMenuFromMainBranch(false)}
              className={cx(
                "rounded-xl border px-3 py-2 text-left text-xs font-semibold transition-colors",
                !copyMenuFromMainBranch
                  ? "border-accent/50 bg-accent/15 text-accent"
                  : "border-subtle bg-card text-secondary",
              )}
            >
              No, start with empty menu
            </button>
          </div>
        </div>

        {/* Optional Table Creation */}
        <div className="rounded-2xl border border-subtle bg-card-2/60 p-4">
          <div className="flex items-center justify-between gap-2">
            <div>
              <p className="text-xs font-semibold text-primary">
                Create tables for this branch now?
              </p>
              <p className="mt-0.5 text-[11px] text-secondary">
                Generate dine-in tables and takeaway QR codes right away.
              </p>
            </div>
            <button
              type="button"
              onClick={() => setCreateTablesNow((prev) => !prev)}
              className={cx(
                "rounded-full border px-3 py-1 text-xs font-semibold transition-colors",
                createTablesNow
                  ? "border-accent/50 bg-accent/15 text-accent"
                  : "border-subtle bg-card text-secondary",
              )}
            >
              {createTablesNow ? "Yes, create tables" : "Skip for now"}
            </button>
          </div>

          {createTablesNow && (
            <div className="mt-3 grid gap-3 sm:grid-cols-3">
              <div>
                <label className="mb-1 block text-xs font-medium text-primary">
                  Prefix
                </label>
                <input
                  type="text"
                  value={tablePrefix}
                  onChange={(e) => setTablePrefix(e.target.value)}
                  placeholder="T-"
                  className={cx(inputBase, inputState(false), "h-9 px-3 text-xs")}
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-primary">
                  Start #
                </label>
                <input
                  type="number"
                  min="1"
                  value={tableStart}
                  onChange={(e) => setTableStart(e.target.value)}
                  className={cx(inputBase, inputState(false), "h-9 px-3 text-xs")}
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-primary">
                  How many
                </label>
                <input
                  type="number"
                  min="1"
                  max="50"
                  value={tableCount}
                  onChange={(e) => setTableCount(e.target.value)}
                  className={cx(inputBase, inputState(false), "h-9 px-3 text-xs")}
                />
              </div>
              <div className="sm:col-span-2">
                <label className="mb-1 block text-xs font-medium text-primary">
                  Area / Zone
                </label>
                <input
                  type="text"
                  value={tableArea}
                  onChange={(e) => setTableArea(e.target.value)}
                  placeholder="Main Hall"
                  className={cx(inputBase, inputState(false), "h-9 px-3 text-xs")}
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-primary">
                  Seats / table
                </label>
                <input
                  type="number"
                  min="1"
                  max="50"
                  value={tableCapacity}
                  onChange={(e) => setTableCapacity(e.target.value)}
                  className={cx(inputBase, inputState(false), "h-9 px-3 text-xs")}
                />
              </div>
              <label className="flex items-center gap-2 text-xs text-primary sm:col-span-3">
                <input
                  type="checkbox"
                  checked={createTakeaway}
                  onChange={(e) => setCreateTakeaway(e.target.checked)}
                  className="size-4 accent-[var(--color-accent)]"
                />
                Also generate a Takeaway counter QR code
              </label>
            </div>
          )}
        </div>

        <div className="flex justify-end gap-2">
          <Button variant="ghost" size="sm" onClick={onClose} disabled={saving}>
            Cancel
          </Button>
          <Button type="submit" size="sm" loading={saving}>
            Create branch
          </Button>
        </div>
      </form>
    </Modal>
  );
}
