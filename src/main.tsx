import { createRoot } from 'react-dom/client';
import { App } from './App';
import { initWhatsNew } from './shared/whatsNew';
import './styles.css';
import './skins/skins.css';
import './skins/xseries.css';
import './skins/lp15.css';

// before anything saves to this device, so brand-new users don't get "What's new"
initWhatsNew();

createRoot(document.getElementById('root')!).render(<App />);
