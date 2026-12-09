import { useWindow } from "one/desktop";
import Devtools from "onyxia/devtools";

export default function DevtoolsWindow() {
  const { setLevel } = useWindow();

  return (
    <Devtools
      onKeepOnTopChange={(pinned) => setLevel(pinned ? "floating" : "normal")}
    />
  );
}
