import type { Metadata } from "next";
import { TransferPage } from "@/components/landing/transfer-page";
import { TRANSFER_PAGE_COPY_EN } from "@/content/landing";

export const metadata: Metadata = {
  title: TRANSFER_PAGE_COPY_EN.title,
  alternates: { canonical: "/en/accm/transfer", languages: { en: "/en/accm/transfer", "fil-PH": "/accm/transfer", "x-default": "/accm/transfer" } },
};

export default function EnAccmTransferPage() {
  return <TransferPage lang="en" />;
}
