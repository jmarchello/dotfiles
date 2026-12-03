import { div, svg } from "gpui-kit";
import { h_flex } from "gpui-base";
import { spaces, agents, run, window as win } from "herdr";
import { HUD, palette, label, own, statusOf } from "./hud.js";

const ORDER = { done: 0, idle: 1, working: 2, blocked: 3 };
const SEG_MAX = 16;

function segment(c, a) {
  const s = statusOf(a.status);
  const color = c[s.color];
  const name = a.tab_name && !/^\d+$/.test(a.tab_name) ? a.tab_name : a.title || a.tab_name;
  return own(div().id(`halo-seg-${a.address}`).w(9).h(14).flex_none().cursor_pointer()
    .bg(color).border_1().border_color(a.focused ? c.foreground : color)
    .when(a.status === "working" || a.status === "blocked", (el) => el.loop("opacity", { from: 0.35, to: 1, period: a.status === "blocked" ? 600 : 1400 }))
    .hover((x) => x.border_color(c.gold))
    .tooltip(`${s.word} // ${name}`)
    .on_click(() => run("agent.focus", { terminal: a.address })));
}

function shield(c) {
  const all = [...agents()].sort((x, y) => (ORDER[x.status] ?? 1) - (ORDER[y.status] ?? 1) || x.seq - y.seq);
  const n = (st) => all.filter((a) => a.status === st).length;
  const hostile = n("blocked");
  const shown = all.slice(-SEG_MAX);
  const empty = Math.max(0, 6 - shown.length);
  const count = (word, st, color) => div().font_family(HUD).text_size(8).text_color(n(st) ? c[color] : c.dim).child(`${word} ${n(st)}`);
  return h_flex().gap(10).items_center().flex_none()
    .child(label(hostile ? "Shield low" : "Shield", c))
    .child(h_flex().gap(2).items_center()
      .when(all.length > SEG_MAX, (el) => el.child(div().pr(4).font_family(HUD).text_size(8).text_color(c.dim).child(`+${all.length - SEG_MAX}`)))
      .children(Array.from({ length: empty }, () => div().w(9).h(14).bg(c.hudGlass).border_1().border_color(c.hudEdge)))
      .children(shown.map((a) => segment(c, a))))
    .child(h_flex().gap(8).items_center()
      .child(count("OBJ", "done", "shield"))
      .child(count("STB", "idle", "friendly"))
      .child(count("ENG", "working", "visor"))
      .child(count("HOS", "blocked", "hostile")));
}

function windowButtons(c) {
  const w = win();
  if (!w?.buttons) return null;
  const btn = (id, icon, command) => own(div().id(id).w(28).h(24).flex().items_center().justify_center()
    .text_color(c.muted).cursor_pointer().border_1().border_color(c.edge)
    .hover((s) => s.text_color(id === "halo-close" ? c.hostile : c.gold).border_color(c.gold))
    .on_click(() => run(command))
    .child(svg(`mods/halo/${icon}.svg`).size(12)));
  return h_flex().gap(4).flex_none()
    .child(btn("halo-min", "min", "window.minimize"))
    .child(btn("halo-max", "max", "window.maximize"))
    .child(btn("halo-close", "close", "window.close"));
}

export default class Top {
  render() {
    const c = palette();
    const space = spaces().find((s) => s.active);
    return h_flex().id("halo-top").relative().size_full().px(10).gap(14).items_center()
      .bg(c.panel)
      .child(h_flex().gap(10).items_center().flex_none()
        .child(div().w(10).h(10).bg(c.gold))
        .child(div().flex().flex_col()
          .child(label("Mission", c, 8))
          .child(own(div().id("halo-mission").font_family(HUD).text_size(13).font_weight(700).text_color(c.foreground).cursor_pointer()
            .hover((s) => s.text_color(c.gold))
            .on_click(() => run("space.next"))
            .child((space?.name ?? "No mission").toUpperCase())))))
      .child(div().flex_1())
      .child(shield(c))
      .when(Boolean(win()?.buttons), (el) => el.child(windowButtons(c)));
  }
}
