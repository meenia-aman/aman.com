import { ArrowLeft } from "lucide-react";
import Link from "next/link";
import { ChangePasswordForm } from "@/components/admin-account-forms";
import { requireAdmin } from "@/lib/admin";

export default async function AdminPasswordPage() {
  const { email } = await requireAdmin();
  return (
    <>
      <Link href="/admin" className="back-link"><ArrowLeft size={16} aria-hidden />Content</Link>
      <header className="admin-heading">
        <div>
          <h1>Change password</h1>
          <p className="muted">Signed in as {email}. Changing your password signs you out on all devices.</p>
        </div>
      </header>
      <ChangePasswordForm />
    </>
  );
}
