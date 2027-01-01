"use client";

import dynamic from "next/dynamic";

const Loader = () => (
  <div className="rounded-2xl border border-white/15 bg-[#24150F] p-6 text-sm text-[#B8AAA0]">
    Loading portal workspace...
  </div>
);

const AdminPortalViews = dynamic(() => import("./AdminPortalViews"), { loading: Loader });
const CrmPortalViews = dynamic(() => import("./CrmPortalViews"), { loading: Loader });
const HrmPortalViews = dynamic(() => import("./HrmPortalViews"), { loading: Loader });
const TeacherPortalViews = dynamic(() => import("./TeacherPortalViews"), { loading: Loader });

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
    return (
      <AdminPortalViews
        activeTab={activeTab}
        enrollments={enrollments}
        onSelectTab={onSelectTab}
      />
    );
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
