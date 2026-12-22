import React from "react";
import { RoleAuthPage } from "@/components/RoleAuthPage";

export default function HrLoginPage({
  searchParams,
}: {
  searchParams?: { redirect?: string };
}) {
  return <RoleAuthPage role="hr" redirectPath={searchParams?.redirect} />;
}
