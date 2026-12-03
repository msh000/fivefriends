// This markup precedes the application payload so the browser can paint while receiving it.
export const bootScreen='<div id="tableBoot" role="status" style="height:75vh;display:grid;place-content:center;gap:12px;text-align:center;font:16px system-ui"><b>五人升级</b><progress id="bootProgress" value="1" max="3"></progress><span id="bootLabel">1/3 · 正在加载牌桌程序</span></div>';
export const bootReady="document.getElementById('bootProgress').value=2;document.getElementById('bootLabel').textContent='2/3 · 正在打开牌桌';";
