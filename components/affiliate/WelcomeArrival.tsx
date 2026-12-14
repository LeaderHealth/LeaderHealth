"use client";

import { motion, useReducedMotion } from "framer-motion";
import { createContext, useContext, useEffect, useRef, useState, type ReactNode } from "react";
import { WELCOME_COOKIE } from "@/lib/affiliate/welcome";

const SplashReadyContext = createContext(true);

export function useDashboardSplashReady() {
  return useContext(SplashReadyContext);
}

const ease = [0.22, 1, 0.36, 1] as const;

function clearWelcomeCookie() {
  const secure = window.location.protocol === "https:" ? "; Secure" : "";
  document.cookie = `${WELCOME_COOKIE}=; Max-Age=0; path=/; SameSite=Lax${secure}`;
}

export function firstName(name: string) {
  return name.trim().split(/\s+/)[0] || "there";
}

export function WelcomeArrival({
  name,
  welcome,
  children,
}: {
  name: string;
  welcome: boolean;
  children: ReactNode;
}) {
  const reduced = useReducedMotion();
  const [cover, setCover] = useState(welcome);
  const [ready, setReady] = useState(!welcome);
  const finished = useRef(false);

  const finishSplash = useRef(() => {
    if (finished.current) return;
    finished.current = true;
    setCover(false);
    setReady(true);
  });

  useEffect(() => {
    if (!welcome) {
      finishSplash.current();
      return;
    }
    clearWelcomeCookie();
    const backup = window.setTimeout(() => finishSplash.current(), reduced ? 1700 : 3600);
    return () => window.clearTimeout(backup);
  }, [welcome, reduced]);

  const arrive = welcome && !reduced;

  return (
    <SplashReadyContext.Provider value={ready}>
      {children}
      {cover ? (
        <motion.div
          role="status"
          aria-live="polite"
          className="fixed inset-0 z-[80] flex items-center justify-center overflow-hidden bg-background px-6"
          initial={{ opacity: 1 }}
          animate={{ opacity: 0 }}
          transition={reduced ? { duration: 0.25, delay: 1.2 } : { delay: 2.2, duration: 0.7, ease }}
          onAnimationComplete={() => finishSplash.current()}
        >
          <motion.span
            aria-hidden="true"
            className="pointer-events-none absolute top-[8%] left-[calc(50%-230px)] h-[460px] w-[460px] rounded-full bg-[#DBD4BD] blur-3xl"
            initial={arrive ? { opacity: 0, scale: 0.82 } : { opacity: 0.9 }}
            animate={{ opacity: 0.9, scale: 1 }}
            transition={{ duration: 0.8, ease }}
          />
          <motion.span
            aria-hidden="true"
            className="pointer-events-none absolute bottom-[8%] left-[18%] h-56 w-56 rounded-full bg-[#DBD4BD] blur-3xl"
            initial={arrive ? { opacity: 0, scale: 0.8 } : { opacity: 0.7 }}
            animate={{ opacity: 0.7, scale: 1 }}
            transition={{ duration: 0.9, ease }}
          />
          <motion.span
            aria-hidden="true"
            className="pointer-events-none absolute right-[16%] bottom-[18%] h-48 w-48 rounded-full bg-[#331110]/10 blur-3xl"
            initial={arrive ? { opacity: 0, scale: 0.75 } : { opacity: 1 }}
            animate={{ opacity: 1, scale: 1 }}
            transition={{ duration: 0.9, delay: arrive ? 0.08 : 0, ease }}
          />
          <motion.div
            initial={arrive ? { opacity: 0, y: 14 } : false}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.55, ease }}
            className="relative text-center"
          >
            <p className="text-[22px] font-semibold tracking-[0.16em] text-brown uppercase">Welcome back</p>
            <p className="mt-4 font-serif-italic text-[clamp(5.5rem,11vw,8.5rem)] leading-none text-ink">{firstName(name)}</p>
            <motion.span
              aria-hidden="true"
              className="mx-auto mt-5 block h-[3px] w-16 origin-center rounded-full bg-accent"
              initial={arrive ? { scaleX: 0 } : { scaleX: 1 }}
              animate={{ scaleX: 1 }}
              transition={{ duration: 0.45, delay: arrive ? 0.28 : 0, ease }}
            />
          </motion.div>
        </motion.div>
      ) : null}
    </SplashReadyContext.Provider>
  );
}
