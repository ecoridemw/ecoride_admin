import { Outlet, useLocation } from 'react-router-dom';
import background from '@/assets/background.png';
import './layout.css';

export default function AuthLayout() {
  const location = useLocation();
  const pageTransitionKey = `${location.pathname}${location.search}${location.hash}`;

  return (
    <div className="relative min-h-screen overflow-hidden">
      <div className="fixed inset-0 z-0 pointer-events-none">
        <img
          src={background}
          alt=""
          className="h-full w-full object-cover"
          aria-hidden="true"
          loading="eager"
        />
      </div>

      <div key={pageTransitionKey} className="relative z-10 min-h-screen admin-page-transition">
        <Outlet />
      </div>
    </div>
  );
}