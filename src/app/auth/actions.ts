"use server";

import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";

import { createClient } from "@/lib/supabase/server";
import { classifySignInError } from "@/lib/auth/sign-in-error";

export async function signUp(formData: FormData) {
  const firstName = String(formData.get("firstName") ?? "").trim();
  const lastName = String(formData.get("lastName") ?? "").trim();
  const email = String(formData.get("email") ?? "").trim();
  const password = String(formData.get("password") ?? "");

  const displayName = `${firstName} ${lastName}`.trim();

  if (!firstName || !lastName || !email || !password) {
    redirect("/auth?mode=signup&error=missing-fields");
  }

  const requestHeaders = await headers();
  const origin = requestHeaders.get("origin") ?? "http://localhost:3000";

  const supabase = await createClient();

  const { data, error } = await supabase.auth.signUp({
    email,
    password,
    options: {
      emailRedirectTo: `${origin}/auth/confirm`,
      data: {
        display_name: displayName,
      },
    },
  });

  if (error) {
    redirect("/auth?mode=signup&error=signup-failed");
  }

  revalidatePath("/", "layout");

  if (data.session) {
    redirect("/dashboard");
  }

  redirect("/auth?mode=verify-email");
}

export async function signIn(formData: FormData) {
  const email = String(formData.get("email") ?? "").trim();
  const password = String(formData.get("password") ?? "");

  if (!email || !password) {
    redirect("/auth?mode=login&error=missing-fields");
  }

  const supabase = await createClient();

  const { error } = await supabase.auth.signInWithPassword({
    email,
    password,
  });

  if (error) {
    redirect(`/auth?mode=login&error=${classifySignInError(error)}`);
  }

  revalidatePath("/", "layout");
  redirect("/dashboard");
}

export async function signOut() {
  const supabase = await createClient();

  await supabase.auth.signOut();

  revalidatePath("/", "layout");
  redirect("/auth?mode=login");
}

export async function requestPasswordReset(formData: FormData) {
  const email = String(formData.get("email") ?? "").trim();
  if (!email) redirect("/auth?mode=forgot-password&error=missing-fields");
  const requestHeaders = await headers();
  const origin = requestHeaders.get("origin") ?? "http://localhost:3000";
  const supabase = await createClient();
  const { error } = await supabase.auth.resetPasswordForEmail(email, {
    redirectTo: `${origin}/auth/confirm?next=${encodeURIComponent("/auth?mode=reset-password")}`,
  });
  // Always show the same confirmation screen: never reveal whether the
  // account exists. Rate-limit errors are the one exception worth naming,
  // because the user must wait instead of retrying.
  if (error?.code === "over_email_send_rate_limit") {
    redirect("/auth?mode=forgot-password&error=email-rate-limit");
  }
  redirect("/auth?mode=verify-email");
}

export async function updatePassword(formData: FormData) {
  const password = String(formData.get("password") ?? "");
  const confirmPassword = String(formData.get("confirmPassword") ?? "");
  if (password.length < 8) redirect("/auth?mode=reset-password&error=weak-password");
  if (password !== confirmPassword) redirect("/auth?mode=reset-password&error=password-mismatch");
  const supabase = await createClient();
  const { data: userData } = await supabase.auth.getUser();
  if (!userData.user) redirect("/auth?mode=forgot-password&error=reset-link-expired");
  const { error } = await supabase.auth.updateUser({ password });
  if (error) redirect("/auth?mode=reset-password&error=reset-failed");
  revalidatePath("/", "layout");
  redirect("/dashboard");
}

export async function resendConfirmation(formData: FormData) {
  const email = String(formData.get("email") ?? "").trim();
  if (!email) redirect("/auth?mode=verify-email&error=missing-fields");
  const requestHeaders = await headers();
  const origin = requestHeaders.get("origin") ?? "http://localhost:3000";
  const supabase = await createClient();
  const { error } = await supabase.auth.resend({
    type: "signup",
    email,
    options: { emailRedirectTo: `${origin}/auth/confirm` },
  });
  if (error?.code === "over_email_send_rate_limit") {
    redirect("/auth?mode=verify-email&error=email-rate-limit");
  }
  // Same screen either way: never reveal whether the account exists.
  redirect("/auth?mode=verify-email&resent=1");
}
