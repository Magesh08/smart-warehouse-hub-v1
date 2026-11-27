import { Bell, Search, Mic, User, Moon, Sun, Command } from "lucide-react";
import { SidebarTrigger } from "@/components/ui/sidebar";
import { useState, useEffect } from "react";

export function TopNavbar() {
  const [dark, setDark] = useState(true);
  const [searchQuery, setSearchQuery] = useState("");

  useEffect(() => {
    document.documentElement.classList.toggle("dark", dark);
  }, [dark]);

  return (
    <header className="h-14 border-b border-[hsl(var(--card-border))] glass-strong flex items-center justify-between px-4 sm:px-6 gap-4 sticky top-0 z-30">
      <div className="flex items-center gap-3">
        <SidebarTrigger className="text-[hsl(var(--fg-muted))] hover:text-[hsl(var(--fg))]" />
      </div>

      <div className="flex-1 max-w-xl hidden md:block">
        <div className="relative">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-[hsl(var(--fg-subtle))]" />
          <input
            type="text"
            placeholder="Search item, SKU, rack..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="input-base w-full h-10 pl-9 pr-12 rounded-xl placeholder:text-[hsl(var(--input-placeholder))]"
          />
          <button className="absolute right-2 top-1/2 -translate-y-1/2 w-8 h-8 rounded-xl bg-[hsl(var(--brand-soft))] flex items-center justify-center hover:bg-[hsl(var(--brand))] hover:text-white transition-colors">
            <Mic className="w-3.5 h-3.5 text-[hsl(var(--brand))]" />
          </button>
        </div>
      </div>

      <div className="flex items-center gap-1">
        <button
          onClick={() => setDark(!dark)}
          className="w-9 h-9 rounded-xl flex items-center justify-center text-[hsl(var(--fg-muted))] hover:text-[hsl(var(--fg))] hover:bg-[hsl(var(--surface-hover))] transition-colors"
        >
          {dark ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
        </button>

        <button className="w-9 h-9 rounded-xl flex items-center justify-center text-[hsl(var(--fg-muted))] hover:text-[hsl(var(--fg))] hover:bg-[hsl(var(--surface-hover))] transition-colors relative">
          <Bell className="w-4 h-4" />
          <span className="absolute top-1.5 right-1.5 w-2 h-2 rounded-full bg-[hsl(var(--danger))]" />
        </button>

        <div className="w-8 h-8 rounded-xl bg-[hsl(var(--brand-soft))] flex items-center justify-center ml-1 cursor-pointer hover:bg-[hsl(var(--brand))] hover:text-white transition-colors">
          <User className="w-4 h-4 text-[hsl(var(--brand))]" />
        </div>

        {/* Mobile search trigger */}
        <button className="md:hidden w-9 h-9 rounded-xl flex items-center justify-center text-[hsl(var(--fg-muted))] hover:text-[hsl(var(--fg))] hover:bg-[hsl(var(--surface-hover))] transition-colors">
          <Command className="w-4 h-4" />
        </button>
      </div>
    </header>
  );
}
