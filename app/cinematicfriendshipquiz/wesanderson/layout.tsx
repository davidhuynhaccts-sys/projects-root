import type { Metadata } from "next";
import type { ReactNode } from "react";

const title = "The Wes Anderson Friendship Examination";
const description = "Your participation has been requested in a formal examination of friendship. Twelve motion pictures. Two independent rankings. One rather official verdict.";

export const metadata: Metadata = {
  title: { absolute: title },
  description,
  openGraph: {
    title,
    description,
    siteName: "The Department of Cinematic Relations",
    type: "website",
    locale: "en_US",
  },
  twitter: {
    card: "summary",
    title,
    description,
  },
};

export default function ExaminationLayout({ children }: { children: ReactNode }) {
  return <>{children}</>;
}
