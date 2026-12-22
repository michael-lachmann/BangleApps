// Highlight the touched row in every scroller (menus, launcher) on Bangle.js 2
if (process.env.HWVERSION === 2) {
  const show = E.showScroller;
  let listener;
  E.showScroller = function(o) {
    if (listener) Bangle.removeListener("drag", listener);
    listener = undefined;
    const s = show.apply(E, arguments);
    if (!o || !s) return s;
    let sel = -1, down = false, x, y;
    const redraw = (i, hi) => {
      const R = o.rect || Bangle.appRect, t = g.theme;
      const top = R.y + i*o.h - (s.scroll&~1);
      if (hi) g.setTheme({bg:t.fg, fg:t.bg, bg2:t.fg, fg2:t.bg});
      g.reset().setClipRect(R.x, R.y, R.x2, R.y2).clearRect(R.x, top, R.x2, top+o.h-1);
      s.drawItem(i);
      if (hi) g.setTheme(t);
      g.reset();
    };
    const clear = () => {
      if (sel >= 0) redraw(sel, false);
      sel = -1;
    };
    listener = e => {
      if (!e.b) down = false;
      if (!s.isActive()) { sel = -1; return; }
      if (!e.b) return clear();
      if (!down) {
        down = true;
        x = e.x;
        y = e.y;
        const R = o.rect || Bangle.appRect;
        const i = Math.floor((e.y - R.y + (s.scroll&~1)) / o.h);
        if (e.y < R.y || i < 0 || i >= o.c) return;
        sel = i;
        redraw(i, true);
      } else if (Math.abs(e.x-x) > 6 || Math.abs(e.y-y) > 6) {
        clear(); // scrolling, not tapping
      }
    };
    Bangle.on("drag", listener);
    return s;
  };
}
