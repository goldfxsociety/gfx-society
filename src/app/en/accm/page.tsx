import { AccmGuide, accmMetadata, accmStep } from "@/app/accm/accm-guide";
import { ACCM_COPY_EN } from "@/content/accm-guide";

export const metadata = accmMetadata(ACCM_COPY_EN);

export default async function EnAccmPage({ searchParams }: { searchParams: Promise<{ step?: string }> }) {
  return <AccmGuide c={ACCM_COPY_EN} step={accmStep((await searchParams).step)} />;
}
