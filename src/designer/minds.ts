import { mindsFileNow, mindsText, rolesUsing, SHIPPED_MINDS, useMindsFile, wordsOf, type MindsFile, type Rule, type RuleAction, type Strategy } from "../minds";

/**
 * Dev only: the Minds page (`docs/ai-designer-plan.md`, step 2), where traffic's rules are
 * composed from the vocabulary in code. Roles on the left; the picked role's strategies in order;
 * the picked strategy's rules and default actions on the right.
 *
 * Live, then saved, the way the program editor works in `./hulls.ts`: every edit is in the running
 * game at once, through a draft in localStorage, and Save writes `src/minds.json` through the dev
 * server's `/__minds` endpoint.
 */

const DRAFT_KEY = "jam-minds-draft";

const STYLE = `
  #minds { position: fixed; inset: 0; z-index: 50; display: flex; flex-direction: column;
           background: #05070d; color: #cfd8e6; font: 12px/1.45 ui-monospace, Consolas, monospace; }
  #minds[hidden] { display: none; }
  #minds header { flex: none; display: flex; gap: 14px; align-items: baseline; padding: 12px 16px;
                  border-bottom: 1px solid #1e2a3d; background: #0b0f18; flex-wrap: wrap; }
  #minds h1 { margin: 0; font-size: 13px; letter-spacing: 3px; color: #8fb4ff; text-transform: uppercase; font-weight: normal; }
  #minds header p { margin: 0; color: #7f8ba0; flex: 1; min-width: 20ch; }
  #minds button { background: #1a2233; color: #cfd8e6; border: 1px solid #33405a; padding: 3px 8px;
                  font: inherit; cursor: pointer; }
  #minds button:hover { background: #26324a; }
  #minds button:disabled { opacity: 0.4; cursor: default; }
  #minds select, #minds input { background: #0b0f18; color: #cfd8e6; border: 1px solid #33405a; font: inherit; padding: 2px 4px; }
  #minds input[type="number"] { width: 6ch; }
  #minds .cols { flex: 1; display: flex; min-height: 0; }
  #minds .col { overflow-y: auto; padding: 12px 16px 32px; border-right: 1px solid #1e2a3d; }
  #minds .col.roles { flex: 0 0 180px; }
  #minds .col.strats { flex: 0 0 300px; }
  #minds .col.rules { flex: 1; border-right: none; }
  #minds h2 { margin: 0 0 8px; font-size: 12px; letter-spacing: 2px; color: #8fe3a1; text-transform: uppercase; font-weight: normal; }
  #minds h3 { margin: 18px 0 6px; font-size: 12px; color: #8fb4ff; font-weight: normal; }
  #minds .pick { display: block; width: 100%; text-align: left; margin-bottom: 4px; }
  #minds .pick.on { border-color: #8fe3a1; color: #8fe3a1; }
  #minds .line { display: flex; gap: 6px; align-items: center; margin-bottom: 4px; flex-wrap: wrap; }
  #minds .line .name { flex: 1; }
  #minds .rule { padding: 8px 10px; margin-bottom: 10px; background: #0b0f18; border: 1px solid #1e2a3d; }
  #minds .says { color: #7f8ba0; margin: 2px 0 6px; }
  #minds .act { margin-left: 18px; }
  #minds .act .says { margin: 0 0 4px 18px; }
  #minds .status { color: #e3c78f; }
`;

export class MindsPage {
  private readonly root: HTMLDivElement;
  private role = "traffic";
  private strategy = "repair";
  private status = "";

  constructor(private readonly onClose: () => void) {
    // A draft from an earlier session: in the game from the start, as the program editor's is.
    try {
      const draft = localStorage.getItem(DRAFT_KEY);
      if (draft !== null && draft !== mindsText(SHIPPED_MINDS)) useMindsFile(JSON.parse(draft));
      else if (draft !== null) localStorage.removeItem(DRAFT_KEY);
    } catch {
      /* no draft */
    }
    const style = document.createElement("style");
    style.textContent = STYLE;
    document.head.append(style);
    this.root = document.createElement("div");
    this.root.id = "minds";
    this.root.hidden = true;
    document.body.append(this.root);
    // Typing in a field stays on the page, away from the game's keys.
    this.root.addEventListener("keydown", (event) => {
      if (event.code !== "Escape") event.stopPropagation();
    });
    window.addEventListener("keydown", (event) => {
      if (this.isOpen && event.code === "Escape") this.close();
    });
  }

  get isOpen(): boolean {
    return !this.root.hidden;
  }

  open(): void {
    this.root.hidden = false;
    this.render();
  }

  close(): void {
    this.root.hidden = true;
    this.onClose();
  }

  /** A copy of the file in play, to edit and put back. */
  private file(): MindsFile {
    return structuredClone(mindsFileNow());
  }

  /** Puts an edited file in play at once, and keeps it as the draft until it's saved. */
  private commit(data: MindsFile, status = ""): void {
    useMindsFile(data);
    const text = mindsText(mindsFileNow());
    try {
      if (text === mindsText(SHIPPED_MINDS)) localStorage.removeItem(DRAFT_KEY);
      else localStorage.setItem(DRAFT_KEY, text);
    } catch {
      /* the draft only lives this session */
    }
    this.status = status;
    this.render();
  }

  /** Edits the picked strategy in a copy of the file and puts it in play. */
  private editStrategy(change: (strategy: Strategy) => void): void {
    const data = this.file();
    const strategy = data.strategies.find((each) => each.id === this.strategy);
    if (!strategy) return;
    change(strategy);
    this.commit(data);
  }

  private async save(): Promise<void> {
    const text = mindsText(mindsFileNow());
    try {
      const response = await fetch("/__minds", { method: "POST", body: text });
      this.status = response.ok ? "Saved to src/minds.json" : `Couldn't save (${response.status})`;
      if (response.ok) {
        Object.assign(SHIPPED_MINDS, JSON.parse(text));
        localStorage.removeItem(DRAFT_KEY);
      }
    } catch (error) {
      this.status = `Couldn't save: ${String(error)}`;
    }
    this.render();
  }

  private render(): void {
    const data = mindsFileNow();
    if (!data.roles.some((role) => role.id === this.role)) this.role = data.roles[0]?.id ?? "";
    if (!data.strategies.some((each) => each.id === this.strategy)) this.strategy = data.strategies[0]?.id ?? "";
    const changed = mindsText(data) !== mindsText(SHIPPED_MINDS);

    const header = el("header", {}, [
      el("h1", { text: "Minds" }),
      el("p", {
        text: "Rules for what AI ships do: triggers and actions are code, composed here. Edits are live, for ships in view and out of view alike.",
      }),
      el("span", { className: "status", text: this.status || (changed ? "Draft: not saved" : "") }),
      button("Save to src/minds.json", () => void this.save(), !changed),
      button("Back to the file", () => this.commit(structuredClone(SHIPPED_MINDS), "Back to the file"), !changed),
      button("Close (Esc)", () => this.close()),
    ]);
    this.root.replaceChildren(header, el("div", { className: "cols" }, [this.roles(data), this.strategies(data), this.rules(data)]));
  }

  private roles(data: MindsFile): HTMLElement {
    return el("div", { className: "col roles" }, [
      el("h2", { text: "Roles" }),
      ...data.roles.map((role) =>
        button(
          role.name,
          () => {
            this.role = role.id;
            this.render();
          },
          false,
          `pick${role.id === this.role ? " on" : ""}`,
        ),
      ),
    ]);
  }

  private strategies(data: MindsFile): HTMLElement {
    const role = data.roles.find((each) => each.id === this.role);
    const nameOf = (id: string) => data.strategies.find((each) => each.id === id)?.name ?? `${id} (missing)`;
    const editRole = (change: (list: string[]) => void) => {
      const copy = this.file();
      const target = copy.roles.find((each) => each.id === this.role);
      if (!target) return;
      change(target.strategies);
      this.commit(copy);
    };
    const used = role?.strategies ?? [];
    const rows = used.map((id, index) =>
      el("div", { className: "line" }, [
        button(nameOf(id), () => {
          this.strategy = id;
          this.render();
        }, false, `pick${id === this.strategy ? " on" : ""} name`),
        button("↑", () => editRole((list) => list.splice(index - 1, 2, list[index], list[index - 1])), index === 0),
        button("↓", () => editRole((list) => list.splice(index, 2, list[index + 1], list[index])), index === used.length - 1),
        button("✕", () => editRole((list) => list.splice(index, 1))),
      ]),
    );
    // A role runs on one vocabulary: only strategies written in it.
    const unused = data.strategies.filter((each) => !used.includes(each.id) && each.vocabulary === role?.vocabulary);
    const add = picker(
      [["", "add a strategy…"], ...unused.map((each): [string, string] => [each.id, each.name])],
      "",
      (id) => id && editRole((list) => list.push(id)),
    );
    const all = data.strategies.map((strategy) =>
      button(strategy.name, () => {
        this.strategy = strategy.id;
        this.render();
      }, false, `pick${strategy.id === this.strategy ? " on" : ""}`),
    );
    return el("div", { className: "col strats" }, [
      el("h2", { text: role ? `${role.name}: strategies in order` : "No role" }),
      el("p", { className: "says", text: "Order breaks ties between equal relevance." }),
      ...rows,
      el("div", { className: "line" }, [add]),
      el("h3", { text: "All strategies" }),
      ...all,
      el("div", { className: "line" }, [
        button("New", () => this.newStrategy(null)),
        button("Copy", () => this.newStrategy(this.strategy)),
        button("Delete", () => this.deleteStrategy()),
      ]),
    ]);
  }

  /** The triggers and actions the picked strategy may use. */
  private words(): ReturnType<typeof wordsOf> {
    return wordsOf(mindsFileNow().strategies.find((each) => each.id === this.strategy)?.vocabulary);
  }

  /** A new strategy, empty or a copy of one, with an id no other has. An empty one is in the picked role's vocabulary. */
  private newStrategy(from: string | null): void {
    const data = this.file();
    const source = data.strategies.find((each) => each.id === from);
    const base = source ? `${source.id}Copy` : "strategy";
    let id = base;
    for (let n = 2; data.strategies.some((each) => each.id === id); n++) id = `${base}${n}`;
    const name = source ? `${source.name} copy` : "New strategy";
    const vocabulary = data.roles.find((role) => role.id === this.role)?.vocabulary;
    data.strategies.push(source ? { ...structuredClone(source), id, name } : { id, name, ...(vocabulary ? { vocabulary } : {}), rules: [], defaults: [] });
    this.strategy = id;
    this.commit(data);
  }

  /** Deletes the picked strategy, unless a role uses it. */
  private deleteStrategy(): void {
    const data = this.file();
    const users = rolesUsing(data, this.strategy);
    if (users.length > 0) {
      this.status = `Used by ${users.map((role) => role.name).join(", ")}: take it out of them first`;
      this.render();
      return;
    }
    data.strategies = data.strategies.filter((each) => each.id !== this.strategy);
    this.commit(data);
  }

  private rules(data: MindsFile): HTMLElement {
    const strategy = data.strategies.find((each) => each.id === this.strategy);
    if (!strategy) return el("div", { className: "col rules" }, [el("h2", { text: "No strategy" })]);
    const name = document.createElement("input");
    name.value = strategy.name;
    name.addEventListener("change", () => this.editStrategy((each) => (each.name = name.value.trim() || each.id)));
    const rules = strategy.rules.map((rule, index) => this.rule(rule, index));
    const defaults = strategy.defaults.map((each, index) =>
      this.actionRow(each, (change) => this.editStrategy((target) => change(target.defaults[index])), () => this.editStrategy((target) => target.defaults.splice(index, 1))),
    );
    return el("div", { className: "col rules" }, [
      el("h2", { text: "Rules" }),
      el("div", { className: "line" }, [el("span", { text: "Name" }), name, el("span", { className: "says", text: `id ${strategy.id}` })]),
      ...rules,
      button("Add a rule", () =>
        this.editStrategy((target) => target.rules.push({ trigger: Object.keys(this.words().triggers)[0], actions: [{ action: Object.keys(this.words().actions)[0], relevance: 10 }] })),
      ),
      el("h3", { text: "Default actions" }),
      el("p", { className: "says", text: "Tried when nothing better starts, at their own relevance." }),
      ...defaults,
      button("Add a default action", () => this.editStrategy((target) => target.defaults.push({ action: "mine", relevance: 0 }))),
    ]);
  }

  private rule(rule: Rule, index: number): HTMLElement {
    const edit = (change: (target: Rule) => void) => this.editStrategy((strategy) => change(strategy.rules[index]));
    const { triggers, actions: known } = this.words();
    const word = triggers[rule.trigger];
    const trigger = picker(
      [...(word ? [] : [[rule.trigger, `${rule.trigger} (unknown)`] as [string, string]]), ...Object.keys(triggers).map((id): [string, string] => [id, id])],
      rule.trigger,
      (id) =>
        edit((target) => {
          target.trigger = id;
          delete target.value;
        }),
    );
    const line = el("div", { className: "line" }, [el("span", { text: "When" }), trigger]);
    if (word?.value) {
      const { label, min, max, step } = word.value;
      line.append(
        el("span", { text: label }),
        numberField(rule.value ?? word.value.default, min, max, step, (value) => edit((target) => (target.value = value))),
      );
    }
    line.append(button("✕ rule", () => this.editStrategy((strategy) => strategy.rules.splice(index, 1))));
    const actions = rule.actions.map((each, at) =>
      this.actionRow(each, (change) => edit((target) => change(target.actions[at])), () => edit((target) => target.actions.splice(at, 1))),
    );
    return el("div", { className: "rule" }, [
      line,
      el("p", { className: "says", text: word?.text ?? "Not a trigger the game knows: skipped." }),
      ...actions,
      el("div", { className: "act" }, [button("Add an action", () => edit((target) => target.actions.push({ action: Object.keys(known)[0], relevance: 10 })))]),
    ]);
  }

  /** An action and its relevance, with what it does, its prerequisites and alternatives (read-only). */
  private actionRow(each: RuleAction, edit: (change: (target: RuleAction) => void) => void, remove: () => void): HTMLElement {
    const known = this.words().actions;
    const word = known[each.action];
    const action = picker(
      [...(word ? [] : [[each.action, `${each.action} (unknown)`] as [string, string]]), ...Object.keys(known).map((id): [string, string] => [id, id])],
      each.action,
      (id) => edit((target) => (target.action = id)),
    );
    const relevance = numberField(each.relevance, 0, 1000, 1, (value) => edit((target) => (target.relevance = value)));
    const notes = [
      word?.instant ? "instant" : null,
      word?.inViewOnly ? "in view only" : null,
      word?.prerequisites?.length ? `needs first: ${word.prerequisites.join(", ")}` : null,
      word?.alternatives?.length ? `else: ${word.alternatives.join(", ")}` : null,
    ].filter(Boolean);
    return el("div", { className: "act" }, [
      el("div", { className: "line" }, [el("span", { text: "→" }), action, el("span", { text: "relevance" }), relevance, button("✕", remove)]),
      el("p", { className: "says", text: `${word?.text ?? "Not an action the game knows: skipped."}${notes.length ? ` (${notes.join("; ")})` : ""}` }),
    ]);
  }
}

function el(tag: string, props: { text?: string; className?: string }, children: (HTMLElement | string)[] = []): HTMLElement {
  const made = document.createElement(tag);
  if (props.text !== undefined) made.textContent = props.text;
  if (props.className) made.className = props.className;
  made.append(...children);
  return made;
}

function button(text: string, onClick: () => void, disabled = false, className = ""): HTMLButtonElement {
  const made = document.createElement("button");
  made.textContent = text;
  made.disabled = disabled;
  if (className) made.className = className;
  made.addEventListener("click", onClick);
  return made;
}

function picker(options: [string, string][], value: string, onPick: (value: string) => void): HTMLSelectElement {
  const made = document.createElement("select");
  for (const [id, label] of options) {
    const option = document.createElement("option");
    option.value = id;
    option.textContent = label;
    made.append(option);
  }
  made.value = value;
  made.addEventListener("change", () => onPick(made.value));
  return made;
}

function numberField(value: number, min: number, max: number, step: number, onSet: (value: number) => void): HTMLInputElement {
  const made = document.createElement("input");
  made.type = "number";
  Object.assign(made, { min: String(min), max: String(max), step: String(step), value: String(value) });
  made.addEventListener("change", () => {
    const picked = Number(made.value);
    if (Number.isFinite(picked)) onSet(Math.min(max, Math.max(min, picked)));
  });
  return made;
}
