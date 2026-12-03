import { createRoot } from 'react-dom/client';
import { App } from './App';
import './styles.css';
import './skins/skins.css';
import './skins/xseries.css';
import './skins/lp15.css';

createRoot(document.getElementById('root')!).render(<App />);
