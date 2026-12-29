"use client";

import { useRef, useSyncExternalStore } from "react";
import { LaptopIcon, MoonIcon, SunIcon } from "lucide-react";
import { useTheme } from "next-themes";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuLabel,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { withThemeTransition } from "@/lib/theme-transition";

type ThemeSwitcherProps = {
  labels: {
    theme: string;
    system: string;
    light: string;
    dark: string;
  };
};

const themeIcons = {
  system: LaptopIcon,
  light: SunIcon,
  dark: MoonIcon,
};

const subscribe = () => () => {};

export function ThemeSwitcher({ labels }: ThemeSwitcherProps) {
  const mounted = useSyncExternalStore(
    subscribe,
    () => true,
    () => false,
  );
  const { theme = "system", setTheme } = useTheme();
  const trigger = useRef<HTMLButtonElement>(null);
  const ThemeIcon = themeIcons[theme as keyof typeof themeIcons] ?? LaptopIcon;

  if (!mounted) {
    return (
      <Button
        disabled
        variant="ghost"
        size="icon-lg"
        className="disabled:opacity-100"
        aria-label={labels.theme}
      >
        <LaptopIcon />
      </Button>
    );
  }

  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        ref={trigger}
        render={
          <Button
            variant="ghost"
            size="icon-lg"
            aria-label={labels.theme}
          />
        }
      >
        <ThemeIcon key={theme} className="animate-in fade-in zoom-in-50 spin-in-45 duration-300" />
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="min-w-40">
        <DropdownMenuRadioGroup value={theme} onValueChange={(value) => withThemeTransition(() => setTheme(value), trigger.current)}>
          <DropdownMenuLabel>{labels.theme}</DropdownMenuLabel>
          <DropdownMenuRadioItem value="system" closeOnClick>
            <LaptopIcon />
            {labels.system}
          </DropdownMenuRadioItem>
          <DropdownMenuRadioItem value="light" closeOnClick>
            <SunIcon />
            {labels.light}
          </DropdownMenuRadioItem>
          <DropdownMenuRadioItem value="dark" closeOnClick>
            <MoonIcon />
            {labels.dark}
          </DropdownMenuRadioItem>
        </DropdownMenuRadioGroup>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
