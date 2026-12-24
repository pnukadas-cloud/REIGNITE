import { redirect } from "next/navigation";

export default async function JoinRedirectPage({
  searchParams,
}: {
  searchParams: Promise<{ pin?: string }>;
}) {
  const sp = await searchParams;
  const cleaned = (sp.pin ?? "").replace(/\D/g, "");
  if (cleaned.length === 6) {
    redirect(`/play/${cleaned}`);
  }
  redirect("/");
}

