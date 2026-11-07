import { Outlet, useLocation } from 'react-router-dom';
import adminBackground from '@/assets/background.webp';
import adminBackgroundSmall from '@/assets/background-1374.webp';
import corporateBackground from '@/assets/background-corporate.webp';
import corporateBackgroundSmall from '@/assets/background-corporate-900.webp';
import { isCorporatePortal } from '@/config/portal-scope';
import './layout.css';

export default function AuthLayout() {
  const location = useLocation();
  const pageTransitionKey = `${location.pathname}${location.search}${location.hash}`;
  const background = isCorporatePortal
    ? corporateBackground
    : adminBackground;
  const backgroundSrcSet = isCorporatePortal
    ? `${corporateBackgroundSmall} 900w, ${corporateBackground} 1793w`
    : `${adminBackgroundSmall} 1374w, ${adminBackground} 2748w`;

  return (
    <div className="relative min-h-screen overflow-hidden">
      <div className="fixed inset-0 z-0 pointer-events-none">
        <img
          src={background}
          srcSet={backgroundSrcSet}
          sizes="100vw"
          alt=""
          className="h-full w-full object-cover"
          aria-hidden="true"
          loading="eager"
          decoding="async"
        />
      </div>

      <div
        key={pageTransitionKey}
        className="relative z-10 min-h-screen admin-page-transition"
      >
        <Outlet />
      </div>
    </div>
  );
}
