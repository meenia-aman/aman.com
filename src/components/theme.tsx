"use client";

import { ThemeProvider } from "next-themes";
import { Monitor, Moon, Sun } from "lucide-react";
import type { ReactNode } from "react";
import { useColorTheme } from "@/hooks/use-color-theme";

export function Theme({ children }: { children: ReactNode }) {
  return <ThemeProvider attribute="data-theme" defaultTheme="system" enableSystem disableTransitionOnChange>{children}</ThemeProvider>;
}

export function ThemeSelect() {
  const { value, setTheme } = useColorTheme();
  const Icon = value === "dark" ? Moon : value === "light" ? Sun : Monitor;

  return (
    <label className="theme-select" title="Color theme">
      <Icon size={17} aria-hidden />
      <select aria-label="Color theme" value={value} onChange={(event) => setTheme(event.target.value)}>
        <option value="system">System</option>
        <option value="light">Light</option>
        <option value="dark">Dark</option>
      </select>
    </label>
  );
}
