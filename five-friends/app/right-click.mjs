// Share the visible play button's enabled state and its confirmation flow.
export function handleGameContextMenu(event,playButton){
  if(event.button!==2 || (event.pointerType && event.pointerType!=='mouse') || event.sourceCapabilities?.firesTouchEvents)return;
  event.preventDefault();
  if(!playButton || playButton.disabled)return;
  if(playButton.ownerDocument.querySelector('dialog[open]') || event.target.closest?.('.tableChat,input,textarea,[contenteditable="true"]'))return;
  playButton.click();
}
