import { div, svg } from "gpui-kit";
import { v_flex, h_flex } from "gpui-base";
import { agents, terminals, focused, spaces, panes, run, setAgentOrder, openOverlay } from "herdr";
import { HUD, BODY, palette, label, statusOf, stored, store, section, tabTitle, folder } from "./hud.js";
import Intel from "./intel.js";
import Announcer from "./announcer.js";

const RANK = { blocked: 0, done: 1, working: 2, idle: 3 };

const kidStatus = (k, listed) => {
  const s = listed.get(k.address) ?? k.status;
  return s === "error" ? "blocked" : s === "done" ? "idle" : s;
};

function tree(all, addr, lead = []) {
  const kids = all.filter((k) => k.parent === addr && k.state === "live");
  return kids.flatMap((k, i) => {
    const last = i === kids.length - 1;
    return [{ t: k, lines: [...lead, last ? "└" : "├"] }, ...tree(all, k.address, [...lead, last ? "" : "│"])];
  });
}

export default class Tracker {
  init(_props, cx) {
    this.intel = new Intel(cx);
    this.announcer = new Announcer(cx);
    this.squadOpen = stored("squad.open", true);
    this.hovered = null;
    try { this.folded = new Set(JSON.parse(localStorage.getItem("tree.folded") ?? "[]")); } catch { this.folded = new Set(); }
    this.pressed = null;
    this.over = null;
  }

  guides(c, lines, h) {
    return lines.flatMap((l, j) => {
      const x = 10 + j * 14;
      if (!l) return [];
      const out = [div().absolute().left(x).top(0).w(1).h(l === "└" ? h / 2 : h).bg(c.hudBright)];
      if (l !== "│") out.push(div().absolute().left(x).top(h / 2).w(12).h(1).bg(c.hudBright));
      return out;
    });
  }

  node(c, id, lines, h, on) {
    return h_flex().id(id).relative().h(h).pl(6 + lines.length * 14).pr(8).gap(6).items_center().cursor_pointer()
      .border_l_2().border_color(on ? c.gold : "#00000000")
      .bg(on ? c.goldGlow : "#00000000")
      .hover((st) => st.bg(c.glass))
      .children(this.guides(c, lines, h));
  }

  chevron(c, key, tint) {
    if (key === null) return div().w(12).flex_none();
    const open = !this.folded.has(key);
    return div().id(`halo-tw-${key}`).w(12).h(12).flex_none().flex().items_center().justify_center()
      .text_color(open ? c.dim : tint ?? c.dim).cursor_pointer()
      .hover((x) => x.text_color(c.gold))
      .on_mouse_down("left", (_e, cx) => cx.stop_propagation())
      .on_mouse_up("left", (_e, cx) => cx.stop_propagation())
      .on_click((_e, cx) => {
        cx.stop_propagation();
        open ? this.folded.add(key) : this.folded.delete(key);
        try { localStorage.setItem("tree.folded", JSON.stringify([...this.folded])); } catch {}
        cx.notify();
      })
      .child(svg(`mods/workspace-chrome/chevron-${open ? "down" : "right"}.svg`).size(10));
  }

  subRow(c, sub, lines, listed, shown) {
    const k = sub.t;
    const raw = kidStatus(k, listed);
    const st = statusOf(raw);
    const on = k.address === shown;
    return this.node(c, `halo-sub-${k.address}`, lines, 24, on)
      .on_click(() => (listed.has(k.address) ? run("pane.focus", { terminal: k.address }) : run("terminal.peek", { terminal: k.address })))
      .child(this.chevron(c, null))
      .child(div().w(5).h(5).flex_none().bg(c[st.color])
        .when(raw === "working" || raw === "blocked", (d) => d.loop("opacity", { from: 0.35, to: 1, period: raw === "blocked" ? 600 : 1400 })))
      .child(div().flex_1().min_w(0).truncate().font_family(BODY).text_size(11).text_color(on ? c.foreground : c.muted)
        .child(k.name || k.template || k.program?.name || k.address))
      .child(div().flex_none().font_family(HUD).text_size(7).text_color(c[st.color]).child(st.word));
  }

  squadRow(c, a, subs, lines) {
    const s = statusOf(a.status);
    const name = a.tab_name && !/^\d+$/.test(a.tab_name) ? a.tab_name : a.title || a.tab_name;
    const hover = this.hovered === a.address;
    const worst = subs.map((x) => x.st).reduce((m, x) => ((RANK[x] ?? 9) < (RANK[m] ?? 9) ? x : m), "idle");
    return this.node(c, `halo-agent-${a.address}`, lines, 38, a.focused)
      .on_hover((on, cx) => {
        if (on) this.hovered = a.address;
        else if (this.hovered === a.address) this.hovered = null;
        cx.notify();
      })
      .on_click(() => run("agent.focus", { terminal: a.address }))
      .on_mouse_down("right", (_e, cx) => {
        cx.stop_propagation();
        this.tabMenu(a.tab, a.space, name, a.address);
      })
      .child(this.chevron(c, subs.length ? a.address : null, c[statusOf(worst).color]))
      .child(div().w(7).h(7).flex_none().bg(c[s.color]))
      .child(v_flex().flex_1().min_w(0)
        .child(div().font_family(BODY).text_size(12).text_color(c.foreground).truncate().child(name))
        .child(div().font_family(HUD).text_size(8).text_color(c[s.color]).truncate()
          .child(subs.length && this.folded.has(a.address) ? `${s.word} // ${subs.length} SUB` : s.word)))
      .when(a.pinned || hover, (el) => el.child(div().id(`halo-pin-${a.address}`).flex_none().p(2)
        .text_color(a.pinned && !hover ? c.gold : c.dim).cursor_pointer()
        .hover((st) => st.text_color(c.gold))
        .tooltip(a.pinned ? "Unpin" : "Pin to the top")
        .on_click((_e, cx) => {
          cx.stop_propagation();
          run("terminal.pin", { terminal: a.address, pinned: !a.pinned });
          this.hovered = null;
          cx.notify();
        })
        .child(svg(`mods/workspace-chrome/${a.pinned && hover ? "pin-off" : "pin"}.svg`).size(12))));
  }

  shellRow(c, tab, sp, shown, lines) {
    const mine = panes().filter((p) => p.tab === tab.id && p.terminal);
    const lead = mine.find((p) => p.focused) ?? mine[0];
    const on = !shown && focused()?.tab === tab.id;
    const where = folder(lead?.cwd);
    const t = tabTitle(tab);
    const title = /^\d+$/.test(t) ? (where.split("/").pop() || lead?.program?.name || t) : t;
    return this.node(c, `halo-shell-${tab.id}`, lines, 38, on)
      .when(tab.settled, (el) => el.opacity(0.5))
      .on_click(() => {
        if (!sp.active) run("space.select", { id: sp.id });
        run("tab.select", { id: tab.id });
      })
      .on_mouse_down("middle", (_e, cx) => { cx.stop_propagation(); run("tab.close", { id: tab.id }); })
      .on_mouse_down("right", (_e, cx) => { cx.stop_propagation(); this.tabMenu(tab.id, sp.id, title); })
      .child(this.chevron(c, null))
      .child(div().w(7).flex_none().text_color(c.dim).child(svg("mods/workspace-chrome/terminal.svg").size(9)))
      .child(v_flex().flex_1().min_w(0)
        .child(div().font_family(BODY).text_size(12).text_color(on ? c.foreground : c.muted).truncate().child(title))
        .when(Boolean(where), (el) => el.child(div().font_family(HUD).text_size(8).text_color(c.dim).truncate().child(`SHELL // ${where}`))));
  }

  tabMenu(id, space, name, terminal) {
    openOverlay({ mod: "halo", kind: "popup", width: 240, height: 128, frame: "none", props: { role: "tabmenu", id, space, name, terminal } });
  }

  addTab(c, sp) {
    return div().id(`halo-space-add-${sp.id}`).w(16).h(16).flex_none().flex().items_center().justify_center()
      .border_1().border_color(c.edge).text_color(c.dim).cursor_pointer()
      .hover((st) => st.text_color(c.gold).border_color(c.gold))
      .tooltip("New tab")
      .on_mouse_down("left", (_e, cx) => cx.stop_propagation())
      .on_mouse_up("left", (_e, cx) => cx.stop_propagation())
      .on_click((_e, cx) => {
        cx.stop_propagation();
        openOverlay({ mod: "halo", kind: "popup", width: 220, height: 118, frame: "none", props: { role: "newtab", space: sp.id } });
      })
      .child(svg("mods/halo/plus.svg").size(9));
  }

  waypoint(c, sp, i, all, n) {
    const color = sp.status === "blocked" ? c.hostile : sp.status === "working" ? c.visor : sp.status === "done" ? c.shield : c.dim;
    const from = all.findIndex((x) => x.id === this.pressed);
    const dropping = this.pressed !== null && this.over === sp.id && this.pressed !== sp.id;
    const folded = this.folded.has(sp.id);
    return h_flex().id(`halo-space-${sp.id}`).relative().h(30).pl(6).pr(8).mt(i ? 4 : 0).gap(6).items_center().cursor_pointer()
      .bg(sp.active ? c.goldGlow : "#00000000")
      .hover((st) => st.bg(c.glass))
      .when(this.pressed === sp.id && this.over !== sp.id, (el) => el.opacity(0.5))
      .when(dropping, (el) => el.child(div().absolute().left(0).right(0).h(2).bg(c.gold)
        .when(from < i, (l) => l.bottom(0))
        .when(from > i, (l) => l.top(0))))
      .when(n > 0 && !folded, (el) => el.child(div().absolute().left(12).top(21).w(1).h(9).bg(c.hudBright)))
      .on_mouse_down("left", () => { this.pressed = sp.id; this.over = sp.id; })
      .on_mouse_move((_e, cx) => {
        const src = all.find((x) => x.id === this.pressed);
        const over = src && (src.machine ?? null) === (sp.machine ?? null) ? sp.id : null;
        if (this.pressed !== null && this.over !== over) { this.over = over; cx.notify(); }
      })
      .on_mouse_up("left", (_e, cx) => {
        const src = this.pressed, over = this.over;
        this.pressed = null;
        this.over = null;
        if (src !== null && over === sp.id && src !== sp.id) run("space.move", { id: src, index: i + 1 });
        else if (src === sp.id) run("space.select", { id: sp.id });
        cx.notify();
      })
      .on_mouse_down("right", (_e, cx) => {
        cx.stop_propagation();
        openOverlay({ mod: "menu", kind: "popup", width: 200, height: 260, props: { tab: "space", target: { id: sp.id } } });
      })
      .child(this.chevron(c, n > 0 ? sp.id : null, color))
      .child(div().font_family(HUD).text_size(9).text_color(sp.active ? c.gold : c.armor).flex_none().child(String(sp.index).padStart(2, "0")))
      .child(div().w(5).h(5).flex_none().bg(color))
      .child(div().flex_1().min_w(0).truncate().font_family(HUD).text_size(10).text_color(sp.active ? c.foreground : c.muted).child(sp.name.toUpperCase()))
      .when(folded && n > 0, (el) => el.child(div().flex_none().font_family(HUD).text_size(8).text_color(c.dim).child(String(n))))
      .child(this.addTab(c, sp));
  }

  newSpace(c) {
    return h_flex().id("halo-space-new").h(26).mt(6).mx(6).px(6).gap(6).items_center().cursor_pointer()
      .border_t_1().border_color(c.hudEdge).text_color(c.dim)
      .hover((st) => st.text_color(c.gold).bg(c.glass))
      .on_click((_e, cx) => { cx.stop_propagation(); run("space.new"); })
      .child(div().w(12).flex_none().flex().justify_center().child(svg("mods/workspace-chrome/folder-plus.svg").size(11)))
      .child(div().font_family(HUD).text_size(9).child("NEW SPACE"));
  }

  render(cx) {
    const c = palette();
    const raw = agents();
    const listed = new Map(raw.map((a) => [a.address, a.status]));
    const all = terminals();
    const shown = focused()?.agent;
    const kids = new Map(raw.map((a) => [a.address, tree(all, a.address).map((x) => ({ ...x, st: kidStatus(x.t, listed) }))]));
    const nested = new Set([...kids.values()].flat().map((x) => x.t.address));
    const top = raw.filter((a) => a.pinned || !nested.has(a.address));
    const sp = spaces();
    const order = [];
    const rows = sp.flatMap((w, i) => {
      const tabs = [...w.tabs].sort((a, b) => a.index - b.index);
      const inSpace = top.filter((a) => a.space === w.id);
      const items = tabs.flatMap((t) => {
        const mine = inSpace.filter((a) => a.tab === t.id);
        if (mine.length) return mine.map((a) => ({ a, t }));
        return [{ t }];
      }).sort((x, y) => ((y.a?.pinned ?? false) - (x.a?.pinned ?? false)));
      order.push(...items.filter((x) => x.a).map((x) => x.a.address));
      const head = this.waypoint(c, w, i, sp, items.length);
      if (this.folded.has(w.id)) return [head];
      return [head, ...items.flatMap(({ a, t }, j) => {
        const last = j === items.length - 1;
        const lines = [last ? "└" : "├"];
        if (!a) return [this.shellRow(c, t, w, shown, lines)];
        const subs = kids.get(a.address);
        const r = this.squadRow(c, a, subs, lines);
        if (this.folded.has(a.address)) return [r];
        return [r, ...subs.map((x) => this.subRow(c, x, [last ? "" : "│", ...x.lines], listed, shown))];
      })];
    });
    setAgentOrder(order);
    return v_flex().id("halo-tracker").size_full().min_h(0).pt(8).border_r_1().border_color(c.hudEdge)
      .child(section(c, { id: "squad", title: "Squad", open: this.squadOpen, toggle: (cx) => { this.squadOpen = !this.squadOpen; store("squad.open", this.squadOpen); cx.notify(); }, grow: true },
        (el) => el.child(v_flex().id("halo-squad").flex_1().min_h(0).overflow_y_scrollbar()
          .on_mouse_up("left", (_e, cx) => { this.pressed = null; this.over = null; cx.notify(); })
          .children(rows)
          .child(this.newSpace(c)))))
      .child(this.intel.render(c, !this.squadOpen))
      .when(!this.squadOpen && !this.intel.open, (el) => el.child(div().flex_1()));
  }
}
