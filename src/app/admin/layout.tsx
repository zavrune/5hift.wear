import { redirect } from "next/navigation";
import { getAdminSession } from "@/lib/auth";
import AdminLayoutShell from "@/components/AdminLayoutShell";

export const metadata = {
  title: "لوحة التحكم | 5HIFT ADMIN",
  robots: { index: false, follow: false },
};

export default async function AdminLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return <AdminLayoutShell>{children}</AdminLayoutShell>;
}
