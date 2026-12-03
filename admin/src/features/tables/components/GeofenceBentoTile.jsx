import { useEffect, useState } from "react";
import Button from "../../../components/ui/Button";
import DashboardCard from "../../../components/ui/DashboardCard";
import { inputBase, inputState } from "../../../components/ui/inputStyles";
import StatusBadge from "../../../components/ui/StatusBadge";
import cx from "../../../lib/cx";

export default function GeofenceBentoTile({ branch, onSave, className = "" }) {
  const geo = branch?.geofence ?? {};
  const [enabled, setEnabled] = useState(Boolean(geo.enabled));
  const [latitude, setLatitude] = useState(geo.latitude ?? "");
  const [longitude, setLongitude] = useState(geo.longitude ?? "");
  const [radiusMeters, setRadiusMeters] = useState(geo.radiusMeters ?? 100);
  const [locating, setLocating] = useState(false);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState({ tone: "", text: "" });

  useEffect(() => {
    setEnabled(Boolean(branch?.geofence?.enabled));
    setLatitude(branch?.geofence?.latitude ?? "");
    setLongitude(branch?.geofence?.longitude ?? "");
    setRadiusMeters(branch?.geofence?.radiusMeters ?? 100);
  }, [branch?._id, branch?.geofence]);

  const detectGps = () => {
    if (!navigator.geolocation) {
      setMessage({ tone: "error", text: "Geolocation is not supported in this browser." });
      return;
    }
    setLocating(true);
    setMessage({ tone: "", text: "" });
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setLatitude(Number(pos.coords.latitude.toFixed(6)));
        setLongitude(Number(pos.coords.longitude.toFixed(6)));
        setEnabled(true);
        setLocating(false);
      },
      (err) => {
        setLocating(false);
        setMessage({
          tone: "error",
          text: err.message || "Couldn't read your GPS location.",
        });
      },
      { enableHighAccuracy: true, timeout: 10000 },
    );
  };

  const handleSave = async () => {
    setSaving(true);
    setMessage({ tone: "", text: "" });
    try {
      await onSave({
        enabled,
        latitude: latitude === "" ? null : Number(latitude),
        longitude: longitude === "" ? null : Number(longitude),
        radiusMeters: Number(radiusMeters) || 100,
      });
      setMessage({ tone: "success", text: "Geo-fence settings saved." });
    } catch (err) {
      setMessage({
        tone: "error",
        text: err?.message || "Couldn't update geo-fence.",
      });
    } finally {
      setSaving(false);
    }
  };

  return (
    <DashboardCard className={cx("flex flex-col justify-between gap-4", className)}>
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <p className="text-[11px] font-semibold uppercase tracking-wider text-secondary">
            Dine-in Geo-Fencing
          </p>
          <h2 className="mt-0.5 text-lg font-semibold text-primary">
            Block remote dine-in orders
          </h2>
        </div>

        <button
          type="button"
          onClick={() => setEnabled((v) => !v)}
          className="focus-visible:outline-none"
        >
          <StatusBadge variant={enabled ? "success" : "neutral"} dot>
            {enabled ? `Active (${radiusMeters}m)` : "Disabled"}
          </StatusBadge>
        </button>
      </div>

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
        <div>
          <label className="mb-1 block text-[11px] font-medium text-secondary">
            Latitude
          </label>
          <input
            type="number"
            step="any"
            value={latitude}
            placeholder="25.5941"
            onChange={(e) => setLatitude(e.target.value)}
            className={cx(inputBase, inputState(false), "h-9 px-3 text-xs")}
          />
        </div>
        <div>
          <label className="mb-1 block text-[11px] font-medium text-secondary">
            Longitude
          </label>
          <input
            type="number"
            step="any"
            value={longitude}
            placeholder="85.1376"
            onChange={(e) => setLongitude(e.target.value)}
            className={cx(inputBase, inputState(false), "h-9 px-3 text-xs")}
          />
        </div>
        <div>
          <label className="mb-1 block text-[11px] font-medium text-secondary">
            Radius (meters)
          </label>
          <input
            type="number"
            min={10}
            max={5000}
            value={radiusMeters}
            onChange={(e) => setRadiusMeters(e.target.value)}
            className={cx(inputBase, inputState(false), "h-9 px-3 text-xs")}
          />
        </div>
      </div>

      {message.text && (
        <p
          className={cx(
            "text-xs font-medium",
            message.tone === "error" ? "text-error" : "text-success",
          )}
        >
          {message.text}
        </p>
      )}

      <div className="flex flex-wrap items-center justify-between gap-2">
        <Button variant="secondary" size="sm" loading={locating} onClick={detectGps}>
          Use current GPS
        </Button>
        <Button size="sm" loading={saving} onClick={handleSave}>
          Save geo-fence
        </Button>
      </div>
    </DashboardCard>
  );
}
