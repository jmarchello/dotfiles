import { agents, appHome, exec } from "herdr";

const DIR = "mods/halo/sounds";

export default class Announcer {
  constructor(cx) {
    this.root = `${appHome()}/${DIR}`;
    this.seen = new Map(agents().map((a) => [a.address, a.status]));
    this.bag = [];
    this.last = null;
    this.next();
    cx.timer.every(1000, (cx) => {
      let fired = false;
      for (const a of agents()) {
        if (a.status === "done" && this.seen.get(a.address) !== "done") fired = true;
        this.seen.set(a.address, a.status);
      }
      if (fired) cx.timer.after(4000, () => this.next());
    });
  }

  async next() {
    if (!this.bag.length) {
      const r = await exec("sh", ["-c", `ls -1 "${this.root}/announcer" | grep -i '\\.mp3$'`]).catch(() => null);
      const clips = (r?.stdout ?? "").split("\n").filter(Boolean);
      if (!clips.length) return;
      this.bag = clips.sort(() => Math.random() - 0.5);
      if (this.bag.length > 1 && this.bag[0] === this.last) this.bag.push(this.bag.shift());
    }
    this.last = this.bag.shift();
    await exec("ln", ["-sfn", `announcer/${this.last}`, `${this.root}/done.mp3`]);
  }
}
