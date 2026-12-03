import {createRoot} from 'react-dom/client';
import Page from './page.jsx';
document.getElementById('bootProgress').value=2;
document.getElementById('bootLabel').textContent='2/3 · 正在打开牌桌';
createRoot(document.getElementById('game')).render(<Page/>);
