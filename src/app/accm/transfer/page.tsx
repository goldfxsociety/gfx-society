import type { Metadata } from "next";
import { TransferPage } from "@/components/landing/transfer-page";
import { TRANSFER_PAGE_COPY } from "@/content/landing";

export const metadata: Metadata = {
  title: TRANSFER_PAGE_COPY.title,
  alternates: { canonical: "/accm/transfer", languages: { en: "/en/accm/transfer", "fil-PH": "/accm/transfer", "x-default": "/accm/transfer" } },
};

export default function AccmTransferPage() {
  return <TransferPage lang="tl" />;
}
