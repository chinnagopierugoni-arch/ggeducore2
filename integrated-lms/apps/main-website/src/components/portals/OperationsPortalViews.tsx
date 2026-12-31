"use client";

import AdminPortalViews from "./AdminPortalViews";
import CrmPortalViews from "./CrmPortalViews";
import HrmPortalViews from "./HrmPortalViews";
import TeacherPortalViews from "./TeacherPortalViews";

interface Props {
  portal: string;
  activeTab: string;
  enrollments: any[];
  userEmail: string;
  userProfile?: any;
  onSelectTab?: (tab: string) => void;
}

export function OperationsPortalViews({
  portal,
  activeTab,
  enrollments,
  userProfile,
  onSelectTab,
}: Props) {
  if (portal === "admin") {
    return <AdminPortalViews activeTab={activeTab} enrollments={enrollments} />;
  }
  if (portal === "crm") {
    return (
      <CrmPortalViews
        activeTab={activeTab}
        userProfile={userProfile}
        onSelectTab={onSelectTab}
      />
    );
  }
  if (portal === "hrm") {
    return <HrmPortalViews activeTab={activeTab} userProfile={userProfile} />;
  }
  if (portal === "teacher") {
    return <TeacherPortalViews activeTab={activeTab} onSelectTab={onSelectTab} />;
  }
  return (
    <div className="rounded-3xl border border-white/15 bg-[#24150F] p-6 text-sm text-[#B8AAA0]">
      Unsupported portal module: {portal}
    </div>
  );
}
