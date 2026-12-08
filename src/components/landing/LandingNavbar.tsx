import { useState } from 'react';
import { Menu } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Sheet, SheetContent, SheetHeader, SheetTitle } from '@/components/ui/sheet';

interface LandingNavbarProps {
  onExploreDashboard: () => void;
}

const NAV_LINKS = [
  { href: '#features', label: 'Features' },
  { href: '#how-it-works', label: 'How It Works' },
  { href: '#ai-maintenance', label: 'AI Maintenance' },
  { href: '#impact', label: 'Impact' },
];

export function LandingNavbar({ onExploreDashboard }: LandingNavbarProps) {
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  return (
    <header className="sticky top-0 z-40 border-b border-border bg-background/85 backdrop-blur-md">
      <div className="mx-auto flex h-16 max-w-7xl items-center justify-between gap-8 px-4 sm:px-6 lg:px-8">
        {/* Zone 1: Single-line Brand Wordmark */}
        <a
          href="#top"
          className="font-heading text-lg font-bold tracking-tight text-foreground whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-400 rounded-md"
        >
          CampusCare <span className="text-teal-400">AI</span>
        </a>

        {/* Zone 2: 4 concise single-line navigation links */}
        <nav
          aria-label="Landing page sections"
          className="hidden md:flex items-center gap-7 text-sm font-medium text-muted-foreground"
        >
          {NAV_LINKS.map((link) => (
            <a
              key={link.href}
              href={link.href}
              className="relative py-1 transition-colors duration-150 hover:text-foreground whitespace-nowrap shrink-0 after:absolute after:inset-x-0 after:bottom-0 after:h-px after:origin-left after:scale-x-0 after:bg-teal-400 after:transition-transform after:duration-200 hover:after:scale-x-100"
            >
              {link.label}
            </a>
          ))}
        </nav>

        {/* Zone 3: 1 Primary CTA */}
        <div className="flex items-center gap-2 shrink-0">
          <Button
            type="button"
            size="sm"
            onClick={onExploreDashboard}
            className="hidden sm:inline-flex h-9 bg-teal-500 px-4 text-xs font-semibold text-slate-950 transition-colors duration-150 hover:bg-teal-400 whitespace-nowrap shrink-0"
          >
            Explore Dashboard
          </Button>

          <Button
            type="button"
            variant="ghost"
            size="icon-sm"
            onClick={() => setMobileMenuOpen(true)}
            aria-label="Open navigation menu"
            className="text-muted-foreground hover:text-foreground md:hidden"
          >
            <Menu className="size-5" aria-hidden="true" />
          </Button>
        </div>
      </div>

      <Sheet open={mobileMenuOpen} onOpenChange={setMobileMenuOpen}>
        <SheetContent side="right" className="w-[280px] border-l border-border bg-card">
          <SheetHeader className="border-b border-border pb-4 text-left">
            <SheetTitle className="font-heading text-base font-bold text-foreground">
              CampusCare <span className="text-teal-400">AI</span>
            </SheetTitle>
          </SheetHeader>
          <nav className="flex flex-col gap-2 py-4">
            {NAV_LINKS.map((link) => (
              <a
                key={link.href}
                href={link.href}
                onClick={() => setMobileMenuOpen(false)}
                className="rounded-lg px-3 py-2.5 text-sm font-medium text-muted-foreground transition-colors hover:bg-secondary hover:text-foreground"
              >
                {link.label}
              </a>
            ))}
          </nav>
          <div className="mt-2 border-t border-border pt-4">
            <Button
              type="button"
              onClick={() => {
                setMobileMenuOpen(false);
                onExploreDashboard();
              }}
              className="w-full bg-teal-500 font-semibold text-slate-950 hover:bg-teal-400"
            >
              Explore Dashboard
            </Button>
          </div>
        </SheetContent>
      </Sheet>
    </header>
  );
}
