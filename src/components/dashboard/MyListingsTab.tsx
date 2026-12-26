"use client";

import { useMutation, useQuery } from "convex/react";
import { Pencil, Plus, Trash2 } from "lucide-react";
import { useState } from "react";
import { api } from "@convex/_generated/api";
import type { Id } from "@convex/_generated/dataModel";
import {
  TOOL_CATEGORIES,
  TOOL_CATEGORY_LABELS,
  TOOL_CONDITIONS,
  TOOL_CONDITION_LABELS,
  type ToolCategory,
  type ToolCondition,
} from "@convex/lib/loanRules";
import { extractErrorMessage } from "@/lib/format";

export function MyListingsTab() {
  const listings = useQuery(api.tools.listMyListings);
  const createTool = useMutation(api.tools.createTool);
  const updateTool = useMutation(api.tools.updateTool);
  const archiveTool = useMutation(api.tools.archiveTool);

  const [editingId, setEditingId] = useState<Id<"tools"> | null>(null);
  const [name, setName] = useState("");
  const [category, setCategory] = useState<ToolCategory>("power_tools");
  const [condition, setCondition] = useState<ToolCondition>("good");
  const [description, setDescription] = useState("");
  const [busy, setBusy] = useState(false);
  const [feedback, setFeedback] = useState<{
    type: "error" | "success";
    text: string;
  } | null>(null);

  function resetForm() {
    setEditingId(null);
    setName("");
    setCategory("power_tools");
    setCondition("good");
    setDescription("");
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setFeedback(null);
    try {
      if (editingId) {
        await updateTool({
          toolId: editingId,
          name,
          category,
          condition,
          description,
        });
        setFeedback({ type: "success", text: "Listing updated." });
      } else {
        await createTool({ name, category, condition, description });
        setFeedback({ type: "success", text: "Tool listed for neighbors." });
      }
      resetForm();
    } catch (err) {
      setFeedback({ type: "error", text: extractErrorMessage(err) });
    } finally {
      setBusy(false);
    }
  }

  async function handleRemove(toolId: Id<"tools">, toolName: string) {
    setFeedback(null);
    try {
      await archiveTool({ toolId });
      if (editingId === toolId) resetForm();
      setFeedback({ type: "success", text: `Removed "${toolName}".` });
    } catch (err) {
      setFeedback({ type: "error", text: extractErrorMessage(err) });
    }
  }

  return (
    <div className="grid gap-6 lg:grid-cols-5">
      <section className="lg:col-span-2">
        <div className="rounded-xl border border-[#e5e2dc] bg-white p-5 shadow-xs">
          <h2 className="font-display flex items-center gap-2 text-xl font-normal text-[#132620]">
            <Plus className="h-4 w-4 text-[#1c5d4b]" />
            {editingId ? "Edit your tool" : "List a tool to lend"}
          </h2>

          {feedback && (
            <div
              className={`mt-3 rounded-lg border px-3 py-2 text-xs ${
                feedback.type === "error"
                  ? "border-rose-200 bg-rose-50 text-rose-800"
                  : "border-emerald-200 bg-emerald-50 text-emerald-800"
              }`}
            >
              {feedback.text}
            </div>
          )}

          <form onSubmit={handleSubmit} className="mt-4 space-y-3.5">
            <label className="block text-xs font-medium text-neutral-700">
              Tool name
              <input
                type="text"
                required
                minLength={2}
                maxLength={80}
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="e.g. 18V Cordless Drill"
                className="mt-1 w-full rounded-lg border border-[#d6d2c9] px-3 py-2 text-sm text-neutral-900 focus:border-[#0f4c5c] focus:outline-none"
              />
            </label>

            <div className="grid grid-cols-2 gap-3">
              <label className="block text-xs font-medium text-neutral-700">
                Category
                <select
                  value={category}
                  onChange={(e) => setCategory(e.target.value as ToolCategory)}
                  className="mt-1 w-full rounded-lg border border-[#d6d2c9] bg-white px-2.5 py-2 text-sm text-neutral-900 focus:border-[#0f4c5c] focus:outline-none"
                >
                  {TOOL_CATEGORIES.map((cat) => (
                    <option key={cat} value={cat}>
                      {TOOL_CATEGORY_LABELS[cat]}
                    </option>
                  ))}
                </select>
              </label>

              <label className="block text-xs font-medium text-neutral-700">
                Condition
                <select
                  value={condition}
                  onChange={(e) => setCondition(e.target.value as ToolCondition)}
                  className="mt-1 w-full rounded-lg border border-[#d6d2c9] bg-white px-2.5 py-2 text-sm text-neutral-900 focus:border-[#0f4c5c] focus:outline-none"
                >
                  {TOOL_CONDITIONS.map((cond) => (
                    <option key={cond} value={cond}>
                      {TOOL_CONDITION_LABELS[cond]}
                    </option>
                  ))}
                </select>
              </label>
            </div>

            <label className="block text-xs font-medium text-neutral-700">
              Short description
              <textarea
                rows={3}
                required
                minLength={5}
                maxLength={400}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="Accessories included, battery notes, or pickup details"
                className="mt-1 w-full rounded-lg border border-[#d6d2c9] px-3 py-2 text-sm text-neutral-900 focus:border-[#0f4c5c] focus:outline-none"
              />
            </label>

            <div className="flex items-center gap-2 pt-1">
              <button
                type="submit"
                disabled={busy}
                className="flex-1 rounded-lg bg-[#1c5d4b] px-4 py-2 text-xs font-medium text-white hover:bg-[#154739] disabled:opacity-50 cursor-pointer"
              >
                {busy
                  ? "Saving…"
                  : editingId
                    ? "Save changes"
                    : "Publish tool"}
              </button>
              {editingId && (
                <button
                  type="button"
                  onClick={resetForm}
                  className="rounded-lg border border-[#d6d2c9] px-3 py-2 text-xs font-medium text-neutral-700 hover:bg-neutral-50 cursor-pointer"
                >
                  Cancel
                </button>
              )}
            </div>
          </form>
        </div>
      </section>

      <section className="lg:col-span-3 space-y-3">
        <h2 className="font-display text-2xl font-normal text-[#132620]">
          Your Active Listings ({listings ? listings.length : "…"})
        </h2>

        {listings === undefined ? (
          <div className="rounded-xl border border-[#e5e2dc] bg-white p-8 text-center text-sm text-neutral-500">
            Loading your listings…
          </div>
        ) : listings.length === 0 ? (
          <div className="rounded-xl border border-dashed border-[#d6d2c9] bg-white p-8 text-center text-sm text-neutral-500">
            You haven&apos;t listed any tools yet.
          </div>
        ) : (
          listings.map((tool) => (
            <article
              key={tool._id}
              className="rounded-xl border border-[#e5e2dc] bg-white p-4 shadow-xs"
            >
              <div className="flex items-start justify-between gap-3">
                <div>
                  <div className="flex items-center gap-2">
                    <h3 className="text-sm font-semibold text-neutral-900">
                      {tool.name}
                    </h3>
                    <span
                      className={`rounded-full px-2 py-0.5 text-[11px] font-medium border ${
                        tool.availabilityStatus === "available"
                          ? "border-emerald-200 bg-emerald-50 text-emerald-700"
                          : "border-amber-200 bg-amber-50 text-amber-800"
                      }`}
                    >
                      {tool.availabilityStatus === "available"
                        ? "Available"
                        : "On loan"}
                    </span>
                  </div>
                  <p className="mt-1 text-xs text-neutral-500">
                    {TOOL_CATEGORY_LABELS[tool.category as ToolCategory]} ·{" "}
                    {TOOL_CONDITION_LABELS[tool.condition as ToolCondition]}
                  </p>
                  <p className="mt-2 text-sm text-neutral-600">
                    {tool.description}
                  </p>
                </div>

                <div className="flex shrink-0 items-center gap-1.5">
                  <button
                    type="button"
                    title="Edit listing"
                    onClick={() => {
                      setEditingId(tool._id);
                      setName(tool.name);
                      setCategory(tool.category as ToolCategory);
                      setCondition(tool.condition as ToolCondition);
                      setDescription(tool.description);
                      setFeedback(null);
                    }}
                    className="rounded-lg border border-[#d6d2c9] p-1.5 text-neutral-600 hover:bg-neutral-50 cursor-pointer"
                  >
                    <Pencil className="h-3.5 w-3.5" />
                  </button>
                  <button
                    type="button"
                    title="Remove listing"
                    onClick={() => handleRemove(tool._id, tool.name)}
                    className="rounded-lg border border-rose-200 p-1.5 text-rose-700 hover:bg-rose-50 cursor-pointer"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>
            </article>
          ))
        )}
      </section>
    </div>
  );
}
