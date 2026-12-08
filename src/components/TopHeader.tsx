import { UserPlus } from 'lucide-react';
import type { SidebarTab } from '../types/mirror';

interface TopHeaderProps {
  activeTab: SidebarTab;
  onSelectTab: (tab: SidebarTab) => void;
  onOpenEnroll: () => void;
}

const NAV_ITEMS: Array<{ id: SidebarTab; label: string }> = [
  { id: 'rollcall', label: 'ROLL CALL' },
  { id: 'sheet', label: 'ATTENDANCE SHEET' },
  { id: 'students', label: 'STUDENTS' },
  { id: 'calibration', label: 'CALIBRATION' },
];

export function TopHeader({
  activeTab,
  onSelectTab,
  onOpenEnroll,
}: TopHeaderProps) {
  return (
    <header className="sticky top-0 z-30 h-16 glass-header px-5 lg:px-7 flex items-center justify-between gap-8">
      {/* Zone 1: Single-element Brand Wordmark */}
      <button
        type="button"
        onClick={() => onSelectTab('rollcall')}
        className="font-display text-lg font-bold tracking-[0.14em] uppercase text-[#0F2140] hover:text-blue-700 transition-colors whitespace-nowrap shrink-0"
      >
        LUMEN MIRROR
      </button>

      {/* Zone 2: Clean single-line uppercase navigation links */}
      <nav
        aria-label="School attendance workspace"
        className="hidden md:flex items-center gap-8 text-xs font-semibold tracking-[0.12em] uppercase"
      >
        {NAV_ITEMS.map((item) => {
          const isActive = activeTab === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => onSelectTab(item.id)}
              className={`relative py-5 transition-colors whitespace-nowrap shrink-0 ${
                isActive
                  ? 'text-blue-800'
                  : 'text-[#3B5278] hover:text-[#0F2140]'
              }`}
            >
              {item.label}
              {isActive && (
                <span
                  aria-hidden="true"
                  className="absolute inset-x-0 bottom-0 h-[2.5px] rounded-full bg-blue-700"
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
          className="inline-flex items-center gap-2 px-4 py-2.5 text-xs font-bold tracking-[0.1em] uppercase text-white bg-[#1D4ED8] hover:bg-[#1E40AF] active:bg-[#1E3A8A] rounded-xl shadow-[0_6px_18px_rgba(29,78,216,0.28)] transition-colors whitespace-nowrap shrink-0 min-h-[40px]"
        >
          <UserPlus className="w-4 h-4 shrink-0" aria-hidden="true" />
          <span>ENROLL STUDENT</span>
        </button>
      </div>
    </header>
  );
}
