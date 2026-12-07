"use client";

import { motion, useReducedMotion } from "framer-motion";
import Image from "next/image";
import { useActionState, useEffect, useId, useRef, useState, useTransition, type FormEvent } from "react";
import { createPortal } from "react-dom";
import { markPortalArrival } from "./portal-arrival";
import { usePopupMotion } from "./usePopupMotion";
import { firstName } from "./WelcomeArrival";
import { PasswordInput } from "@/components/affiliate/PasswordInput";
import { TimedNotice } from "@/components/affiliate/TimedNotice";
import type { PasswordChangeState } from "@/app/affiliates/actions";

const leaveEase = [0.22, 1, 0.36, 1] as const;

function SignOutForm({ name, signOut }: { name: string; signOut: () => Promise<void> }) {
  const reduce = useReducedMotion();
  const [leaving, setLeaving] = useState(false);
  const [, startTransition] = useTransition();

  useEffect(() => {
    if (!leaving) return;
    const run = window.setTimeout(() => startTransition(() => signOut()), reduce ? 1000 : 1500);
    const recover = window.setTimeout(() => setLeaving(false), 10000);
    return () => {
      window.clearTimeout(run);
      window.clearTimeout(recover);
    };
  }, [leaving, reduce, signOut]);

  function leave(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (leaving) return;
    markPortalArrival();
    setLeaving(true);
  }

  return (
    <form action={signOut} onSubmit={leave}>
      <button
        type="submit"
        disabled={leaving}
        className="inline-flex min-h-11 w-full items-center justify-center rounded-full border border-ink/20 bg-white px-5 text-sm font-medium text-ink hover:bg-background focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink disabled:cursor-default md:w-auto md:px-6 xl:w-full"
      >
        {leaving ? "Signing out…" : "Sign out"}
      </button>
      {leaving
        ? createPortal(
            <motion.div
              role="status"
              aria-live="polite"
              className="fixed inset-0 z-[90] flex items-center justify-center overflow-hidden bg-background px-6"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              transition={{ duration: reduce ? 0 : 0.42, ease: leaveEase }}
            >
              <motion.span
                aria-hidden="true"
                className="absolute top-[10%] left-[calc(50%-220px)] h-[440px] w-[440px] rounded-full bg-[#DBD4BD] blur-3xl"
                initial={{ opacity: 0, scale: 0.85 }}
                animate={{ opacity: 0.85, scale: 1 }}
                transition={{ duration: reduce ? 0 : 0.7, ease: leaveEase }}
              />
              <motion.div
                className="relative text-center"
                initial={reduce ? false : { opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.42, delay: 0.08, ease: leaveEase }}
              >
                <p className="text-[22px] font-semibold tracking-[0.16em] text-brown uppercase">See you soon</p>
                <p className="mt-4 font-serif-italic text-[clamp(5.5rem,11vw,8.5rem)] leading-none text-ink">{firstName(name)}</p>
                <motion.span
                  aria-hidden="true"
                  className="mx-auto mt-5 block h-[3px] w-16 origin-center rounded-full bg-accent"
                  initial={reduce ? false : { scaleX: 0 }}
                  animate={{ scaleX: 1 }}
                  transition={{ duration: 0.45, delay: 0.28, ease: leaveEase }}
                />
              </motion.div>
            </motion.div>,
            document.body,
          )
        : null}
    </form>
  );
}

function ChangePasswordForm({
  action,
}: {
  action: (previous: PasswordChangeState, formData: FormData) => Promise<PasswordChangeState>;
}) {
  const titleId = useId();
  const triggerRef = useRef<HTMLButtonElement>(null);
  const dialogRef = useRef<HTMLDivElement>(null);
  const [open, setOpen] = useState(false);
  const [result, submitPassword, pending] = useActionState(action, null);
  const backdropRef = useRef<HTMLButtonElement>(null);
  const mounted = usePopupMotion(open, dialogRef, { backdropRef });

  useEffect(() => {
    if (!open) return;
    const trigger = triggerRef.current;
    const root = dialogRef.current;
    root?.querySelector<HTMLElement>("input")?.focus();
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    function onKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") {
        event.preventDefault();
        setOpen(false);
        return;
      }
      if (event.key !== "Tab" || !root) return;
      const items = [...root.querySelectorAll<HTMLElement>("button, input")];
      const first = items[0];
      const last = items[items.length - 1];
      if (!first || !last) return;
      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first.focus();
      }
    }
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.body.style.overflow = previousOverflow;
      document.removeEventListener("keydown", onKeyDown);
      trigger?.focus();
    };
  }, [open]);

  return (
    <>
      <button
        ref={triggerRef}
        type="button"
        aria-haspopup="dialog"
        aria-expanded={open}
        onClick={() => setOpen(true)}
        className="inline-flex min-h-11 w-full items-center justify-center rounded-full border border-ink/20 bg-white px-5 text-sm font-medium text-ink hover:bg-background focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink md:w-auto md:px-6 xl:w-full"
      >
        Change password
      </button>
      {mounted
        ? createPortal(
            <div className="fixed inset-0 z-[80] flex items-end justify-center p-4 sm:items-center">
              <button ref={backdropRef} type="button" aria-label="Close change password" className="absolute inset-0 bg-ink/40" onClick={() => setOpen(false)} />
              <div
                ref={dialogRef}
                role="dialog"
                aria-modal="true"
                aria-labelledby={titleId}
                className="relative w-full max-w-sm rounded-[28px] bg-white p-6 text-ink shadow-[0_24px_80px_rgba(51,17,16,0.22)] lg:max-w-lg lg:p-8"
              >
                <h2 id={titleId} className="text-2xl font-medium">
                  Change password
                </h2>
                <form key={result?.status === "saved" ? "saved" : "edit"} action={submitPassword} className="mt-6 space-y-3">
                  {result?.status === "saved" ? <TimedNotice message="Your password is saved." tone="ok" /> : null}
                  {result && result.status !== "saved" ? (
                    <p role="alert" className="rounded-2xl bg-[#FBE3DF] px-3 py-2 text-sm text-[#9B2C1F]">
                      {PASSWORD_MESSAGES[result.status]}
                    </p>
                  ) : null}
                  <label className="block text-sm font-medium text-ink" htmlFor="current-password">
                    Current password
                    <PasswordInput id="current-password" name="current" required autoComplete="current-password" minLength={8} maxLength={128} />
                  </label>
                  <label className="block text-sm font-medium text-ink" htmlFor="new-password">
                    New password
                    <PasswordInput id="new-password" name="password" required autoComplete="new-password" minLength={8} maxLength={128} placeholder="8 or more characters" />
                  </label>
                  <div className="flex flex-wrap gap-3 pt-3">
                    <button
                      type="submit"
                      disabled={pending}
                      className="inline-flex min-h-11 items-center justify-center rounded-full bg-ink px-5 text-sm font-medium text-white hover:bg-brown focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink disabled:opacity-60"
                    >
                      Save password
                    </button>
                    <button
                      type="button"
                      onClick={() => setOpen(false)}
                      className="inline-flex min-h-11 items-center justify-center rounded-full border border-ink/20 px-5 text-sm font-medium text-ink hover:bg-background focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink"
                    >
                      Cancel
                    </button>
                  </div>
                </form>
              </div>
            </div>,
            document.body,
          )
        : null}
    </>
  );
}

function initials(name: string) {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "?";
  const letters = parts.length === 1 ? parts[0].slice(0, 2) : `${parts[0][0]}${parts[parts.length - 1][0]}`;
  return letters.toUpperCase();
}

function Avatar({ name, src }: { name: string; src: string | null }) {
  const [failed, setFailed] = useState(false);
  const letters = initials(name);
  if (!src || failed) {
    return (
      <span className="inline-flex size-11 shrink-0 items-center justify-center rounded-full bg-accent text-sm font-medium text-white" aria-hidden="true">
        {letters}
      </span>
    );
  }
  return (
    <Image
      src={src}
      alt=""
      width={44}
      height={44}
      unoptimized
      className="size-11 shrink-0 rounded-full object-cover"
      onError={() => setFailed(true)}
    />
  );
}

const PASSWORD_MESSAGES: Record<Exclude<NonNullable<PasswordChangeState>["status"], "saved">, string> = {
  current: "That current password didn't match.",
  weak: "Use a password of 8–128 characters.",
  unavailable: "Password change is unavailable right now.",
};

export function ProfileCard({
  name,
  email,
  role,
  avatarUrl,
  signOut,
  changePassword,
}: {
  name: string;
  email: string;
  role: "Admin" | "Main admin" | "Sub admin" | "Affiliate";
  avatarUrl: string | null;
  signOut: () => Promise<void>;
  changePassword?: (previous: PasswordChangeState, formData: FormData) => Promise<PasswordChangeState>;
}) {
  return (
    <section aria-label="Your account" className="rounded-[28px] bg-white p-6">
      <div className="flex flex-col gap-6 md:flex-row md:items-center md:justify-between xl:flex-col xl:items-stretch">
        <div className="flex min-w-0 items-center gap-3 xl:min-w-max">
          <Avatar name={name} src={avatarUrl} />
          <div className="min-w-0 xl:min-w-max">
            <p className="break-words text-sm font-medium leading-5 text-ink">{name}</p>
            <p className="mt-1 break-all text-sm leading-5 text-brown">{email}</p>
            <p className="mt-2">
              <span className="inline-flex rounded-full bg-accent px-3 py-1 text-xs font-medium text-white">{role}</span>
            </p>
          </div>
        </div>
        <div className="flex flex-col gap-3 md:shrink-0">
          <SignOutForm name={name} signOut={signOut} />
          {changePassword ? <ChangePasswordForm action={changePassword} /> : null}
        </div>
      </div>
    </section>
  );
}
