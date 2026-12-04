import Alert from "../../../components/ui/Alert";
import Button from "../../../components/ui/Button";
import { LoadingScreen } from "../../../components/ui/Spinner";
import BranchHeaderCard from "../components/BranchHeaderCard";
import BranchPaletteCard from "../components/BranchPaletteCard";
import QrMissingState from "../components/QrMissingState";
import useBranchMenu from "../hooks/useBranchMenu";

export default function BranchMenuPage() {
  const { qrParams, status, error, restaurant, branch, table, reload } =
    useBranchMenu();

  if (status === "missing") {
    return <QrMissingState />;
  }

  if (status === "loading") {
    return <LoadingScreen message="Loading branch menu & theme…" />;
  }

  if (status === "error") {
    return (
      <Alert
        tone="error"
        title="Unable to open branch menu"
        message={error}
        action={
          <Button size="sm" onClick={reload}>
            Retry
          </Button>
        }
      />
    );
  }

  if (!branch) return null;

  return (
    <>
      <BranchHeaderCard
        restaurant={restaurant}
        branch={branch}
        table={table}
        qrParams={qrParams}
      />
      <BranchPaletteCard customerTheme={branch.customerTheme} />
    </>
  );
}
