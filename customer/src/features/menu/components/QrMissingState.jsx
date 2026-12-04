import Card from "../../../components/ui/Card";
import Icon from "../../../components/ui/Icon";
import StatusBadge from "../../../components/ui/StatusBadge";

export default function QrMissingState({ reason = "" }) {
  return (
    <div className="flex min-h-[75vh] items-center justify-center">
      <Card className="w-full overflow-hidden p-0 text-center">
        <div
          className="h-2.5 w-full"
          style={{ backgroundColor: "var(--cust-primary)" }}
        />
        <div className="flex flex-col items-center gap-4 p-7 sm:p-9">
          <div
            className="flex size-16 items-center justify-center rounded-3xl text-white shadow-md"
            style={{ backgroundColor: "var(--cust-primary)" }}
          >
            <Icon name="qr" className="size-8" />
          </div>

          <StatusBadge tone="secondary">Nice try, Couch Gourmet</StatusBadge>

          <h1 className="text-2xl font-extrabold tracking-tight sm:text-3xl">
            Whoa there! You landed in the wrong kitchen.
          </h1>

          <p className="max-w-md text-sm leading-relaxed opacity-80">
            Typing the website URL directly won&apos;t teleport samosas to your
            sofa. Our menu only unlocks when you{" "}
            <span className="font-semibold">
              visit your nearest restaurant branch and scan the QR code
            </span>{" "}
            sitting right on the table or takeaway counter!
          </p>

          {reason && (
            <p className="rounded-2xl border border-black/10 bg-black/5 px-4 py-2 text-xs font-medium opacity-75">
              {reason}
            </p>
          )}

          <div className="mt-2 grid w-full max-w-sm grid-cols-1 gap-2 rounded-2xl border border-black/10 bg-black/[0.03] p-4 text-left text-xs opacity-80">
            <p className="font-bold">How to cure your cravings:</p>
            <p>1. Walk into your favorite branch (yes, put on shoes).</p>
            <p>2. Grab a seat or head to the takeaway counter.</p>
            <p>3. Point your camera at the table QR code &amp; order away.</p>
          </div>
        </div>
      </Card>
    </div>
  );
}
