"use client";

import { Dropdown } from "./Dropdown";

export type FilterOption = { value: string; label: string };

type DropdownProps = {
  label: string;
  options: FilterOption[];
  value?: string;
  defaultValue?: string;
  onChange?: (value: string) => void;
  placeholder?: string;
  name?: string;
  required?: boolean;
  variant?: "filter" | "field";
  className?: string;
};

export function FilterDropdown({ label, options, value, defaultValue = "", onChange, placeholder = "", name, required, variant = "filter", className = "" }: DropdownProps) {
  const field = variant === "field";
  const current = value ?? defaultValue;
  const active = !field && current !== "";
  const triggerTone = field
    ? "w-full border-ink/40 bg-background text-ink hover:border-ink/60"
    : active
      ? "min-w-[9.5rem] border-ink bg-ink font-medium text-white"
      : "min-w-[9.5rem] border-[#E8DEDC] bg-white font-medium text-ink hover:border-[#CDBDBA] hover:bg-[#FBF9F8]";

  return (
    <Dropdown
      label={label}
      options={options}
      value={value}
      defaultValue={defaultValue}
      onChange={(next) => onChange?.(next)}
      placeholder={placeholder}
      name={name}
      required={required}
      className={`${field ? "flex w-full flex-col gap-1.5" : "inline-flex"} ${className}`}
      triggerClassName={`flex h-11 items-center justify-between gap-3 rounded-full border pl-[18px] pr-4 text-left text-sm transition-colors duration-[140ms] ${triggerTone}`}
    />
  );
}
