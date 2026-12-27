import {createRoot} from 'react-dom/client';
import App from './App.tsx';
import './index.css';
import {ensureMonetagSdkLoaded} from './services/ads/rewardedAdService';
import {initTelegramMiniApp} from './services/telegram/telegramApp';

initTelegramMiniApp();
ensureMonetagSdkLoaded();

createRoot(document.getElementById('root')!).render(<App />);
