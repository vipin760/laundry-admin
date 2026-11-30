import { useEffect } from 'react';
import type { RefObject } from 'react';

/**
 * On phones, tables inside `root` are shown as stacked cards (see index.css).
 * Each cell needs its column heading for that, so the heading text is copied
 * onto it as `data-label`, and kept current as rows load or change.
 */
export function useResponsiveTables(root: RefObject<HTMLElement | null>) {
  useEffect(() => {
    const element = root.current;
    if (!element) return;

    const label = () => {
      element.querySelectorAll('table').forEach((table) => {
        const headings = Array.from(table.querySelectorAll('thead tr:last-child th'), (th) =>
          (th.textContent ?? '').trim(),
        );
        if (headings.length === 0) return;
        table.classList.add('stack-table');
        table.querySelectorAll('tbody tr').forEach((row) => {
          let column = 0;
          Array.from((row as HTMLTableRowElement).cells).forEach((cell) => {
            // Full-width cells (loading, empty states) carry no heading.
            const text = cell.colSpan > 1 ? '' : (headings[column] ?? '');
            if (cell.dataset.label !== text) cell.dataset.label = text;
            column += cell.colSpan;
          });
        });
      });
    };

    label();
    const observer = new MutationObserver(label);
    observer.observe(element, { childList: true, subtree: true, characterData: true });
    return () => observer.disconnect();
  }, [root]);
}
