import { describe, it, expect } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { createElement, useState } from "react";
import { afterEach, vi } from "vitest";
import { dropUnpricedChoices, sanitizeGroups, OptionGroupsEditor, type OptionGroupRow } from "./MenuOptionsEditor";
vi.mock("@/lib/i18n/tr", () => ({ tr: (en: string) => en }));
afterEach(cleanup);
describe("dropUnpricedChoices", () => {
  it("retains explicit free choices alongside paid choices", () => {
    expect(dropUnpricedChoices([{ label: "Mild", price_delta: 0 }, { label: "Medium", price_delta: 0 }, { label: "Spicy", price_delta: 20 }]).map(c => c.label)).toEqual(["Mild", "Medium", "Spicy"]);
  });
  it("keeps all-free groups like spice level", () => {
    expect(dropUnpricedChoices([{ label: "Mild", price_delta: 0 }, { label: "Spicy", price_delta: 0 }])).toHaveLength(2);
  });
  it("skips only unfinished prices, retaining free and negative adjustments", () => {
    expect(dropUnpricedChoices([{price_delta:120}, {price_delta:null}, {}, {price_delta:0}, {price_delta:-10}]).map(c => c.price_delta)).toEqual([120, 0, -10]);
  });
  it("saving a required mixed-price group preserves free choices and its limits", () => {
    const saved = sanitizeGroups([{id:"spice",name:"Spice",min:1,max:1,choices:[{id:"mild",label:"Mild",price_delta:0},{id:"spicy",label:"Spicy",price_delta:20},{id:"draft",label:"Draft",price_delta:null}]}]);
    expect(saved[0].choices.map(c => c.id)).toEqual(["mild", "spicy"]);
    expect([saved[0].min, saved[0].max]).toEqual([1, 1]);
  });
  it("preset blank prices are skipped, while explicitly entering 0 saves a free choice", () => {
    const save = vi.fn();
    const Harness = () => {
      const [groups, setGroups] = useState<OptionGroupRow[]>([]);
      return createElement("div", null, createElement(OptionGroupsEditor, {value: groups, onChange: setGroups}), createElement("button", {onClick: () => save(sanitizeGroups(groups))}, "Save test"));
    };
    render(createElement(Harness));
    fireEvent.click(screen.getByRole("button", {name:"Add drink choice"}));
    fireEvent.change(screen.getByLabelText("Drink brand"), {target:{value:"Pepsi"}});
    fireEvent.change(screen.getByRole("spinbutton", {name:"Drink volume (ml)"}), {target:{value:"375"}});
    fireEvent.change(screen.getByRole("combobox", {name:"Drink pack"}), {target:{value:"Can"}});
    fireEvent.click(screen.getByRole("button", {name:"Add drink choice"}));
    const prices = screen.getAllByRole("spinbutton", {name:"Extra price"});
    expect(prices[0]).toHaveValue(null);
    fireEvent.change(prices[0], {target:{value:"120"}});
    fireEvent.click(screen.getByRole("button", {name:"Save test"}));
    expect(save.mock.calls[0][0][0].max).toBe(2);
    expect(save.mock.calls[0][0][0].choices.map((c: {label:string}) => c.label)).toEqual(["Coca-Cola 500 ml — Bottle"]);
    fireEvent.change(prices[1], {target:{value:"0"}});
    expect(prices[1]).toHaveValue(0);
    fireEvent.click(screen.getByRole("button", {name:"Save test"}));
    expect(save.mock.calls[1][0][0].choices.map((c: {price_delta:number}) => c.price_delta)).toEqual([120, 0]);
    fireEvent.change(prices[1], {target:{value:""}});
    fireEvent.click(screen.getByRole("button", {name:"Save test"}));
    expect(save.mock.calls[2][0][0].choices).toHaveLength(1);
  });
});
