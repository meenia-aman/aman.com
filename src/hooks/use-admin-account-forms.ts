"use client";

import { useActionState, useState } from "react";
import { changePassword, login } from "@/app/admin/actions/account";

export function useAdminLogin() {
  const [state, action, pending] = useActionState(login, {});
  const [email, setEmail] = useState("");
  return { state, action, pending, email, setEmail };
}

export function useChangePassword() {
  return useActionState(changePassword, {});
}
