import type { Metadata } from "next";
import { ForgetDevice } from "@/components/ForgetDevice";
import { MaintenanceSign } from "@/components/MaintenanceSign";

/** Shown in place of every page while MAINTENANCE=1 (src/proxy.ts); otherwise /udrzba redirects home. */
export const metadata: Metadata = { title: "Nutri – údržba" };

export default function MaintenancePage() {
  return (
    <>
      <ForgetDevice />
      <MaintenanceSign />
    </>
  );
}
