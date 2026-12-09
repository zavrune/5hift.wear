import { redirect } from "next/navigation";
import { getAdminSession } from "@/lib/auth";
import AdminLayoutShell from "@/components/AdminLayoutShell";

export const metadata = {
  title: "لوحة التحكم | 5HIFT ADMIN",
  robots: { index: false, follow: false },
};

export const dynamic = "force-dynamic";

export default async function AdminLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const admin = await getAdminSession();
  if (!admin) redirect("/admin/login");

  return <AdminLayoutShell>{children}</AdminLayoutShell>;
}
