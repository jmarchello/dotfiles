import { div, svg, image } from "gpui-kit";
import { h_flex, v_flex } from "gpui-base";
import { spaces, run, props, closeOverlay } from "herdr";
import { HUD, palette, label } from "./hud.js";

const CHOICES = [
  { id: "claude", name: "Claude", hint: "Shell running claude", argv: ["claude"], icon: () => image("icons/claude.svg").size(14) },
  { id: "shell", name: "Shell", hint: "Plain shell", argv: null, icon: () => svg("icons/shell.svg").size(14) },
];

export default class NewTab {
  init(_p, cx) {
    this.handle = cx.focus_handle();
    this.handle.focus();
  }

  open(choice) {
    closeOverlay(props().overlay);
    const space = props()?.space ?? spaces().find((s) => s.active)?.id;
    run("tab.new", choice.argv ? { space, argv: choice.argv } : { space });
  }

  render() {
    const c = palette();
    return v_flex().id("halo-newtab-menu").size_full().p(6).gap(4).bg("#03101a")
      .border_1().border_color(c.gold)
      .track_focus(this.handle)
      .on_key_down((e) => {
        const choice = /^[1-9]$/.test(e.key) ? CHOICES[Number(e.key) - 1] : null;
        if (choice) this.open(choice);
      })
      .child(div().px(6).pt(2).pb(2).child(label("Deploy", c, 8)))
      .children(CHOICES.map((ch, i) => h_flex().id(`halo-newtab-${ch.id}`).h(34).px(8).gap(10).items_center()
        .border_1().border_color(c.edge).bg(c.glass).cursor_pointer()
        .hover((s) => s.border_color(c.gold).bg(c.goldGlow))
        .on_click(() => this.open(ch))
        .child(div().font_family(HUD).text_size(10).font_weight(700).text_color(c.gold).child(String(i + 1).padStart(2, "0")))
        .child(ch.icon())
        .child(v_flex().flex_1().min_w(0)
          .child(div().font_family(HUD).text_size(11).font_weight(700).text_color(c.foreground).child(ch.name.toUpperCase()))
          .child(div().text_size(10).text_color(c.muted).truncate().child(ch.hint)))));
  }
}
