import { div } from "gpui-kit";
import { h_flex, v_flex, InputState, Input } from "gpui-base";
import { run, exec, props, closeOverlay, notify } from "herdr";
import { HUD, palette, label } from "./hud.js";

export default class Rename {
  init(_p, cx) {
    const value = props()?.value ?? "";
    this.input = InputState.new({ value });
    if (value) this.input.set_selected_range({ start: 0, end: value.length });
    this.input.on("submit", () => this.submit());
    this.input.focus();
    cx.timer.after(400, () => this.input.focus());
    this.handle = cx.focus_handle();
  }

  submit() {
    const p = props();
    const name = this.input.value().replace(/\s+/g, " ").trim();
    closeOverlay(p.overlay);
    if (!name) return;
    run("tab.rename", { id: p.tab, name });
    if (p.terminal) {
      exec("hc", ["send", p.terminal, `/rename ${name}`]).then((r) => {
        if (r.code !== 0) notify({ title: "Session rename failed", level: "error", body: (r.stderr || r.stdout || "").trim() });
      });
    }
  }

  render() {
    const c = palette();
    const p = props() ?? {};
    const button = (id, text, primary, action) => div().id(id).h(28).px(12).flex().items_center().cursor_pointer()
      .border_1().border_color(primary ? c.gold : c.edge).bg(primary ? c.goldGlow : c.glass)
      .font_family(HUD).text_size(10).font_weight(700).text_color(primary ? c.gold : c.muted)
      .hover((s) => s.border_color(c.gold))
      .on_click(action).child(text);
    return v_flex().id("halo-rename").size_full().p(14).gap(10).bg("#03101a").border_1().border_color(c.gold)
      .track_focus(this.handle)
      .on_key_down((e, cx) => { if (e.key === "escape") { closeOverlay(p.overlay); cx.stop_propagation(); } })
      .child(h_flex().justify_between().child(label(p.terminal ? "Rename tab + Claude session" : "Rename tab", c)).child(label("Esc", c, 8)))
      .child(Input.new(this.input).h(32).px(10).border_1().border_color(c.gold).bg("#00000066").text_size(12.5).text_color(c.foreground))
      .when(Boolean(p.terminal), (el) => el.child(div().text_size(10.5).text_color(c.dim).child("Sends /rename to Claude; queues if it is busy.")))
      .child(h_flex().gap(8).justify_end()
        .child(button("halo-rename-cancel", "CANCEL", false, () => closeOverlay(p.overlay)))
        .child(button("halo-rename-save", "SAVE", true, () => this.submit())));
  }
}
