import type { Metadata } from "next";

import { GuideView } from "@/components/guide/guide-view";

export const metadata: Metadata = {
  title: "Guide · Tokenledger",
  description:
    "How to connect providers, sync spend, and read your Tokenledger.",
};

export default function GuidePage() {
  return (
    <main>
      <GuideView />
    </main>
  );
}
