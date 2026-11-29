import { permanentRedirect } from "next/navigation";

/** Funnel simplify v3: /en/accm 308 to the EN landing. */
export default function EnAccmPage() {
  permanentRedirect("/en");
}
