export function enablePaging(
  container: HTMLElement,
  list: HTMLElement,
  previous: HTMLButtonElement,
  next: HTMLButtonElement,
  announcement: HTMLElement,
) {
  let page = 0;
  let anchor = 0;
  let rows: HTMLLIElement[] = [];
  let starts: number[] = [];

  function show(index: number, keep = starts[index]) {
    page = index;
    anchor = keep;
    const end = starts[page + 1] ?? rows.length;
    for (const [i, row] of rows.entries()) {
      row.hidden = i < starts[page] || i >= end;
    }
    const focused = document.activeElement;
    previous.disabled = page === 0;
    next.disabled = page === starts.length - 1;
    if (focused === previous && previous.disabled && !next.disabled)
      next.focus();
    if (focused === next && next.disabled && !previous.disabled)
      previous.focus();
    announcement.textContent = `Seite ${page + 1} von ${starts.length}`;
  }

  function paginate(index = anchor) {
    anchor = index;
    if (!container.clientHeight) return;
    rows = [...list.querySelectorAll("li")];
    starts = [0];
    for (const row of rows) row.hidden = false;

    // Reserve room for arrows only if all the answers don't already fit.
    container.classList.remove("paged");
    if (rows.length <= 1 || list.scrollHeight <= list.clientHeight)
      return show(0, index);

    container.classList.add("paged");
    const available = list.getBoundingClientRect().height;
    let used = 0;
    for (const [i, row] of rows.entries()) {
      const height = row.getBoundingClientRect().height;
      if (used && used + height > available) {
        starts.push(i);
        used = 0;
      }
      used += height;
    }
    show(
      starts.findLastIndex((start) => start <= index),
      index,
    );
  }

  previous.onclick = () => show(page - 1);
  next.onclick = () => show(page + 1);
  new ResizeObserver(() => paginate()).observe(container);
  return paginate;
}
