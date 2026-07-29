import { useMemo, useState } from 'react';
import { useLocation } from 'react-router-dom';
import PlayCircleFilledWhiteOutlinedIcon from '@mui/icons-material/PlayCircleFilledWhiteOutlined';
import HelpOutlineOutlinedIcon from '@mui/icons-material/HelpOutlineOutlined';
import { YouTubeVideoModal } from './youtube-video-modal';

interface PageVideoConfig {
  title: string;
  description: string;
  envKey: string;
  defaultUrl: string;
}

const PAGE_VIDEO_MAP: Record<string, PageVideoConfig> = {
  '/corporate-admin': {
    title: 'Corporate Dashboard Overview',
    description: 'Learn how to monitor active business rides, pending requests, budget limits, and monthly spending.',
    envKey: 'VITE_CORPORATE_VIDEO_DASHBOARD',
    defaultUrl: 'https://www.youtube.com/watch?v=dQw4w9WgXcQ',
  },
  '/corporate-admin/employees': {
    title: 'Employee Roster & CSV Import',
    description: 'Learn how to add employees, bulk-import via CSV, set department assignments, and manage ride permissions.',
    envKey: 'VITE_CORPORATE_VIDEO_EMPLOYEES',
    defaultUrl: 'https://www.youtube.com/watch?v=dQw4w9WgXcQ',
  },
  '/corporate-admin/rides': {
    title: 'Corporate Rides & Dispatch Activity',
    description: 'Learn how to audit completed corporate rides, track live trips, view route maps, and export trip records.',
    envKey: 'VITE_CORPORATE_VIDEO_RIDES',
    defaultUrl: 'https://www.youtube.com/watch?v=dQw4w9WgXcQ',
  },
  '/corporate-admin/department-spending': {
    title: 'Cost Centres & Department Budgets',
    description: 'Learn how to assign cost centre codes, configure monthly budget limits, and track department expense distribution.',
    envKey: 'VITE_CORPORATE_VIDEO_DEPARTMENT_SPENDING',
    defaultUrl: 'https://www.youtube.com/watch?v=dQw4w9WgXcQ',
  },
  '/corporate-admin/controls': {
    title: 'Travel Policy & Restriction Rules',
    description: 'Learn how to set maximum fare caps, surge limits, timing windows, geofence zones, and manager approval triggers.',
    envKey: 'VITE_CORPORATE_VIDEO_CONTROLS',
    defaultUrl: 'https://www.youtube.com/watch?v=dQw4w9WgXcQ',
  },
  '/corporate-admin/finance': {
    title: 'Invoices & Monthly Billing',
    description: 'Learn how to view monthly corporate statements, download tax invoices, and verify payment bank accounts.',
    envKey: 'VITE_CORPORATE_VIDEO_FINANCE',
    defaultUrl: 'https://www.youtube.com/watch?v=dQw4w9WgXcQ',
  },
  '/corporate-admin/workforce': {
    title: 'Shift Manifests & Group Commutes',
    description: 'Learn how to create shift commute routes, schedule employee pickup windows, and automate recurring group rides.',
    envKey: 'VITE_CORPORATE_VIDEO_WORKFORCE',
    defaultUrl: 'https://www.youtube.com/watch?v=dQw4w9WgXcQ',
  },
  '/corporate-admin/drivers': {
    title: 'Preferred Corporate Drivers',
    description: 'Learn how to approve dedicated corporate drivers, view vehicle credentials, and set driver preferences.',
    envKey: 'VITE_CORPORATE_VIDEO_DRIVERS',
    defaultUrl: 'https://www.youtube.com/watch?v=dQw4w9WgXcQ',
  },
  '/corporate': {
    title: 'Corporate Management Overview',
    description: 'Learn how to overview companies, corporate accounts, travel policies, and system-wide corporate settings.',
    envKey: 'VITE_CORPORATE_VIDEO_COMPANY_DETAIL',
    defaultUrl: 'https://www.youtube.com/watch?v=dQw4w9WgXcQ',
  },
};

export function CorporatePageFooter() {
  const location = useLocation();
  const [isVideoOpen, setIsVideoOpen] = useState(false);

  const activeConfig = useMemo<PageVideoConfig>(() => {
    // Check exact path or prefix match (e.g. /corporate/companyId)
    const exactMatched = PAGE_VIDEO_MAP[location.pathname];
    if (exactMatched) return exactMatched;

    if (location.pathname.startsWith('/corporate/')) {
      return {
        title: 'Company Account & Profile Details',
        description: 'Learn how to manage company account details, travel policy, and corporate admin privileges.',
        envKey: 'VITE_CORPORATE_VIDEO_COMPANY_DETAIL',
        defaultUrl: 'https://www.youtube.com/watch?v=dQw4w9WgXcQ',
      };
    }

    return {
      title: 'Ecoride Corporate Portal Guide',
      description: 'Learn how to navigate and manage your company business travel portal.',
      envKey: 'VITE_CORPORATE_VIDEO_DEFAULT',
      defaultUrl: 'https://www.youtube.com/watch?v=dQw4w9WgXcQ',
    };
  }, [location.pathname]);

  const videoUrl = useMemo(() => {
    const envVal = (import.meta.env as Record<string, string>)[activeConfig.envKey];
    if (envVal && envVal.trim().length > 0) return envVal.trim();
    const defaultEnv = import.meta.env.VITE_CORPORATE_VIDEO_DEFAULT;
    if (defaultEnv && defaultEnv.trim().length > 0) return defaultEnv.trim();
    return '';
  }, [activeConfig]);

  return (
    <footer className="sticky bottom-0 z-30 mt-8 border border-[--brand] bg-card/95 backdrop-blur-md p-4 sm:p-4 rounded-xl shadow-lg transition-all">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-center gap-3 min-w-0">
          <div className="flex shrink-0 items-center justify-center rounded-lg bg-[--brand]-500/10 text-[--brand] dark:bg-teal-500/20 dark:text-teal-400">
            <HelpOutlineOutlinedIcon sx={{ fontSize: 20 }} />
          </div>
          <div className="min-w-0">
            <h4 className="text-xs font-semibold text-foreground flex items-center gap-1.5">
              <span>Need help with {activeConfig.title}?</span>
            </h4>
            <p className="text-xs text-muted-foreground line-clamp-1 mt-0.5">
              {activeConfig.description}
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={() => setIsVideoOpen(true)}
          className="btn-secondary flex items-center justify-center gap-2 whitespace-nowrap py-1.5 px-3.5 text-xs font-medium text-teal-700 dark:text-teal-300 border-teal-500/30 hover:border-teal-500/60 transition-colors shrink-0"
        >
          <PlayCircleFilledWhiteOutlinedIcon sx={{ fontSize: 18 }} />
          <span>Watch Video Guide</span>
        </button>
      </div>

      <YouTubeVideoModal
        isOpen={isVideoOpen}
        onClose={() => setIsVideoOpen(false)}
        videoUrl={videoUrl}
        title={activeConfig.title}
      />
    </footer>
  );
}
