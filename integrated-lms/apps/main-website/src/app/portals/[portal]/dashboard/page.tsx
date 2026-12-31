import { PortalDashboardClient } from "./PortalDashboardClient";

export function generateStaticParams() {
  return [{ portal: "student" }, { portal: "teacher" }, { portal: "crm" }, { portal: "hrm" }, { portal: "admin" }];
}

export default async function PortalDashboardPage({ params }: { params: Promise<{ portal: string }> }) {
  const { portal } = await params;
  return <PortalDashboardClient portal={portal} />;
}
