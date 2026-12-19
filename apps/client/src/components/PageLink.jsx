import { Link, useNavigate } from 'react-router';
import { changeSurface } from '../lib/surface-motion';

// Public links keep their real href for copying, modified clicks and new tabs.
export function PageLink({ to, children, className }) {
  const navigate = useNavigate();
  return (
    <Link to={to} className={className} onClick={(event) => {
      if (event.button !== 0 || event.metaKey || event.altKey || event.ctrlKey || event.shiftKey) return;
      event.preventDefault();
      changeSurface('public-page', () => navigate(to), { backwards: to === '/welcome' });
    }}>
      {children}
    </Link>
  );
}
