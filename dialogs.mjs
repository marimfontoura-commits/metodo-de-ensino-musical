export function dismissOnBackdrop(dialog) {
  let startedOutside = false;
  const outside = event => {
    if (event.target !== dialog) return false;
    const {left, right, top, bottom} = dialog.getBoundingClientRect();
    return event.clientX < left || event.clientX >= right || event.clientY < top || event.clientY >= bottom;
  };
  const start = event => { startedOutside = event.button === 0 && outside(event); };
  const end = event => {
    if (startedOutside && outside(event)) {
      const cancel = new Event('cancel',{cancelable:true});
      if (dialog.dispatchEvent(cancel)) dialog.close();
    }
    startedOutside = false;
  };
  const cancel = () => { startedOutside = false; };
  dialog.addEventListener('pointerdown', start);
  dialog.addEventListener('click', end);
  dialog.addEventListener('pointercancel', cancel);
  return () => {
    dialog.removeEventListener('pointerdown', start);
    dialog.removeEventListener('click', end);
    dialog.removeEventListener('pointercancel', cancel);
  };
}

export function showDismissibleDialog(dialog) {
  if (!dialog.querySelector(':scope > .dialog-content')) {
    const content = document.createElement('div');
    content.className = 'dialog-content';
    content.append(...dialog.childNodes);
    const toolbar = document.createElement('div');
    toolbar.className = 'dialog-toolbar';
    const close = document.createElement('button');
    close.type = 'button';
    close.textContent = 'Fechar';
    close.onclick = () => dialog.close();
    toolbar.append(close);
    dialog.append(toolbar, content);
  }
  dialog.classList.add('dismissible-dialog');
  const stopListening = dismissOnBackdrop(dialog);
  dialog.addEventListener('close', stopListening, {once:true});
  dialog.showModal();
}
