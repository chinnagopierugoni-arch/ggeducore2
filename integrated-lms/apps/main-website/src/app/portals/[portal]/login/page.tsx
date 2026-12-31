import { PortalLoginClient } from "./PortalLoginClient";

export function generateStaticParams() {
  return [{ portal: "student" }, { portal: "teacher" }, { portal: "crm" }, { portal: "hrm" }, { portal: "admin" }];
}

export default async function PortalLoginPage({ params }: { params: Promise<{ portal: string }> }) {
  const { portal } = await params;
  return <PortalLoginClient portal={portal} />;
}
