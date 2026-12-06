import { useId, useState } from "react";
import Button from "../../../components/ui/Button";
import Icon from "../../../components/ui/Icon";
import { inputBase, inputState } from "../../../components/ui/inputStyles";
import Modal from "../../../components/ui/Modal";
import cx from "../../../lib/cx";

export default function BranchEditModal({
  open,
  branch,
  globalRestaurantName = "",
  onClose,
  onSave,
}) {
  const titleId = useId();
  const [name, setName] = useState(branch?.name || "");
  const [restaurantName, setRestaurantName] = useState(
    branch?.restaurantName || "",
  );
  const [contactNumber, setContactNumber] = useState(
    branch?.contactNumber || "",
  );
  const [fullAddress, setFullAddress] = useState(
    branch?.address?.fullAddress || "",
  );
  const [city, setCity] = useState(branch?.address?.city || "");
  const [stateName, setStateName] = useState(branch?.address?.state || "");
  const [postalCode, setPostalCode] = useState(
    branch?.address?.postalCode || "",
  );
  const [status, setStatus] = useState(branch?.status || "active");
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
      setError("Contact number is required.");
      return;
    }

    setSaving(true);
    try {
      await onSave(branch._id, {
        name: name.trim(),
        restaurantName: restaurantName.trim(),
        contactNumber: contactNumber.trim(),
        status,
        address: {
          fullAddress: fullAddress.trim(),
          city: city.trim(),
          state: stateName.trim(),
          postalCode: postalCode.trim(),
        },
      });
      onClose();
    } catch (err) {
      setError(err?.message || "Couldn't update branch details.");
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      dismissible={!saving}
      labelledBy={titleId}
      size="md"
    >
      <div className="flex items-center justify-between border-b border-subtle px-5 py-4">
        <div>
          <h2 id={titleId} className="text-base font-bold text-primary">
            Edit Branch Details
          </h2>
          <p className="mt-0.5 text-xs text-secondary">
            Update name, contact number, address, and branch status.
          </p>
        </div>
        <button
          type="button"
          onClick={onClose}
          disabled={saving}
          aria-label="Close"
          className="flex size-8 items-center justify-center rounded-full text-secondary hover:bg-card-2 hover:text-primary"
        >
          <Icon name="close" className="size-4" />
        </button>
      </div>

      <form onSubmit={handleSubmit} className="flex flex-col gap-4 p-5">
        {error && (
          <p
            role="alert"
            className="rounded-xl border border-error/30 bg-error/10 px-3.5 py-2.5 text-xs text-error"
          >
            {error}
          </p>
        )}

        <div className="grid gap-3 sm:grid-cols-2">
          <div>
            <label className="mb-1 block text-xs font-medium text-primary">
              Branch Identifier (Internal)
            </label>
            <input
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              className={cx(inputBase, inputState(false), "h-10 px-3 text-xs")}
            />
            <p className="mt-1 text-[10px] text-secondary">
              Used internally to identify this branch by location.
            </p>
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium text-primary">
              Contact Number
            </label>
            <input
              type="text"
              value={contactNumber}
              onChange={(e) => setContactNumber(e.target.value)}
              className={cx(inputBase, inputState(false), "h-10 px-3 text-xs")}
            />
          </div>
        </div>

        <div>
          <label className="mb-1 block text-xs font-medium text-primary">
            Restaurant Name (Customer-facing)
          </label>
          <input
            type="text"
            value={restaurantName}
            placeholder={
              globalRestaurantName
                ? `Global: ${globalRestaurantName}`
                : "Leave blank to use global restaurant name"
            }
            onChange={(e) => setRestaurantName(e.target.value)}
            className={cx(inputBase, inputState(false), "h-10 px-3 text-xs")}
          />
          <p className="mt-1 text-[10px] text-secondary">
            Printed on this branch&apos;s invoices and shown on the QR menu. Leave blank to use your global restaurant name.
          </p>
        </div>

        <div>
          <label className="mb-1 block text-xs font-medium text-primary">
            Full Address
          </label>
          <input
            type="text"
            value={fullAddress}
            onChange={(e) => setFullAddress(e.target.value)}
            placeholder="Street, landmark, area"
            className={cx(inputBase, inputState(false), "h-10 px-3 text-xs")}
          />
        </div>

        <div className="grid gap-3 sm:grid-cols-3">
          <div>
            <label className="mb-1 block text-xs font-medium text-primary">
              City
            </label>
            <input
              type="text"
              value={city}
              onChange={(e) => setCity(e.target.value)}
              className={cx(inputBase, inputState(false), "h-10 px-3 text-xs")}
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium text-primary">
              State
            </label>
            <input
              type="text"
              value={stateName}
              onChange={(e) => setStateName(e.target.value)}
              className={cx(inputBase, inputState(false), "h-10 px-3 text-xs")}
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium text-primary">
              Postal Code
            </label>
            <input
              type="text"
              value={postalCode}
              onChange={(e) => setPostalCode(e.target.value)}
              className={cx(inputBase, inputState(false), "h-10 px-3 text-xs")}
            />
          </div>
        </div>

        <div>
          <label className="mb-1 block text-xs font-medium text-primary">
            Status
          </label>
          <select
            value={status}
            onChange={(e) => setStatus(e.target.value)}
            className={cx(inputBase, inputState(false), "h-10 px-3 text-xs")}
          >
            <option value="active">Active</option>
            <option value="inactive">Inactive</option>
          </select>
        </div>

        <div className="flex items-center justify-end gap-2 border-t border-subtle pt-4">
          <Button
            variant="secondary"
            size="sm"
            onClick={onClose}
            disabled={saving}
          >
            Cancel
          </Button>
          <Button type="submit" size="sm" loading={saving}>
            Save Changes
          </Button>
        </div>
      </form>
    </Modal>
  );
}
