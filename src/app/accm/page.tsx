import { permanentRedirect } from "next/navigation";

/** Funnel simplify v3: /accm (and ?step=) 308 to the landing. */
export default function AccmPage() {
  permanentRedirect("/");
}
