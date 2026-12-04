import Card from "../../../components/ui/Card";
import Icon from "../../../components/ui/Icon";
import StatusBadge from "../../../components/ui/StatusBadge";

export default function QrMissingState() {
  return (
    <Card>
      <div className="flex items-center gap-2">
        <StatusBadge tone="primary">
          <Icon name="qr" className="size-3.5" />
          Customer QR Menu
        </StatusBadge>
      </div>
      <h1 className="mt-4 text-2xl font-bold tracking-tight">
        Scan a Table or Takeaway QR Code
      </h1>
      <p className="mt-2 text-sm opacity-75">
        Open a QR link generated from the Admin Tables &amp; QR page to view that
        branch&apos;s name, table details, and custom color palette.
      </p>
    </Card>
  );
}
