import { ACCM_COPY } from "@/content/accm-guide";
import { AccmGuide, accmMetadata, accmStep } from "./accm-guide";

export const metadata = accmMetadata(ACCM_COPY);

export default async function AccmPage({ searchParams }: { searchParams: Promise<{ step?: string }> }) {
  return <AccmGuide c={ACCM_COPY} step={accmStep((await searchParams).step)} />;
}
