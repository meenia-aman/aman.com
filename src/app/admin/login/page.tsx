import { LockKeyhole } from "lucide-react";
import { redirect } from "next/navigation";
import { authReady, isAdmin } from "@/auth";
import { AdminLoginForm } from "@/components/admin-account-forms";

export default async function LoginPage({ searchParams }: { searchParams: Promise<{ changed?: string; error?: string }> }) {
  const [{ changed, error }, signedIn] = await Promise.all([searchParams, isAdmin()]);
  if (signedIn) redirect("/admin");

  return (
    <section className="login-card">
      <span className="project-icon"><LockKeyhole size={20} aria-hidden /></span>
      <h1>Site admin</h1>
      <p className="muted">Sign in with your admin email and password.</p>
      {changed === "1" && <p role="status" className="form-success">Password changed. Sign in with your new password.</p>}
      {error && <p role="alert" className="form-error">Sign-in failed. Try again.</p>}
      {authReady() ? <AdminLoginForm />
        : <p className="empty-state">Set up PostgreSQL and the admin account using the README to enable sign-in.</p>}
    </section>
  );
}
