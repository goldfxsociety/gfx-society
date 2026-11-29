import { getMembership } from "@/lib/members/membership";

/**
 * Whether the global bottom nav may show the Linked-only items (Academy, Progress); QA PR85 P2-1, spec AC1.
 * getMembership() returns "none" when logged out or if the RPC fails, and any error here also means false,
 * so any doubt renders the non-Linked nav.
 */
export async function isLinkedForNav(): Promise<boolean> {
  try {
    return (await getMembership()).membership !== "none";
  } catch {
    return false;
  }
}
