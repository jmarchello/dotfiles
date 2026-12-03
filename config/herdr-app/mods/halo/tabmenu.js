import { div, svg } from "gpui-kit";
import { h_flex, v_flex } from "gpui-base";
import { run, props, closeOverlay, openOverlay } from "herdr";
import { HUD, palette, label } from "./hud.js";

export default class TabMenu {
  init(_p, cx) {
    this.handle = cx.focus_handle();
    this.handle.focus();
  }

  items(p) {
    return [
      { id: "rename", name: p.terminal ? "Rename tab + session" : "Rename", icon: "square-pen", act: () => openOverlay({ mod: "halo", kind: "dialog", width: 360, height: 168, frame: "none", props: { role: "rename", tab: p.id, terminal: p.terminal ?? null, value: p.name ?? "" } }) },
      { id: "new", name: "New tab", icon: "plus", act: () => openOverlay({ mod: "halo", kind: "popup", width: 220, height: 118, frame: "none", props: { role: "newtab", space: p.space } }) },
      { id: "close", name: "Close", icon: "x", act: () => run("tab.close", { id: p.id }), danger: true },
    ];
  }

  pick(it) {
    closeOverlay(props().overlay);
    it.act();
  }

  render() {
    const c = palette();
    const p = props() ?? {};
    const list = this.items(p);
    return v_flex().id("halo-tabmenu").size_full().p(6).gap(4).bg("#03101a")
      .border_1().border_color(c.gold)
      .track_focus(this.handle)
      .on_key_down((e) => {
        if (e.key === "escape") closeOverlay(p.overlay);
        const it = /^[1-9]$/.test(e.key) ? list[Number(e.key) - 1] : null;
        if (it) this.pick(it);
      })
      .child(div().px(6).pt(2).pb(2).child(label("Tab", c, 8)))
      .children(list.map((it, i) => h_flex().id(`halo-tabmenu-${it.id}`).h(28).px(8).gap(10).items_center()
        .border_1().border_color(c.edge).bg(c.glass).cursor_pointer()
        .hover((s) => s.border_color(it.danger ? c.hostile : c.gold).bg(c.goldGlow))
        .on_click(() => this.pick(it))
        .child(div().font_family(HUD).text_size(10).font_weight(700).text_color(c.gold).child(String(i + 1).padStart(2, "0")))
        .child(div().text_color(it.danger ? c.hostile : c.muted).child(svg(`mods/workspace-chrome/${it.icon}.svg`).size(12)))
        .child(div().flex_1().min_w(0).truncate().font_family(HUD).text_size(10).font_weight(700).text_color(c.foreground).child(it.name.toUpperCase()))));
  }
}
