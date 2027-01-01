/** Panels on opposite sides can stay open; use their close controls to preserve view state. */
export function exclusiveTopPanels(doc: Document): void {
  const panels = [
    ['dice-log-button', 'dice-log', 'dice-log-close', 'left'],
    ['sheet-button', 'sheet-panel', 'sheet-close', 'left'],
    ['handout-button', 'handout', 'handout-close', 'overlay'],
    ['letter-catalog-button', 'letter-catalog-panel', 'letter-catalog-close', 'left'],
    ['quest-catalog-button', 'quest-catalog-panel', 'quest-catalog-close', 'left'],
    ['npc-catalog-button', 'npc-catalog-panel', 'npc-catalog-close', 'right'],
    ['menu-button', 'menu', 'menu-close', 'right'],
  ] as const;
  for (const [buttonId, , , side] of panels) {
    doc.getElementById(buttonId)?.addEventListener('click', () => {
      for (const [otherButton, panelId, closeId, otherSide] of panels) {
        const panel = doc.getElementById(panelId);
        if (otherButton !== buttonId && (side === otherSide || side === 'overlay' || otherSide === 'overlay') && panel && !panel.hidden) doc.getElementById(closeId)?.click();
      }
    }, { capture: true });
  }
}
