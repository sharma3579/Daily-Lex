import {createRoot} from 'react-dom/client';
import App from './App.tsx';
import './index.css';
import {ensureMonetagSdkLoaded} from './services/ads/rewardedAdService';

ensureMonetagSdkLoaded();

createRoot(document.getElementById('root')!).render(<App />);
