import { WorkspaceClient } from "@/components/WorkspaceClient";

export default async function WorkspacePage({
  searchParams
}: {
  searchParams?: Promise<{ resume_id?: string }>;
}) {
  const params = (await searchParams) ?? {};
  return <WorkspaceClient requestedResumeId={params.resume_id ?? null} />;
}
