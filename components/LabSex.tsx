"use client";

import { createContext, useContext, useMemo, useState } from "react";

type LabSex = "Men" | "Women" | null;

const LabSexContext = createContext<{ sex: LabSex; setSex: (sex: "Men" | "Women") => void } | null>(null);

export function LabSexProvider({ children }: { children: React.ReactNode }) {
  const [sex, setSex] = useState<LabSex>(null);
  const value = useMemo(() => ({ sex, setSex }), [sex]);
  return <LabSexContext.Provider value={value}>{children}</LabSexContext.Provider>;
}

export function useLabSex() {
  return useContext(LabSexContext);
}
