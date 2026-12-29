import { createRoot } from 'react-dom/client';
import { DesktopApp } from './desktop/DesktopApp.tsx';
import './index.css';

// Strictly mounts ONLY the isolated Desktop Client — zero Admin Console or internal schema bundles.
createRoot(document.getElementById('root')!).render(<DesktopApp />);
