import { Suspense } from "react";
import { LandingPage } from "@/components/landing/landing-page";
import { LandingPageLoading } from "@/components/landing/landing-page";

export const metadata = {
  title: "CampusCare | Campus healthcare, connected",
  description:
    "Coordinate campus health appointments, OPD queues, and emergency response through one accessible platform.",
};

export default function HomePage() {
  return (
    <Suspense fallback={<LandingPageLoading />}>
      <LandingPage />
    </Suspense>
  );
}
