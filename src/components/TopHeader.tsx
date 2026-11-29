import { UserPlus } from 'lucide-react';
import type { SidebarTab } from '../types/mirror';

interface TopHeaderProps {
  activeTab: SidebarTab;
  onSelectTab: (tab: SidebarTab) => void;
  onOpenEnroll: () => void;
}

const NAV_ITEMS: Array<{ id: SidebarTab; label: string }> = [
  { id: 'inspector', label: 'Live Mirror' },
  { id: 'roster', label: 'Team Roster' },
  { id: 'log', label: 'Activity Log' },
  { id: 'calibration', label: 'Calibration' },
];

export function TopHeader({
  activeTab,
  onSelectTab,
  onOpenEnroll,
}: TopHeaderProps) {
  return (
    <header className="sticky top-0 z-30 h-14 bg-[#07090E]/95 backdrop-blur-sm border-b border-slate-800/90 px-4 sm:px-6 flex items-center justify-between gap-8">
      {/* Zone 1: Single-element Brand Wordmark */}
      <button
        type="button"
        onClick={() => onSelectTab('inspector')}
        className="font-display text-lg font-semibold tracking-tight text-slate-50 hover:text-cyan-300 transition-colors whitespace-nowrap shrink-0"
      >
        Lumen Mirror
      </button>

      {/* Zone 2: Clean single-line text navigation links */}
      <nav
        aria-label="Primary workspace navigation"
        className="hidden md:flex items-center gap-7 text-sm font-medium"
      >
        {NAV_ITEMS.map((item) => {
          const isActive = activeTab === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => onSelectTab(item.id)}
              className={`relative py-4 transition-colors whitespace-nowrap shrink-0 ${
                isActive
                  ? 'text-slate-50'
                  : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              {item.label}
              {isActive && (
                <span
                  aria-hidden="true"
                  className="absolute inset-x-0 bottom-0 h-0.5 bg-cyan-400"
                />
              )}
            </button>
          );
        })}
      </nav>

      {/* Zone 3: Single primary CTA */}
      <div className="flex items-center shrink-0">
        <button
          type="button"
          onClick={onOpenEnroll}
          className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium text-slate-950 bg-cyan-400 hover:bg-cyan-300 active:bg-cyan-500 rounded-md transition-colors whitespace-nowrap shrink-0 min-h-[38px]"
        >
          <UserPlus className="w-4 h-4 shrink-0" aria-hidden="true" />
          <span>Enroll Face</span>
        </button>
      </div>
    </header>
  );
}
