import { inputBase, inputState } from "../../../components/ui/inputStyles";
import cx from "../../../lib/cx";

export const controlClass = (invalid, size = "h-11 px-3.5") =>
  cx(inputBase, inputState(invalid), size);
