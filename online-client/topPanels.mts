/** Close other top-bar panels through their own controls, preserving each view's state. */
export function exclusiveTopPanels(doc: Document): void {
  const panels = [
    ['dice-log-button', 'dice-log', 'dice-log-close'],
    ['sheet-button', 'sheet-panel', 'sheet-close'],
    ['handout-button', 'handout', 'handout-close'],
    ['quest-catalog-button', 'quest-catalog-panel', 'quest-catalog-close'],
    ['npc-catalog-button', 'npc-catalog-panel', 'npc-catalog-close'],
    ['menu-button', 'menu', 'menu-close'],
  ] as const;
  for (const [buttonId] of panels) {
    doc.getElementById(buttonId)?.addEventListener('click', () => {
      for (const [otherButton, panelId, closeId] of panels) {
        const panel = doc.getElementById(panelId);
        if (otherButton !== buttonId && panel && !panel.hidden) doc.getElementById(closeId)?.click();
      }
    }, { capture: true });
  }
}
