import {upgradeBotRoles} from '../game/bot-roles.mjs';
import {setSoloMode} from '../game/table.mjs';
import {readSetting,writeSetting} from './client-storage.mjs';

export function saveSolo(game) {
  writeSetting('ftSolo', JSON.stringify(game));
}

export function loadSolo(now = Date.now()) {
  try {
    const game = JSON.parse(readSetting('ftSolo'));
    if (!game?.round || !game.hands || game.ownerToken || game.players?.length !== 5) return null;
    if(upgradeBotRoles(game.players))saveSolo(game);
    setSoloMode(game);
    if (!Array.isArray(game.soloUndo)) {
      game.soloUndo = [game.previousTurns?.[0], game.currentTurns?.[0]].filter(Boolean);
      game.previousTurns = {};
      game.currentTurns = {};
    }
    // Time spent away from the table must not fast-forward the deal or the last trick.
    if (game.phase === 'draw') game.nextDraw = now + (game.soloFast ? 8 : 180);
    if (game.phase === 'review') game.reviewUntil = now + (game.soloFast ? 1500 : 5000);
    return game;
  } catch {
    return null;
  }
}
