/* Memoria Reminders */
var __defProp = Object.defineProperty;
var __getOwnPropDesc = Object.getOwnPropertyDescriptor;
var __getOwnPropNames = Object.getOwnPropertyNames;
var __hasOwnProp = Object.prototype.hasOwnProperty;
var __export = (target, all) => {
  for (var name in all)
    __defProp(target, name, { get: all[name], enumerable: true });
};
var __copyProps = (to, from, except, desc) => {
  if (from && typeof from === "object" || typeof from === "function") {
    for (let key of __getOwnPropNames(from))
      if (!__hasOwnProp.call(to, key) && key !== except)
        __defProp(to, key, { get: () => from[key], enumerable: !(desc = __getOwnPropDesc(from, key)) || desc.enumerable });
  }
  return to;
};
var __toCommonJS = (mod) => __copyProps(__defProp({}, "__esModule", { value: true }), mod);

// src/main.ts
var main_exports = {};
__export(main_exports, {
  default: () => MemoriaRemindersPlugin
});
module.exports = __toCommonJS(main_exports);
var import_obsidian2 = require("obsidian");

// src/app/constants.ts
var MEMORIA_RECONSTRUCTION_VIEW_TYPE = "memoria-reminders-view";

// src/data/memoriaMarkdown.ts
var DEFAULT_MAX_TRASH_MEMOS = 200;
var YEAR_HEADING_PATTERN = /^#\s+(\d{4})\s*$/;
var DAY_HEADING_PATTERN = /^##\s+(\d{4}-\d{2}-\d{2})(?:\s+([^\s]+))?.*$/;
var MEMO_TIME_PATTERN = /^-\s+(\d{2}:\d{2})\s*$/;
var CHECKBOX_PATTERN = /^(\s*)-\s+\[([ xX])]\s+(.*?)\s*$/;
var REMINDER_METADATA_PATTERN = /<!--\s*memoria-reminder:id=([^\s>]+)(?:\s+updatedAt=([^\s>]+))?\s*-->/;
var TAG_PATTERN = /(^|\s)#([\p{L}\p{N}_/-]+)/gu;
function parseYearMarkdown(text) {
  const lines = splitMarkdownLines(text);
  const year = lines.find((line) => YEAR_HEADING_PATTERN.test(line))?.match(YEAR_HEADING_PATTERN)?.[1];
  const dayRanges = collectDayRanges(lines);
  const days = dayRanges.map((range) => parseDay(lines, range));
  return {
    year,
    days,
    memos: days.flatMap((day) => day.memos)
  };
}
function formatMemoBlock(time, content) {
  return [`- ${time}`, ...indentMemoContent(content)].join("\n");
}
function createYearMarkdown(date, time, content) {
  const year = date.slice(0, 4);
  return `# ${year}

## ${date} ${weekdayZh(date)}

${formatMemoBlock(time, content)}
`;
}
function appendMemoToYear(text, date, time, content) {
  const block = formatMemoBlock(time, content);
  if (text.trim().length === 0) return createYearMarkdown(date, time, content);
  const normalized = text.trimEnd();
  const lines = splitMarkdownLines(normalized);
  const dayRanges = collectDayRanges(lines);
  const existingDay = dayRanges.find((range) => range.date === date);
  if (!existingDay) {
    const separator = normalized.length > 0 ? "\n\n" : "";
    return `${normalized}${separator}## ${date} ${weekdayZh(date)}

${block}
`;
  }
  const insertAt = lineStartOffset(lines, existingDay.endLine);
  const before = normalized.slice(0, insertAt).trimEnd();
  const after = normalized.slice(insertAt).trimStart();
  const joined = `${before}

${block}
`;
  return after ? `${joined}
${after}
` : joined;
}
function replaceMemoContent(text, locator, content) {
  const lines = splitMarkdownLines(text);
  const memo = findMemo(lines, locator);
  if (!memo) return text;
  const nextLine = lines[memo.endLine];
  const needsSeparator = nextLine !== void 0 && (DAY_HEADING_PATTERN.test(nextLine) || MEMO_TIME_PATTERN.test(nextLine));
  const replacement = [`- ${memo.time}`, ...indentMemoContent(content), ...needsSeparator ? [""] : []];
  return replaceLineRange(lines, memo.startLine, memo.endLine, replacement, hasTrailingNewline(text));
}
function deleteMemoToTrash(text, locator) {
  const lines = splitMarkdownLines(text);
  const memo = findMemo(lines, locator);
  if (!memo) return null;
  const remaining = replaceLineRange(lines, memo.startLine, memo.endLine, [], hasTrailingNewline(text));
  return {
    yearText: collapseExcessBlankLinesAroundDayBoundaries(remaining),
    trashBlock: memo.rawBlock
  };
}
function appendTrashBlock(trashText, date, rawMemoBlock, maxMemos = DEFAULT_MAX_TRASH_MEMOS) {
  const normalized = appendRawMemoBlock(trashText, date, rawMemoBlock);
  return pruneTrashMarkdown(normalized, maxMemos);
}
function toggleMemoCheckbox(text, locator, checkboxIndex, checked) {
  const lines = splitMarkdownLines(text);
  const memo = findMemo(lines, locator);
  if (!memo) return text;
  const checkbox = memo.checkboxes.find((item) => item.index === checkboxIndex);
  if (!checkbox) return text;
  const lineNumber = memo.startLine + 1 + checkbox.lineIndex;
  const original = lines[lineNumber];
  if (original === void 0) return text;
  const updated = original.replace(/-\s+\[[ xX]]/, `- [${checked ? "x" : " "}]`);
  const nextLines = [...lines];
  nextLines[lineNumber] = updated;
  return joinMarkdownLines(nextLines, hasTrailingNewline(text));
}
function pruneTrashMarkdown(trashText, maxMemos = DEFAULT_MAX_TRASH_MEMOS) {
  if (maxMemos < 1) return "";
  const parsed = parseYearMarkdown(trashText);
  if (parsed.memos.length <= maxMemos) return trashText;
  const keep = new Set(parsed.memos.slice(Math.max(parsed.memos.length - maxMemos)).map((memo) => memoKey(memo)));
  let next = "";
  for (const day of parsed.days) {
    const blocks = day.memos.filter((memo) => keep.has(memoKey(memo))).map((memo) => memo.rawBlock);
    if (blocks.length === 0) continue;
    next = appendRawBlocksToDay(next, day.date, blocks);
  }
  return next;
}
function weekdayZh(date) {
  const labels = ["\u5468\u65E5", "\u5468\u4E00", "\u5468\u4E8C", "\u5468\u4E09", "\u5468\u56DB", "\u5468\u4E94", "\u5468\u516D"];
  const parsed = /* @__PURE__ */ new Date(`${date}T00:00:00`);
  return labels[parsed.getDay()] ?? "\u5468\u65E5";
}
function parseDay(lines, range) {
  const memoStarts = [];
  for (let index = range.startLine + 1; index < range.endLine; index += 1) {
    const match = lines[index]?.match(MEMO_TIME_PATTERN);
    if (match) memoStarts.push({ line: index, time: match[1] });
  }
  const ordinalByTime = /* @__PURE__ */ new Map();
  const memos = memoStarts.map((start, index) => {
    const endLine = memoStarts[index + 1]?.line ?? range.endLine;
    const ordinal = ordinalByTime.get(start.time) ?? 0;
    ordinalByTime.set(start.time, ordinal + 1);
    return parseMemo(lines, range.date, range.weekday, start.time, ordinal, start.line, endLine);
  });
  return { ...range, memos };
}
function parseMemo(lines, date, weekday, time, ordinalInDay, startLine, endLine) {
  const rawContentLines = lines.slice(startLine + 1, endLine);
  const trimmedContent = trimOuterBlankContentLines(rawContentLines.map(unindentMemoLine));
  const content = trimmedContent.lines.join("\n");
  return {
    date,
    weekday,
    time,
    ordinalInDay,
    content,
    contentLines: trimmedContent.lines,
    rawBlock: lines.slice(startLine, endLine).join("\n").trimEnd(),
    tags: extractTags(content),
    checkboxes: extractCheckboxes(trimmedContent.lines, trimmedContent.startOffset),
    startLine,
    endLine
  };
}
function collectDayRanges(lines) {
  const headings = [];
  for (let index = 0; index < lines.length; index += 1) {
    const line = lines[index];
    const match = line?.match(DAY_HEADING_PATTERN);
    if (match) headings.push({ date: match[1], weekday: match[2] ?? weekdayZh(match[1]), heading: line ?? "", startLine: index });
  }
  return headings.map((heading, index) => ({
    ...heading,
    endLine: headings[index + 1]?.startLine ?? lines.length
  }));
}
function findMemo(lines, locator) {
  const parsed = parseYearMarkdown(lines.join("\n"));
  return parsed.memos.find((memo) => memo.date === locator.date && memo.time === locator.time && memo.ordinalInDay === (locator.ordinalInDay ?? 0)) ?? null;
}
function appendRawMemoBlock(text, date, rawMemoBlock) {
  return appendRawBlocksToDay(text, date, [rawMemoBlock]);
}
function appendRawBlocksToDay(text, date, rawMemoBlocks) {
  const block = rawMemoBlocks.map((raw) => raw.trim()).filter(Boolean).join("\n\n");
  if (!block) return text;
  if (text.trim().length === 0) {
    return `# ${date.slice(0, 4)}

## ${date} ${weekdayZh(date)}

${block}
`;
  }
  const normalized = text.trimEnd();
  const lines = splitMarkdownLines(normalized);
  const dayRanges = collectDayRanges(lines);
  const existingDay = dayRanges.find((range) => range.date === date);
  if (!existingDay) return `${normalized}

## ${date} ${weekdayZh(date)}

${block}
`;
  const insertAt = lineStartOffset(lines, existingDay.endLine);
  const before = normalized.slice(0, insertAt).trimEnd();
  const after = normalized.slice(insertAt).trimStart();
  const joined = `${before}

${block}
`;
  return after ? `${joined}
${after}
` : joined;
}
function indentMemoContent(content) {
  const lines = content.split(/\r?\n/);
  return lines.map((line) => line.length > 0 ? `  ${line}` : "  ");
}
function unindentMemoLine(line) {
  if (line.startsWith("  ")) return line.slice(2);
  if (line.startsWith(" ")) return line.slice(1);
  return line;
}
function trimOuterBlankContentLines(lines) {
  let start = 0;
  let end = lines.length;
  while (start < end && lines[start]?.trim() === "") start += 1;
  while (end > start && lines[end - 1]?.trim() === "") end -= 1;
  return { lines: lines.slice(start, end), startOffset: start };
}
function extractTags(content) {
  const tags = /* @__PURE__ */ new Set();
  for (const match of content.matchAll(TAG_PATTERN)) tags.add(match[2]);
  return [...tags];
}
function extractCheckboxes(contentLines, startOffset) {
  const checkboxes = [];
  for (let lineIndex = 0; lineIndex < contentLines.length; lineIndex += 1) {
    const line = contentLines[lineIndex] ?? "";
    const match = line.match(CHECKBOX_PATTERN);
    if (!match) continue;
    const metadata = match[3].match(REMINDER_METADATA_PATTERN);
    const title = match[3].replace(/\s*<!--\s*memoria-reminder:id=[^>]+-->\s*$/, "").trim();
    checkboxes.push({
      index: checkboxes.length,
      lineIndex: startOffset + lineIndex,
      checked: match[2].toLowerCase() === "x",
      title,
      reminderId: metadata?.[1],
      updatedAt: metadata?.[2]
    });
  }
  return checkboxes;
}
function replaceLineRange(lines, startLine, endLine, replacement, trailingNewline) {
  const nextLines = [...lines.slice(0, startLine), ...replacement, ...lines.slice(endLine)];
  return joinMarkdownLines(nextLines, trailingNewline);
}
function collapseExcessBlankLinesAroundDayBoundaries(text) {
  return text.replace(/\n{4,}/g, "\n\n\n");
}
function splitMarkdownLines(text) {
  return text.replace(/\r\n/g, "\n").split("\n");
}
function joinMarkdownLines(lines, trailingNewline) {
  const joined = lines.join("\n");
  return trailingNewline && joined.length > 0 && !joined.endsWith("\n") ? `${joined}
` : joined;
}
function hasTrailingNewline(text) {
  return text.endsWith("\n") || text.endsWith("\r\n");
}
function lineStartOffset(lines, lineNumber) {
  if (lineNumber <= 0) return 0;
  return lines.slice(0, lineNumber).join("\n").length + 1;
}
function memoKey(memo) {
  return `${memo.date}\0${memo.time}\0${memo.ordinalInDay}\0${memo.startLine}`;
}

// src/settings/settings.ts
var DEFAULT_SETTINGS = {
  companionUrl: "http://127.0.0.1:8765",
  folder: "Memoria",
  pairingToken: "",
  pollIntervalMs: 5e3,
  syncEnabled: false,
  softDelete: true,
  maxTrashMemos: 200,
  drafts: {},
  pinnedMemos: [],
  starredMemos: [],
  syncedTodos: [],
  tombstones: []
};
function normalizeSettings(value) {
  if (!isRecord(value)) return {};
  const settings = {};
  if (typeof value.companionUrl === "string") settings.companionUrl = value.companionUrl;
  if (typeof value.folder === "string") settings.folder = value.folder;
  if (typeof value.pairingToken === "string") settings.pairingToken = value.pairingToken;
  if (typeof value.pollIntervalMs === "number" && Number.isFinite(value.pollIntervalMs) && value.pollIntervalMs > 0) settings.pollIntervalMs = value.pollIntervalMs;
  if (typeof value.syncEnabled === "boolean") settings.syncEnabled = value.syncEnabled;
  if (typeof value.softDelete === "boolean") settings.softDelete = value.softDelete;
  if (typeof value.maxTrashMemos === "number" && Number.isInteger(value.maxTrashMemos) && value.maxTrashMemos > 0) settings.maxTrashMemos = value.maxTrashMemos;
  if (isRecord(value.drafts)) settings.drafts = normalizeDrafts(value.drafts);
  if (Array.isArray(value.pinnedMemos)) settings.pinnedMemos = value.pinnedMemos.filter(isStringArrayItem);
  if (Array.isArray(value.starredMemos)) settings.starredMemos = value.starredMemos.filter(isStringArrayItem);
  if (Array.isArray(value.syncedTodos)) settings.syncedTodos = value.syncedTodos.filter(isSyncedTodoRef);
  if (Array.isArray(value.tombstones)) settings.tombstones = value.tombstones.filter(isTombstoneRef);
  return settings;
}
function withDraft(settings, draftKey, inputText, updatedAt) {
  return {
    ...settings,
    drafts: {
      ...settings.drafts,
      [draftKey]: { inputText, updatedAt }
    }
  };
}
function withoutDraft(settings, draftKey) {
  const { [draftKey]: _removed, ...drafts } = settings.drafts;
  return { ...settings, drafts };
}
function isSyncedTodoRef(value) {
  if (!isRecord(value) || typeof value.id !== "string" || typeof value.filePath !== "string") return false;
  return typeof value.title === "string" && typeof value.completed === "boolean" && typeof value.localUpdatedAt === "string" && typeof value.remoteUpdatedAt === "string";
}
function isTombstoneRef(value) {
  return isRecord(value) && typeof value.id === "string" && typeof value.deletedAt === "string" && (value.source === "markdown" || value.source === "reminders");
}
function isStringArrayItem(value) {
  return typeof value === "string";
}
function normalizeDrafts(value) {
  const drafts = {};
  for (const [key, draft] of Object.entries(value)) {
    if (isDraftState(draft)) drafts[key] = draft;
  }
  return drafts;
}
function isDraftState(value) {
  return isRecord(value) && typeof value.inputText === "string" && typeof value.updatedAt === "string";
}
function isRecord(value) {
  return typeof value === "object" && value !== null;
}

// src/sync/companionGuards.ts
function isCompanionHealth(value) {
  return isRecord(value) && typeof value.ok === "boolean" && typeof value.listName === "string" && typeof value.knownTodos === "number" && typeof value.tombstones === "number";
}
function isCompanionTodoState(value) {
  return isRecord(value) && typeof value.id === "string" && typeof value.title === "string" && typeof value.completed === "boolean" && typeof value.updatedAt === "string" && typeof value.deleted === "boolean" && (value.deletedAt === void 0 || typeof value.deletedAt === "string") && (value.dueDate === void 0 || typeof value.dueDate === "string") && (value.creationDate === void 0 || typeof value.creationDate === "string");
}

// src/sync/syncMarkdown.ts
var REMINDER_METADATA_PATTERN2 = /\s*<!--\s*memoria-reminder:id=[^>]+-->\s*$/;
var CHECKBOX_LINE_PATTERN = /^(\s*)-\s+\[([ xX])]\s+(.*?)\s*$/;
function parseSyncedTodos(text, filePath) {
  const todos = [];
  const lines = text.split("\n");
  let currentDate = "";
  let currentTime = "00:00";
  for (const line of lines) {
    const dayMatch = line.match(/^##\s+(\d{4}-\d{2}-\d{2})\b/);
    if (dayMatch) currentDate = dayMatch[1];
    const timeMatch = line.match(/^-\s+(\d{2}:\d{2})\s*$/);
    if (timeMatch) currentTime = timeMatch[1];
    const todo = parseTodoLine(line);
    if (todo && currentDate) todos.push({ ...todo, filePath, date: currentDate, time: currentTime, fullLine: line });
  }
  return todos;
}
function parseTodoLine(line) {
  const match = line.match(/^(\s*)-\s+\[([ xX])]\s+(.*?)\s*<!--\s*memoria-reminder:id=([^\s>]+)(?:\s+updatedAt=([^\s>]+))?\s*-->\s*$/);
  if (!match) return null;
  return {
    id: match[4],
    title: match[3].trim(),
    completed: match[2].toLowerCase() === "x",
    updatedAt: match[5] ?? ""
  };
}
function replaceSyncedTodoLine(text, id, patch) {
  const lines = text.split("\n");
  const replaced = lines.map((line) => {
    if (parseTodoLine(line)?.id !== id) return line;
    const indent = line.match(/^(\s*)-/)?.[1] ?? "  ";
    return `${indent}${formatTodoLine(patch.title, patch.completed, id, patch.updatedAt)}`;
  });
  return replaced.join("\n");
}
function removeSyncedTodoLine(text, id) {
  const lines = text.split("\n");
  const filtered = lines.filter((line) => parseTodoLine(line)?.id !== id);
  return filtered.join("\n");
}
function stripSyncedTodoMetadata(text) {
  const lines = text.split("\n");
  return lines.map((line) => parseTodoLine(line) ? line.replace(REMINDER_METADATA_PATTERN2, "") : line).join("\n");
}
function formatTodoLine(title, completed, id, updatedAt) {
  return `- [${completed ? "x" : " "}] ${sanitizeTodoTitle(title)} <!-- memoria-reminder:id=${id} updatedAt=${updatedAt} -->`;
}
function enrollCheckboxTodos(content, createId, createUpdatedAt) {
  const todos = [];
  const lines = content.split(/\r?\n/);
  const updatedLines = lines.map((line) => {
    if (parseTodoLine(line)) return line;
    const match = line.match(CHECKBOX_LINE_PATTERN);
    if (!match) return line;
    const title = sanitizeTodoTitle(match[3]);
    if (!title) return line;
    const id = createId();
    const updatedAt = createUpdatedAt();
    const completed = match[2].toLowerCase() === "x";
    todos.push({ id, title, completed, updatedAt });
    return `${match[1]}${formatTodoLine(title, completed, id, updatedAt)}`;
  });
  return { content: updatedLines.join("\n"), todos };
}
function sanitizeTodoTitle(title) {
  return title.replace(/[\r\n]+/g, " ").replace(/\s+/g, " ").trim();
}
function formatDate(date) {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}
function formatTime(date) {
  const hours = String(date.getHours()).padStart(2, "0");
  const minutes = String(date.getMinutes()).padStart(2, "0");
  return `${hours}:${minutes}`;
}
function pickInboundPlacement(dueDate, creationDate, now) {
  const due = parseValidDate(dueDate);
  if (due) return { date: formatDate(due), time: formatTime(due) };
  const created = parseValidDate(creationDate);
  if (created) return { date: formatDate(created), time: formatTime(created) };
  return { date: formatDate(now), time: formatTime(now) };
}
function parseValidDate(value) {
  if (!value) return null;
  const parsed = new Date(value);
  return Number.isNaN(parsed.getTime()) ? null : parsed;
}

// src/views/MemoriaReconstructionView.ts
var import_obsidian = require("obsidian");
var DRAFT_KEY = "main-view";
var EMPTY_MEMO_TEXT = "\u8FD8\u6CA1\u6709\u7B14\u8BB0\u3002";
var LONG_PRESS_MS = 550;
var MemoriaReconstructionView = class extends import_obsidian.ItemView {
  constructor(leaf, plugin) {
    super(leaf);
    this.plugin = plugin;
    this.register(() => this.clearDraftSaveTimer());
    this.register(() => this.clearLongPressTimers());
  }
  plugin;
  rootEl;
  sidebarEl;
  listEl;
  inputCardEl;
  inputEl;
  tagSuggestionsEl;
  draftSaveTimer = null;
  renderedDays = [];
  searchQuery = "";
  activeFilter = { kind: "preset", value: "all" };
  calendarMode = "heatmap";
  editingMemo = null;
  renderVersion = 0;
  longPressTimers = /* @__PURE__ */ new Set();
  getViewType() {
    return MEMORIA_RECONSTRUCTION_VIEW_TYPE;
  }
  getDisplayText() {
    return "Memoria";
  }
  getIcon() {
    return "feather";
  }
  async onOpen() {
    this.renderShell();
    await this.reloadMemos();
  }
  async onClose() {
    this.flushDraftSave();
    this.clearDraftSaveTimer();
    this.clearLongPressTimers();
    this.contentEl.empty();
  }
  renderShell() {
    const { contentEl } = this;
    contentEl.empty();
    contentEl.addClass("memoria-root");
    contentEl.addClass("memoria-reminders-reconstruction-root");
    contentEl.toggleClass("is-mobile", import_obsidian.Platform.isMobile);
    const container = contentEl.createDiv({ cls: "memoria-container" });
    const shell = container.createDiv({ cls: "memoria-shell" });
    const overlay = shell.createDiv({ cls: "memoria-sidebar-overlay" });
    const sidebar = shell.createDiv({ cls: "memoria-sidebar" });
    const main = shell.createDiv({ cls: "memoria-main" });
    this.rootEl = contentEl;
    this.sidebarEl = sidebar;
    this.registerDomEvent(overlay, "click", () => contentEl.removeClass("memoria-sidebar-open"));
    this.renderSidebar(sidebar);
    this.renderMain(main);
  }
  renderSidebar(sidebar) {
    sidebar.empty();
    const stats = this.calculateStats();
    const statRow = sidebar.createDiv({ cls: "memoria-stats" });
    this.renderStat(statRow, String(stats.memoCount), "\u7B14\u8BB0");
    this.renderStat(statRow, String(stats.tagCount), "\u6807\u7B7E");
    this.renderStat(statRow, String(stats.dayCount), "\u5929\u6570");
    const overview = sidebar.createDiv({ cls: "memoria-overview" });
    const title = overview.createDiv({ cls: "memoria-overview-title" });
    title.createSpan({ cls: "memoria-overview-label", text: this.calendarMode === "heatmap" ? "\u70ED\u529B\u56FE" : "\u6708\u5386" });
    const switchButton = title.createEl("button", { cls: "memoria-overview-btn", text: this.calendarMode === "heatmap" ? "\u6708" : "\u5E74" });
    this.registerDomEvent(switchButton, "click", () => {
      this.calendarMode = this.calendarMode === "heatmap" ? "month" : "heatmap";
      if (this.sidebarEl) this.renderSidebar(this.sidebarEl);
    });
    if (this.calendarMode === "heatmap") this.renderHeatmap(overview, stats.countsByDate);
    else this.renderMonth(overview, stats.countsByDate);
    sidebar.createDiv({ cls: "memoria-sidebar-section", text: "\u89C6\u56FE" });
    const views = sidebar.createDiv({ cls: "memoria-nav-list" });
    this.renderNavItem(views, "inbox", "\u5168\u90E8\u7B14\u8BB0", this.isPresetActive("all"), stats.memoCount, () => this.applyFilter({ kind: "preset", value: "all" }));
    this.renderNavItem(views, "pin", "\u7F6E\u9876", this.isPresetActive("pinned"), stats.pinnedCount, () => this.applyFilter({ kind: "preset", value: "pinned" }));
    this.renderNavItem(views, "star", "\u6536\u85CF", this.isPresetActive("starred"), stats.starredCount, () => this.applyFilter({ kind: "preset", value: "starred" }));
    this.renderNavItem(views, "calendar", "\u4ECA\u5929", this.isPresetActive("today"), stats.todayCount, () => this.applyFilter({ kind: "preset", value: "today" }));
    this.renderNavItem(views, "calendar-days", "\u672C\u5468", this.isPresetActive("week"), stats.weekCount, () => this.applyFilter({ kind: "preset", value: "week" }));
    this.renderNavItem(views, "check-square", "\u5F85\u529E", this.isPresetActive("todo"), stats.todoCount, () => this.applyFilter({ kind: "preset", value: "todo" }));
    this.renderNavItem(views, "history", "\u56DE\u987E", this.isPresetActive("review"), stats.reviewCount, () => this.applyFilter({ kind: "preset", value: "review" }));
    sidebar.createDiv({ cls: "memoria-sidebar-section", text: "\u7B5B\u9009" });
    const filters = sidebar.createDiv({ cls: "memoria-nav-list" });
    this.renderNavItem(filters, "hash", "\u65E0\u6807\u7B7E", this.isPresetActive("untagged"), stats.untaggedCount, () => this.applyFilter({ kind: "preset", value: "untagged" }));
    this.renderNavItem(filters, "image", "\u6709\u56FE\u7247", this.isPresetActive("images"), stats.imageCount, () => this.applyFilter({ kind: "preset", value: "images" }));
    this.renderNavItem(filters, "link", "\u6709\u94FE\u63A5", this.isPresetActive("links"), stats.linkCount, () => this.applyFilter({ kind: "preset", value: "links" }));
    for (const year of stats.years) this.renderNavItem(filters, "calendar-range", year, this.activeFilter.kind === "year" && this.activeFilter.value === year, stats.countsByYear.get(year) ?? 0, () => this.applyFilter({ kind: "year", value: year }));
    if (stats.tags.length > 0) {
      sidebar.createDiv({ cls: "memoria-sidebar-section", text: "\u6807\u7B7E" });
      const tagList = sidebar.createDiv({ cls: "memoria-tag-list" });
      for (const tag of stats.tags.slice(0, 24)) {
        const chip = tagList.createEl("button", { cls: this.activeFilter.kind === "tag" && this.activeFilter.value === tag ? "memoria-tag-chip active" : "memoria-tag-chip", text: `#${tag}` });
        const count = stats.countsByTag.get(tag) ?? 0;
        chip.createSpan({ cls: "memoria-tag-chip-count", text: String(count) });
        this.registerDomEvent(chip, "click", () => this.applyFilter({ kind: "tag", value: tag }));
      }
    }
  }
  renderMain(main) {
    main.empty();
    const topbar = main.createDiv({ cls: "memoria-topbar" });
    const sidebarToggle = topbar.createEl("button", { cls: "memoria-icon-btn memoria-sidebar-toggle", attr: { "aria-label": "\u83DC\u5355" } });
    (0, import_obsidian.setIcon)(sidebarToggle, "menu");
    this.registerDomEvent(sidebarToggle, "click", () => this.rootEl?.toggleClass("memoria-sidebar-open", true));
    const title = topbar.createDiv({ cls: "memoria-topbar-title" });
    const logo = title.createSpan({ cls: "memoria-logo" });
    (0, import_obsidian.setIcon)(logo, "feather");
    title.createSpan({ cls: "memoria-brand", text: "Memoria" });
    const searchWrap = topbar.createDiv({ cls: "memoria-search-wrap" });
    const searchIcon = searchWrap.createSpan({ cls: "memoria-search-icon" });
    (0, import_obsidian.setIcon)(searchIcon, "search");
    const search = searchWrap.createEl("input", { cls: "memoria-search", type: "search", attr: { placeholder: "\u641C\u7D22" } });
    this.registerDomEvent(search, "input", () => {
      this.searchQuery = search.value.trim().toLowerCase();
      void this.renderList();
    });
    let refreshButton;
    refreshButton = this.renderTopbarButton(topbar, "refresh-cw", "\u5237\u65B0", async () => {
      refreshButton.addClass("is-spinning");
      await this.reloadMemos();
      refreshButton.removeClass("is-spinning");
      new import_obsidian.Notice(`\u5DF2\u5237\u65B0\uFF0C\u5F53\u524D\u663E\u793A ${this.filteredMemoCount()} \u6761\u7B14\u8BB0`);
    });
    this.renderTopbarButton(topbar, "bell", "\u540C\u6B65\u63D0\u9192", async () => {
      await this.plugin.syncReminderState({ notify: true });
      await this.reloadMemos();
    });
    this.renderTopbarButton(topbar, "wrench", "\u4FEE\u590D\u63D0\u9192\u540C\u6B65", async () => {
      await this.plugin.repairReminderSync();
      await this.reloadMemos();
    });
    this.renderTopbarButton(topbar, "calendar-days", "\u5E74\u89C6\u56FE", () => new YearPanoramaModal(this.app, this.calculateStats(), (date) => this.applyFilter({ kind: "date", value: date })).open());
    this.renderTopbarButton(topbar, "bar-chart-3", "\u7EDF\u8BA1", () => new StatsModal(this.app, this.calculateStats()).open());
    this.renderTopbarButton(topbar, "settings", "\u8BBE\u7F6E", () => {
      new import_obsidian.Notice("\u8BF7\u5728 Obsidian \u8BBE\u7F6E\u4E2D\u6253\u5F00 Memoria Reminders");
    });
    this.renderInputCard(main);
    this.listEl = main.createDiv({ cls: "memoria-list" });
  }
  renderInputCard(main) {
    const inputCard = main.createDiv({ cls: "memoria-input-card" });
    const input = inputCard.createEl("textarea", {
      cls: "memoria-input",
      attr: { placeholder: "\u6B64\u523B\uFF0C\u4F60\u5728\u60F3\u4EC0\u4E48\uFF1F", rows: import_obsidian.Platform.isMobile ? "3" : "4" }
    });
    input.value = this.plugin.settings.drafts[DRAFT_KEY]?.inputText ?? "";
    inputCard.toggleClass("has-content", input.value.trim().length > 0);
    this.inputCardEl = inputCard;
    this.inputEl = input;
    this.registerDomEvent(input, "focus", () => inputCard.addClass("is-focused"));
    this.registerDomEvent(input, "blur", () => inputCard.removeClass("is-focused"));
    this.registerDomEvent(input, "input", () => {
      inputCard.toggleClass("has-content", input.value.trim().length > 0);
      this.autoResizeInput();
      this.renderTagSuggestions();
      this.scheduleDraftSave();
    });
    this.registerDomEvent(input, "keydown", (event) => this.handleInputKeydown(event));
    this.tagSuggestionsEl = inputCard.createDiv({ cls: "memoria-tag-suggestions" });
    const toolbar = inputCard.createDiv({ cls: "memoria-input-toolbar" });
    const tools = toolbar.createDiv({ cls: "memoria-input-tools" });
    this.renderToolButton(tools, "hash", "#", () => this.insertAtCursor("#"));
    this.renderToolButton(tools, "image", "\u56FE\u7247", () => this.insertAtCursor("![[image.png]]"));
    this.renderToolButton(tools, "list", "\u5217\u8868", () => this.insertAtCursor("- "));
    this.renderToolButton(tools, "list-ordered", "\u7F16\u53F7", () => this.insertAtCursor("1. "));
    this.renderToolButton(tools, "check-square", "\u5F85\u529E", () => this.insertAtCursor("- [ ] "));
    this.renderToolButton(tools, "table-2", "\u8868\u683C", () => this.insertAtCursor("|  |  |\n| --- | --- |\n|  |  |"));
    tools.createSpan({ cls: "memoria-input-hint", text: import_obsidian.Platform.isMobile ? "\u957F\u6309\u5361\u7247\u64CD\u4F5C" : "\u2318/Ctrl + Enter" });
    const submitWrap = toolbar.createDiv({ cls: "memoria-submit-wrap" });
    const cancel = submitWrap.createEl("button", { cls: "memoria-cancel-btn memoria-hidden", text: "\u53D6\u6D88" });
    const submit = submitWrap.createEl("button", { cls: "memoria-submit-btn", text: "\u53D1\u9001" });
    this.registerDomEvent(submit, "click", () => void this.submitInput());
    this.registerDomEvent(cancel, "click", () => this.cancelEditing(cancel));
    this.autoResizeInput();
    this.renderTagSuggestions();
  }
  async reloadMemos() {
    const version = ++this.renderVersion;
    const days = await this.readAllDays();
    if (version !== this.renderVersion) return;
    this.renderedDays = days;
    if (this.sidebarEl) this.renderSidebar(this.sidebarEl);
    this.renderTagSuggestions();
    await this.renderList();
  }
  async readAllDays() {
    const folder = this.plugin.app.vault.getAbstractFileByPath(this.plugin.settings.folder);
    if (!(folder instanceof import_obsidian.TFolder)) return [];
    const pinned = new Set(this.plugin.settings.pinnedMemos);
    const starred = new Set(this.plugin.settings.starredMemos);
    const files = this.plugin.app.vault.getMarkdownFiles().filter((file) => file.path.startsWith(`${folder.path}/`) && /^\d{4}\.md$/.test(file.name)).sort((left, right) => right.name.localeCompare(left.name));
    const byDate = /* @__PURE__ */ new Map();
    for (const file of files) {
      const text = await this.plugin.app.vault.read(file);
      const parsed = parseYearMarkdown(text);
      for (const day of parsed.days) {
        const memos = day.memos.map((memo) => {
          const identity = memoIdentity(file.path, memo);
          return { ...memo, filePath: file.path, identity, pinned: pinned.has(identity), starred: starred.has(identity) };
        }).sort(compareMemosDesc);
        byDate.set(day.date, { ...day, filePath: file.path, memos });
      }
    }
    return [...byDate.values()].sort((left, right) => right.date.localeCompare(left.date));
  }
  async renderList() {
    const list = this.listEl;
    if (!list) return;
    list.empty();
    const days = this.filteredDays();
    const count = days.reduce((sum, day) => sum + day.memos.length, 0);
    const meta = list.createDiv({ cls: "memoria-list-meta" });
    const status = meta.createDiv({ cls: "memoria-list-status" });
    status.createSpan({ text: `${count} \u6761\u7B14\u8BB0` });
    const label = this.filterLabel() || "\u5168\u90E8\u7B14\u8BB0";
    status.createSpan({ cls: "memoria-active-filter-label", text: label });
    if (this.searchQuery) status.createSpan({ cls: "memoria-active-filter-label", text: `\u641C\u7D22\uFF1A${this.searchQuery}` });
    if (this.activeFilter.kind !== "preset" || this.activeFilter.value !== "all" || this.searchQuery) {
      const clear = meta.createEl("button", { cls: "memoria-meta-btn", text: "\u6E05\u9664\u7B5B\u9009" });
      this.registerDomEvent(clear, "click", () => this.clearFilters());
    }
    if (days.length === 0) {
      const empty = list.createDiv({ cls: "memoria-empty" });
      empty.createDiv({ cls: "memoria-empty-text", text: EMPTY_MEMO_TEXT });
      empty.createDiv({ cls: "memoria-empty-sub", text: `\u5F53\u524D\u7B5B\u9009\uFF1A${this.filterLabel() || "\u5168\u90E8\u7B14\u8BB0"}${this.searchQuery ? ` \xB7 \u641C\u7D22\uFF1A${this.searchQuery}` : ""}` });
      return;
    }
    for (const day of days) {
      const group = list.createDiv({ cls: "memoria-day-group", attr: { "data-date": day.date } });
      group.createDiv({ cls: "memoria-day-head", text: `${day.date} ${day.weekday}` });
      for (const memo of day.memos) await this.renderMemoCard(group, memo);
    }
  }
  async renderMemoCard(parent, memo) {
    const card = parent.createDiv({ cls: this.editingMemo?.identity === memo.identity ? "memoria-card is-editing" : "memoria-card" });
    card.toggleClass("is-pinned", memo.pinned);
    card.toggleClass("is-starred", memo.starred);
    this.registerLongPress(card, memo);
    const head = card.createDiv({ cls: "memoria-card-head" });
    const timeWrap = head.createDiv({ cls: "memoria-card-time-wrap" });
    timeWrap.createSpan({ cls: "memoria-card-time", text: memo.time });
    if (memo.pinned) timeWrap.createSpan({ cls: "memoria-card-badge", text: "\u7F6E\u9876" });
    if (memo.starred) timeWrap.createSpan({ cls: "memoria-card-badge", text: "\u6536\u85CF" });
    const actions = head.createDiv({ cls: "memoria-card-actions" });
    this.renderCardAction(actions, memo.pinned ? "pin-off" : "pin", memo.pinned ? "\u53D6\u6D88\u7F6E\u9876" : "\u7F6E\u9876", async () => this.toggleMemoFlag(memo, "pin"));
    this.renderCardAction(actions, memo.starred ? "star-off" : "star", memo.starred ? "\u53D6\u6D88\u6536\u85CF" : "\u6536\u85CF", async () => this.toggleMemoFlag(memo, "star"));
    this.renderCardAction(actions, "copy", "\u590D\u5236", async () => {
      await navigator.clipboard.writeText(memo.content);
      new import_obsidian.Notice("\u5DF2\u590D\u5236");
    });
    this.renderCardAction(actions, "pencil", "\u7F16\u8F91", () => this.startEditing(memo));
    this.renderCardAction(actions, "file-text", "\u6E90\u6587\u4EF6", async () => this.openSource(memo.filePath));
    this.renderCardAction(actions, "trash-2", "\u5220\u9664", async () => this.deleteMemo(memo));
    const body = card.createDiv({ cls: "memoria-card-body" });
    const folded = memo.contentLines.length > 12;
    const markdown = folded ? memo.contentLines.slice(0, 12).join("\n") : memo.content;
    await import_obsidian.MarkdownRenderer.render(this.app, markdown || " ", body, memo.filePath, this);
    this.registerCheckboxHandlers(body, memo);
    if (folded) {
      const row = card.createDiv({ cls: "memoria-card-tags" });
      const expand = row.createEl("button", { cls: "memoria-meta-btn", text: "\u5168\u6587" });
      this.registerDomEvent(expand, "click", async () => {
        body.empty();
        await import_obsidian.MarkdownRenderer.render(this.app, memo.content, body, memo.filePath, this);
        this.registerCheckboxHandlers(body, memo);
        expand.remove();
      });
    }
    if (memo.tags.length > 0) {
      const tagRow = card.createDiv({ cls: "memoria-card-tags" });
      for (const tag of memo.tags) {
        const chip = tagRow.createEl("button", { cls: "memoria-tag-pill", text: `#${tag}` });
        this.registerDomEvent(chip, "click", () => this.applyFilter({ kind: "tag", value: tag }));
      }
    }
  }
  registerCheckboxHandlers(body, memo) {
    const checkboxes = Array.from(body.querySelectorAll('input[type="checkbox"]'));
    checkboxes.forEach((checkbox, index) => {
      this.registerDomEvent(checkbox, "change", () => void this.toggleCheckbox(memo, index, checkbox.checked));
    });
  }
  async submitInput() {
    const input = this.inputEl;
    if (!input) return;
    const content = input.value.trimEnd();
    if (!content.trim()) return;
    try {
      if (this.editingMemo) {
        const oldIdentity = this.editingMemo.identity;
        await this.updateMemo(this.editingMemo, content);
        await this.remapEditedMemoFlags(oldIdentity, this.editingMemo, content);
        await this.plugin.syncReminderState();
        this.editingMemo = null;
        this.inputCardEl?.removeClass("is-editing");
        this.showCancelButton(false);
      } else {
        await this.appendMemo(content);
      }
      input.value = "";
      this.plugin.settings = withoutDraft(this.plugin.settings, DRAFT_KEY);
      await this.plugin.saveSettings();
      this.autoResizeInput();
      this.renderTagSuggestions();
      this.inputCardEl?.removeClass("has-content");
      await this.reloadMemos();
    } catch (error) {
      console.error("Memoria save failed", error);
      new import_obsidian.Notice(error instanceof Error ? error.message : "\u4FDD\u5B58\u5931\u8D25");
    }
  }
  async appendMemo(content) {
    const now = /* @__PURE__ */ new Date();
    const date = formatDate2(now);
    const time = formatTime2(now);
    const year = date.slice(0, 4);
    const folder = this.plugin.settings.folder;
    await this.ensureFolder(folder);
    const filePath = `${folder}/${year}.md`;
    const syncEnrollment = this.plugin.prepareTodoLinesForNewMemo(content, date, time, filePath);
    const file = this.plugin.app.vault.getAbstractFileByPath(filePath);
    if (file instanceof import_obsidian.TFile) {
      await this.plugin.app.vault.process(file, (text) => appendMemoToYear(text, date, time, syncEnrollment.content));
    } else {
      await this.plugin.app.vault.create(filePath, createYearMarkdown(date, time, syncEnrollment.content));
    }
    await this.plugin.upsertEnrolledTodoLines(syncEnrollment.todos);
  }
  async updateMemo(memo, content) {
    const file = this.plugin.app.vault.getAbstractFileByPath(memo.filePath);
    if (!(file instanceof import_obsidian.TFile)) throw new Error("\u627E\u4E0D\u5230\u6E90\u6587\u4EF6");
    await this.plugin.app.vault.process(file, (text) => replaceMemoContent(text, memo, content));
  }
  async remapEditedMemoFlags(oldIdentity, memo, content) {
    const patchedMemo = { ...memo, content, contentLines: content.split(/\r?\n/) };
    const nextIdentity = memoIdentity(memo.filePath, patchedMemo);
    if (nextIdentity === oldIdentity) return;
    const pinned = replaceIdentity(this.plugin.settings.pinnedMemos, oldIdentity, nextIdentity);
    const starred = replaceIdentity(this.plugin.settings.starredMemos, oldIdentity, nextIdentity);
    this.plugin.settings = { ...this.plugin.settings, pinnedMemos: pinned, starredMemos: starred };
    await this.plugin.saveSettings();
  }
  async deleteMemo(memo) {
    const file = this.plugin.app.vault.getAbstractFileByPath(memo.filePath);
    if (!(file instanceof import_obsidian.TFile)) return;
    if (!this.plugin.settings.softDelete) {
      await this.plugin.app.vault.process(file, (text) => deleteMemoToTrash(text, memo)?.yearText ?? text);
      await this.removeMemoFlags(memo.identity);
      await this.plugin.syncReminderState();
      await this.reloadMemos();
      return;
    }
    const result = deleteMemoToTrash(await this.plugin.app.vault.read(file), memo);
    if (!result) return;
    await this.plugin.app.vault.modify(file, result.yearText);
    const trashPath = `${this.plugin.settings.folder}/_trash.md`;
    const trashFile = this.plugin.app.vault.getAbstractFileByPath(trashPath);
    if (trashFile instanceof import_obsidian.TFile) {
      await this.plugin.app.vault.process(trashFile, (text) => appendTrashBlock(text, memo.date, result.trashBlock, this.plugin.settings.maxTrashMemos));
    } else {
      await this.plugin.app.vault.create(trashPath, appendTrashBlock("", memo.date, result.trashBlock, this.plugin.settings.maxTrashMemos));
    }
    await this.removeMemoFlags(memo.identity);
    await this.plugin.syncReminderState();
    await this.reloadMemos();
  }
  async toggleCheckbox(memo, checkboxIndex, checked) {
    const file = this.plugin.app.vault.getAbstractFileByPath(memo.filePath);
    if (!(file instanceof import_obsidian.TFile)) return;
    await this.plugin.app.vault.process(file, (text) => toggleMemoCheckbox(text, memo, checkboxIndex, checked));
    if (memo.checkboxes[checkboxIndex]?.reminderId) await this.plugin.syncReminderState();
    await this.reloadMemos();
  }
  startEditing(memo) {
    if (!this.inputEl) return;
    this.editingMemo = memo;
    this.inputEl.value = memo.content;
    this.inputEl.focus();
    this.inputCardEl?.addClass("is-editing");
    this.inputCardEl?.addClass("has-content");
    this.showCancelButton(true);
    this.autoResizeInput();
    this.renderTagSuggestions();
  }
  cancelEditing(cancel) {
    this.editingMemo = null;
    this.inputCardEl?.removeClass("is-editing");
    this.showCancelButton(false, cancel);
    if (this.inputEl) {
      this.inputEl.value = this.plugin.settings.drafts[DRAFT_KEY]?.inputText ?? "";
      this.autoResizeInput();
      this.renderTagSuggestions();
      this.inputCardEl?.toggleClass("has-content", this.inputEl.value.trim().length > 0);
    }
  }
  showCancelButton(show, button) {
    const cancel = button ?? this.inputCardEl?.querySelector(".memoria-cancel-btn");
    if (cancel instanceof HTMLElement) cancel.toggleClass("memoria-hidden", !show);
  }
  async openSource(filePath) {
    const file = this.plugin.app.vault.getAbstractFileByPath(filePath);
    if (file instanceof import_obsidian.TFile) await this.plugin.app.workspace.getLeaf("tab").openFile(file);
  }
  async toggleMemoFlag(memo, flag) {
    const key = flag === "pin" ? "pinnedMemos" : "starredMemos";
    const current = new Set(this.plugin.settings[key]);
    const willEnable = !current.has(memo.identity);
    if (willEnable) current.add(memo.identity);
    else current.delete(memo.identity);
    this.plugin.settings = { ...this.plugin.settings, [key]: [...current] };
    await this.plugin.saveSettings();
    await this.reloadMemos();
    new import_obsidian.Notice(willEnable ? flag === "pin" ? "\u5DF2\u7F6E\u9876" : "\u5DF2\u6536\u85CF" : flag === "pin" ? "\u5DF2\u53D6\u6D88\u7F6E\u9876" : "\u5DF2\u53D6\u6D88\u6536\u85CF");
  }
  async removeMemoFlags(identity) {
    const pinnedMemos = this.plugin.settings.pinnedMemos.filter((item) => item !== identity);
    const starredMemos = this.plugin.settings.starredMemos.filter((item) => item !== identity);
    if (pinnedMemos.length === this.plugin.settings.pinnedMemos.length && starredMemos.length === this.plugin.settings.starredMemos.length) return;
    this.plugin.settings = { ...this.plugin.settings, pinnedMemos, starredMemos };
    await this.plugin.saveSettings();
  }
  scheduleDraftSave() {
    if (this.editingMemo) return;
    if (this.draftSaveTimer !== null) window.clearTimeout(this.draftSaveTimer);
    this.draftSaveTimer = window.setTimeout(() => {
      this.draftSaveTimer = null;
      this.flushDraftSave();
    }, 400);
  }
  flushDraftSave() {
    if (this.editingMemo || !this.inputEl) return;
    const text = this.inputEl.value;
    this.plugin.settings = text.trim().length > 0 ? withDraft(this.plugin.settings, DRAFT_KEY, text, (/* @__PURE__ */ new Date()).toISOString()) : withoutDraft(this.plugin.settings, DRAFT_KEY);
    void this.plugin.saveSettings();
  }
  clearDraftSaveTimer() {
    if (this.draftSaveTimer !== null) window.clearTimeout(this.draftSaveTimer);
    this.draftSaveTimer = null;
  }
  handleInputKeydown(event) {
    if ((event.metaKey || event.ctrlKey) && event.key === "Enter") {
      event.preventDefault();
      void this.submitInput();
      return;
    }
    if (event.key === "Tab") {
      const completed = this.applyFirstTagSuggestion();
      event.preventDefault();
      if (!completed) this.insertAtCursor("  ");
      return;
    }
    if (event.key === "Enter" && this.inputEl) {
      const continuation = getListContinuation(this.inputEl.value, this.inputEl.selectionStart);
      if (continuation) {
        event.preventDefault();
        this.insertAtCursor(`
${continuation}`);
      }
    }
  }
  insertAtCursor(text) {
    const input = this.inputEl;
    if (!input) return;
    const start = input.selectionStart;
    const end = input.selectionEnd;
    input.value = `${input.value.slice(0, start)}${text}${input.value.slice(end)}`;
    input.selectionStart = start + text.length;
    input.selectionEnd = start + text.length;
    input.dispatchEvent(new Event("input"));
    input.focus();
  }
  applyFirstTagSuggestion() {
    const tag = this.currentTagSuggestions()[0];
    if (!tag || !this.inputEl) return false;
    this.completeCurrentTag(tag);
    return true;
  }
  completeCurrentTag(tag) {
    const input = this.inputEl;
    if (!input) return;
    const before = input.value.slice(0, input.selectionStart);
    const after = input.value.slice(input.selectionEnd);
    const match = before.match(/(^|\s)#([\p{L}\p{N}_/-]*)$/u);
    if (!match) {
      this.insertAtCursor(`#${tag}`);
      return;
    }
    const prefixStart = before.length - match[2].length;
    input.value = `${before.slice(0, prefixStart)}${tag}${after}`;
    const cursor = prefixStart + tag.length;
    input.selectionStart = cursor;
    input.selectionEnd = cursor;
    input.dispatchEvent(new Event("input"));
    input.focus();
  }
  autoResizeInput() {
    const input = this.inputEl;
    if (!input) return;
    input.style.height = "auto";
    input.style.height = `${Math.min(input.scrollHeight, window.innerHeight * 0.4)}px`;
  }
  filteredDays() {
    const search = this.searchQuery;
    return this.renderedDays.map((day) => ({ ...day, memos: day.memos.filter((memo) => this.matchesActiveFilter(memo) && this.matchesSearch(memo, search)) })).filter((day) => day.memos.length > 0);
  }
  filteredMemoCount() {
    return this.filteredDays().reduce((sum, day) => sum + day.memos.length, 0);
  }
  matchesSearch(memo, search) {
    if (!search) return true;
    const haystack = `${memo.date} ${memo.time} ${memo.content} ${memo.tags.map((tag) => `#${tag}`).join(" ")}`.toLowerCase();
    return haystack.includes(search);
  }
  matchesActiveFilter(memo) {
    if (this.activeFilter.kind === "year") return memo.date.startsWith(this.activeFilter.value);
    if (this.activeFilter.kind === "date") return memo.date === this.activeFilter.value;
    if (this.activeFilter.kind === "tag") return memo.tags.includes(this.activeFilter.value);
    const today = formatDate2(/* @__PURE__ */ new Date());
    const weekStart = startOfWeek(/* @__PURE__ */ new Date());
    switch (this.activeFilter.value) {
      case "all":
        return true;
      case "pinned":
        return memo.pinned;
      case "starred":
        return memo.starred;
      case "today":
        return memo.date === today;
      case "week":
        return /* @__PURE__ */ new Date(`${memo.date}T00:00:00`) >= weekStart;
      case "todo":
        return memo.checkboxes.length > 0;
      case "review":
        return isReviewMemo(memo);
      case "untagged":
        return memo.tags.length === 0;
      case "images":
        return hasImage(memo.content);
      case "links":
        return hasLink(memo.content);
    }
  }
  calculateStats() {
    const allMemos = this.renderedDays.flatMap((day) => day.memos);
    const tags = new Set(allMemos.flatMap((memo) => memo.tags));
    const countsByDate = /* @__PURE__ */ new Map();
    const countsByYear = /* @__PURE__ */ new Map();
    const countsByTag = /* @__PURE__ */ new Map();
    const today = formatDate2(/* @__PURE__ */ new Date());
    const weekStart = startOfWeek(/* @__PURE__ */ new Date());
    for (const day of this.renderedDays) {
      countsByDate.set(day.date, day.memos.length);
      const year = day.date.slice(0, 4);
      countsByYear.set(year, (countsByYear.get(year) ?? 0) + day.memos.length);
      for (const memo of day.memos) {
        for (const tag of memo.tags) countsByTag.set(tag, (countsByTag.get(tag) ?? 0) + 1);
      }
    }
    const todoCount = allMemos.reduce((sum, memo) => sum + memo.checkboxes.length, 0);
    return {
      memoCount: allMemos.length,
      dayCount: this.renderedDays.length,
      tagCount: tags.size,
      todoCount,
      openTodoCount: allMemos.reduce((sum, memo) => sum + memo.checkboxes.filter((item) => !item.checked).length, 0),
      doneTodoCount: allMemos.reduce((sum, memo) => sum + memo.checkboxes.filter((item) => item.checked).length, 0),
      pinnedCount: allMemos.filter((memo) => memo.pinned).length,
      starredCount: allMemos.filter((memo) => memo.starred).length,
      todayCount: countsByDate.get(today) ?? 0,
      weekCount: allMemos.filter((memo) => /* @__PURE__ */ new Date(`${memo.date}T00:00:00`) >= weekStart).length,
      reviewCount: allMemos.filter(isReviewMemo).length,
      untaggedCount: allMemos.filter((memo) => memo.tags.length === 0).length,
      imageCount: allMemos.filter((memo) => hasImage(memo.content)).length,
      linkCount: allMemos.filter((memo) => hasLink(memo.content)).length,
      years: [...countsByYear.keys()].sort((left, right) => right.localeCompare(left)),
      tags: [...tags].sort((left, right) => (countsByTag.get(right) ?? 0) - (countsByTag.get(left) ?? 0) || left.localeCompare(right)),
      countsByYear,
      countsByDate,
      countsByTag
    };
  }
  async ensureFolder(folder) {
    const parts = folder.split("/").filter(Boolean);
    let current = "";
    for (const part of parts) {
      current = current ? `${current}/${part}` : part;
      if (!this.plugin.app.vault.getAbstractFileByPath(current)) await this.plugin.app.vault.createFolder(current);
    }
  }
  renderHeatmap(parent, countsByDate) {
    const heatmap = parent.createDiv({ cls: "memoria-heatmap" });
    const today = /* @__PURE__ */ new Date();
    for (let col = 0; col < 12; col += 1) {
      const column = heatmap.createDiv({ cls: "memoria-heatmap-col" });
      for (let row = 0; row < 7; row += 1) {
        const date = new Date(today);
        date.setDate(today.getDate() - (11 - col) * 7 - (6 - row));
        const dateText = formatDate2(date);
        const count = countsByDate.get(dateText) ?? 0;
        const active = this.activeFilter.kind === "date" && this.activeFilter.value === dateText;
        const cell = column.createEl("button", {
          cls: `memoria-heatmap-cell level-${Math.min(count, 4)}${active ? " is-active" : ""}`,
          attr: { "aria-label": `${dateText} ${count}`, "aria-pressed": active ? "true" : "false" }
        });
        this.registerDomEvent(cell, "click", () => this.applyFilter({ kind: "date", value: dateText }));
      }
    }
  }
  renderMonth(parent, countsByDate) {
    const now = /* @__PURE__ */ new Date();
    const calendar = parent.createDiv({ cls: "memoria-calendar" });
    const head = calendar.createDiv({ cls: "memoria-cal-head" });
    head.createDiv({ cls: "memoria-cal-title", text: `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}` });
    const week = calendar.createDiv({ cls: "memoria-cal-week-head" });
    for (const label of ["\u65E5", "\u4E00", "\u4E8C", "\u4E09", "\u56DB", "\u4E94", "\u516D"]) week.createSpan({ text: label });
    const grid = calendar.createDiv({ cls: "memoria-cal-grid" });
    const first = new Date(now.getFullYear(), now.getMonth(), 1);
    for (let index = 0; index < first.getDay(); index += 1) grid.createDiv({ cls: "memoria-cal-cell empty" });
    const daysInMonth = new Date(now.getFullYear(), now.getMonth() + 1, 0).getDate();
    const today = formatDate2(now);
    for (let day = 1; day <= daysInMonth; day += 1) {
      const date = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
      const count = countsByDate.get(date) ?? 0;
      const active = this.activeFilter.kind === "date" && this.activeFilter.value === date;
      const cell = grid.createEl("button", {
        cls: `memoria-cal-cell${count > 0 ? " has-memo" : ""}${date === today ? " is-today" : ""}${active ? " is-active" : ""}`,
        attr: { "aria-label": `${date} ${count} \u6761\u7B14\u8BB0`, "aria-pressed": active ? "true" : "false" }
      });
      cell.createSpan({ cls: "memoria-cal-num", text: String(day) });
      if (count > 0) cell.createSpan({ cls: `memoria-cal-dot level-${Math.min(count, 4)}` });
      this.registerDomEvent(cell, "click", () => this.applyFilter({ kind: "date", value: date }));
    }
  }
  renderStat(parent, value, label) {
    const stat = parent.createDiv({ cls: "memoria-stat" });
    stat.createDiv({ cls: "memoria-stat-num", text: value });
    stat.createDiv({ cls: "memoria-stat-label", text: label });
  }
  renderNavItem(parent, icon, label, active, count, onClick) {
    const item = parent.createEl("button", {
      cls: active ? "memoria-nav-item active" : "memoria-nav-item",
      attr: { "aria-pressed": active ? "true" : "false" }
    });
    const iconEl = item.createSpan({ cls: "memoria-nav-icon" });
    (0, import_obsidian.setIcon)(iconEl, icon);
    item.createSpan({ cls: "memoria-nav-text", text: label });
    if (count !== void 0) item.createSpan({ cls: "memoria-nav-count", text: String(count) });
    this.registerDomEvent(item, "click", onClick);
  }
  renderToolButton(parent, icon, label, onClick) {
    const button = parent.createEl("button", { cls: "memoria-tool-btn", attr: { "aria-label": label } });
    (0, import_obsidian.setIcon)(button, icon);
    this.registerDomEvent(button, "click", onClick);
  }
  renderTopbarButton(parent, icon, label, onClick) {
    const button = parent.createEl("button", { cls: "memoria-icon-btn", attr: { "aria-label": label, title: label } });
    (0, import_obsidian.setIcon)(button, icon);
    this.registerDomEvent(button, "click", () => void onClick());
    return button;
  }
  renderCardAction(parent, icon, label, onClick) {
    const button = parent.createEl("button", { cls: "memoria-icon-btn", attr: { "aria-label": label, title: label } });
    (0, import_obsidian.setIcon)(button, icon);
    this.registerDomEvent(button, "click", () => void onClick());
  }
  applyFilter(filter) {
    this.activeFilter = filter;
    this.rootEl?.removeClass("memoria-sidebar-open");
    if (this.sidebarEl) this.renderSidebar(this.sidebarEl);
    void this.renderList();
    new import_obsidian.Notice(`${this.filterLabel() || "\u5168\u90E8\u7B14\u8BB0"}\uFF1A${this.filteredMemoCount()} \u6761\u7B14\u8BB0`);
  }
  clearFilters() {
    this.activeFilter = { kind: "preset", value: "all" };
    this.searchQuery = "";
    const search = this.rootEl?.querySelector(".memoria-search");
    if (search instanceof HTMLInputElement) search.value = "";
    if (this.sidebarEl) this.renderSidebar(this.sidebarEl);
    void this.renderList();
  }
  isPresetActive(value) {
    return this.activeFilter.kind === "preset" && this.activeFilter.value === value;
  }
  filterLabel() {
    if (this.activeFilter.kind === "year") return this.activeFilter.value;
    if (this.activeFilter.kind === "date") return this.activeFilter.value;
    if (this.activeFilter.kind === "tag") return `#${this.activeFilter.value}`;
    const labels = {
      all: "",
      pinned: "\u7F6E\u9876",
      starred: "\u6536\u85CF",
      today: "\u4ECA\u5929",
      week: "\u672C\u5468",
      todo: "\u5F85\u529E",
      review: "\u56DE\u987E",
      untagged: "\u65E0\u6807\u7B7E",
      images: "\u6709\u56FE\u7247",
      links: "\u6709\u94FE\u63A5"
    };
    return labels[this.activeFilter.value];
  }
  renderTagSuggestions() {
    const target = this.tagSuggestionsEl;
    if (!target) return;
    target.empty();
    const suggestions = this.currentTagSuggestions();
    target.toggleClass("is-empty", suggestions.length === 0);
    for (const tag of suggestions.slice(0, 8)) {
      const button = target.createEl("button", { cls: "memoria-tag-suggestion", text: `#${tag}` });
      this.registerDomEvent(button, "click", () => this.completeCurrentTag(tag));
    }
  }
  currentTagSuggestions() {
    const stats = this.calculateStats();
    const input = this.inputEl;
    if (!input) return stats.tags.slice(0, 8);
    const before = input.value.slice(0, input.selectionStart);
    const match = before.match(/(^|\s)#([\p{L}\p{N}_/-]*)$/u);
    if (!match) return stats.tags.slice(0, 8);
    const query = match[2].toLowerCase();
    return stats.tags.filter((tag) => tag.toLowerCase().startsWith(query));
  }
  registerLongPress(card, memo) {
    let timer = null;
    const clear = () => {
      if (timer !== null) {
        window.clearTimeout(timer);
        this.longPressTimers.delete(timer);
        timer = null;
      }
    };
    const start = () => {
      clear();
      timer = window.setTimeout(() => {
        if (timer !== null) this.longPressTimers.delete(timer);
        timer = null;
        this.startEditing(memo);
      }, LONG_PRESS_MS);
      this.longPressTimers.add(timer);
    };
    this.registerDomEvent(card, "touchstart", start);
    this.registerDomEvent(card, "touchend", clear);
    this.registerDomEvent(card, "touchmove", clear);
    this.registerDomEvent(card, "touchcancel", clear);
    this.registerDomEvent(card, "dblclick", () => this.startEditing(memo));
  }
  clearLongPressTimers() {
    for (const timer of this.longPressTimers) window.clearTimeout(timer);
    this.longPressTimers.clear();
  }
};
var StatsModal = class extends import_obsidian.Modal {
  constructor(app, stats) {
    super(app);
    this.stats = stats;
  }
  stats;
  onOpen() {
    this.titleEl.setText("\u7EDF\u8BA1");
    const root = this.contentEl.createDiv({ cls: "memoria-stats-modal" });
    const grid = root.createDiv({ cls: "memoria-modal-stat-grid" });
    renderModalStat(grid, "\u7B14\u8BB0", this.stats.memoCount);
    renderModalStat(grid, "\u8BB0\u5F55\u5929\u6570", this.stats.dayCount);
    renderModalStat(grid, "\u6807\u7B7E", this.stats.tagCount);
    renderModalStat(grid, "\u5F85\u529E", this.stats.todoCount);
    renderModalStat(grid, "\u672A\u5B8C\u6210", this.stats.openTodoCount);
    renderModalStat(grid, "\u5DF2\u5B8C\u6210", this.stats.doneTodoCount);
    renderModalStat(grid, "\u7F6E\u9876", this.stats.pinnedCount);
    renderModalStat(grid, "\u6536\u85CF", this.stats.starredCount);
    root.createEl("h3", { text: "\u6807\u7B7E" });
    const tagList = root.createDiv({ cls: "memoria-modal-list" });
    for (const tag of this.stats.tags.slice(0, 16)) tagList.createDiv({ text: `#${tag} \xB7 ${this.stats.countsByTag.get(tag) ?? 0}` });
    root.createEl("h3", { text: "\u5E74\u4EFD" });
    const yearList = root.createDiv({ cls: "memoria-modal-list" });
    for (const year of this.stats.years) yearList.createDiv({ text: `${year} \xB7 ${this.stats.countsByYear.get(year) ?? 0}` });
  }
  onClose() {
    this.contentEl.empty();
  }
};
var YearPanoramaModal = class extends import_obsidian.Modal {
  constructor(app, stats, onPickDate) {
    super(app);
    this.stats = stats;
    this.onPickDate = onPickDate;
  }
  stats;
  onPickDate;
  cleanupCallbacks = [];
  onOpen() {
    this.titleEl.setText("\u5E74\u89C6\u56FE");
    const root = this.contentEl.createDiv({ cls: "memoria-year-modal" });
    for (const year of this.stats.years) {
      const section = root.createDiv({ cls: "memoria-year-section" });
      section.createEl("h3", { text: `${year} \xB7 ${this.stats.countsByYear.get(year) ?? 0}` });
      const months = section.createDiv({ cls: "memoria-year-months" });
      for (let month = 1; month <= 12; month += 1) {
        const box = months.createDiv({ cls: "memoria-year-month" });
        box.createDiv({ cls: "memoria-year-month-title", text: `${month}\u6708` });
        const days = box.createDiv({ cls: "memoria-year-days" });
        const daysInMonth = new Date(Number(year), month, 0).getDate();
        for (let day = 1; day <= daysInMonth; day += 1) {
          const date = `${year}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
          const count = this.stats.countsByDate.get(date) ?? 0;
          const cell = days.createEl("button", { cls: `memoria-year-day level-${Math.min(count, 4)}`, attr: { "aria-label": `${date} ${count}` } });
          this.listen(cell, "click", () => {
            this.onPickDate(date);
            this.close();
          });
        }
      }
    }
  }
  onClose() {
    while (this.cleanupCallbacks.length > 0) this.cleanupCallbacks.pop()?.();
    this.contentEl.empty();
  }
  listen(element, type, listener) {
    element.addEventListener(type, listener);
    this.cleanupCallbacks.push(() => element.removeEventListener(type, listener));
  }
};
function renderModalStat(parent, label, value) {
  const item = parent.createDiv({ cls: "memoria-modal-stat" });
  item.createDiv({ cls: "memoria-modal-stat-value", text: String(value) });
  item.createDiv({ cls: "memoria-modal-stat-label", text: label });
}
function compareMemosDesc(left, right) {
  const time = right.time.localeCompare(left.time);
  return time !== 0 ? time : right.ordinalInDay - left.ordinalInDay;
}
function formatDate2(date) {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
}
function formatTime2(date) {
  return `${String(date.getHours()).padStart(2, "0")}:${String(date.getMinutes()).padStart(2, "0")}`;
}
function startOfWeek(date) {
  const start = new Date(date.getFullYear(), date.getMonth(), date.getDate());
  start.setDate(start.getDate() - start.getDay());
  return start;
}
function getListContinuation(value, cursor) {
  const before = value.slice(0, cursor);
  const line = before.slice(before.lastIndexOf("\n") + 1);
  const checkbox = line.match(/^(\s*)- \[[ xX]]\s+.+/);
  if (checkbox) return `${checkbox[1]}- [ ] `;
  const bullet = line.match(/^(\s*)[-*+]\s+.+/);
  if (bullet) return `${bullet[1]}- `;
  const ordered = line.match(/^(\s*)(\d+)\.\s+.+/);
  if (ordered) return `${ordered[1]}${Number(ordered[2]) + 1}. `;
  return null;
}
function memoIdentity(filePath, memo) {
  return `${filePath}${memo.date}${memo.time}${memo.ordinalInDay}`;
}
function replaceIdentity(values, oldIdentity, nextIdentity) {
  return values.map((value) => value === oldIdentity ? nextIdentity : value);
}
function hasImage(content) {
  return /!\[\[|!\[.*?]\(/.test(content);
}
function hasLink(content) {
  return /\[\[|https?:\/\/|\[[^\]]+]\([^)]+\)/.test(content);
}
function isReviewMemo(memo) {
  return memo.tags.some((tag) => ["\u56DE\u987E", "review", "\u590D\u76D8"].includes(tag.toLowerCase())) || /(^|\s)#?(回顾|review|复盘)(\s|$)/i.test(memo.content);
}

// src/main.ts
var MemoriaRemindersPlugin = class extends import_obsidian2.Plugin {
  settings = DEFAULT_SETTINGS;
  async onload() {
    await this.loadSettings();
    this.registerView(MEMORIA_RECONSTRUCTION_VIEW_TYPE, (leaf) => new MemoriaReconstructionView(leaf, this));
    this.addRibbonIcon("feather", "Memoria", () => void this.activateMemoriaView());
    this.addCommand({
      id: "open-memoria-reminders-view",
      name: "Open Memoria Reminders",
      callback: async () => this.activateMemoriaView()
    });
    this.addCommand({
      id: "check-companion-health",
      name: "Check companion pairing health",
      callback: async () => this.checkCompanionHealth()
    });
    this.addCommand({
      id: "create-synced-reminder-todo",
      name: "Create synced Reminder todo",
      callback: () => new CreateTodoModal(this.app, async (title) => this.createSyncedTodo(title)).open()
    });
    this.addCommand({
      id: "sync-reminder-state",
      name: "Sync Reminder state now",
      callback: async () => this.syncReminderState({ notify: true })
    });
    this.addCommand({
      id: "repair-reminder-sync",
      name: "Repair Reminder sync mappings",
      callback: async () => this.repairReminderSync()
    });
    this.addCommand({
      id: "cleanup-reminder-sync-metadata",
      name: "Cleanup Reminder sync metadata only",
      callback: async () => this.cleanupReminderSyncMetadata({ deleteReminders: false })
    });
    this.addCommand({
      id: "cleanup-reminder-sync-metadata-and-delete-reminders",
      name: "Cleanup Reminder sync metadata and delete Reminders",
      callback: async () => this.cleanupReminderSyncMetadata({ deleteReminders: true })
    });
    this.addSettingTab(new MemoriaRemindersSettingTab(this.app, this));
    this.registerInterval(window.setInterval(() => void this.syncReminderState(), this.settings.pollIntervalMs));
  }
  async loadSettings() {
    const loaded = normalizeSettings(await this.loadData());
    this.settings = {
      ...DEFAULT_SETTINGS,
      ...loaded,
      pinnedMemos: loaded.pinnedMemos ?? [],
      starredMemos: loaded.starredMemos ?? [],
      syncedTodos: loaded.syncedTodos ?? [],
      tombstones: loaded.tombstones ?? []
    };
  }
  async saveSettings() {
    await this.saveData(this.settings);
  }
  async activateMemoriaView() {
    const { workspace } = this.app;
    const rootLeaves = this.getRootLeaves();
    const mostRecentRootLeaf = workspace.getMostRecentLeaf(workspace.rootSplit);
    const activeRootLeaf = mostRecentRootLeaf && rootLeaves.includes(mostRecentRootLeaf) ? mostRecentRootLeaf : void 0;
    const rootMemoriaLeaves = workspace.getLeavesOfType(MEMORIA_RECONSTRUCTION_VIEW_TYPE).filter((leaf2) => rootLeaves.includes(leaf2));
    let leaf;
    if (activeRootLeaf && this.isMemoriaLeaf(activeRootLeaf)) {
      leaf = activeRootLeaf;
    } else if (activeRootLeaf && this.isEmptyLeaf(activeRootLeaf)) {
      leaf = activeRootLeaf;
    } else {
      const sameTabGroupMemoriaLeaf = activeRootLeaf ? rootMemoriaLeaves.find((memoriaLeaf) => memoriaLeaf.parent === activeRootLeaf.parent) : void 0;
      leaf = sameTabGroupMemoriaLeaf ?? workspace.getLeaf("tab");
    }
    for (const staleLeaf of rootMemoriaLeaves) {
      if (staleLeaf !== leaf) staleLeaf.detach();
    }
    if (!this.isMemoriaLeaf(leaf)) {
      await leaf.setViewState({ type: MEMORIA_RECONSTRUCTION_VIEW_TYPE, active: true });
    }
    await workspace.revealLeaf(leaf);
    this.detachEmptyRootLeavesOutsideTabGroup(leaf);
  }
  getRootLeaves() {
    const leaves = [];
    this.app.workspace.iterateRootLeaves((leaf) => leaves.push(leaf));
    return leaves;
  }
  detachEmptyRootLeavesOutsideTabGroup(activeLeaf) {
    for (const leaf of this.getRootLeaves()) {
      if (leaf !== activeLeaf && leaf.parent !== activeLeaf.parent && this.isEmptyLeaf(leaf)) leaf.detach();
    }
  }
  isMemoriaLeaf(leaf) {
    return leaf.getViewState().type === MEMORIA_RECONSTRUCTION_VIEW_TYPE;
  }
  isEmptyLeaf(leaf) {
    return leaf.getViewState().type === "empty";
  }
  async checkCompanionHealth() {
    if (!this.isCompanionConfigured()) {
      new import_obsidian2.Notice("Memoria Reminders is unpaired. Set a companion URL and pairing token first.");
      return;
    }
    try {
      const health = await this.fetchCompanionHealth();
      if (!health.ok) throw new Error("Companion health check reported an unhealthy state.");
      new import_obsidian2.Notice(`Companion reachable. List: ${health.listName}; known todos: ${health.knownTodos}; tombstones: ${health.tombstones}.`);
    } catch (error) {
      console.error("Memoria Reminders health check failed", error);
      new import_obsidian2.Notice(error instanceof Error ? error.message : "Companion health check failed.");
    }
  }
  prepareTodoLinesForNewMemo(content, date, time, filePath) {
    if (!this.isSyncReady()) return { content, todos: [] };
    const enrolled = enrollCheckboxTodos(
      content,
      () => `memoria-${crypto.randomUUID()}`,
      () => (/* @__PURE__ */ new Date()).toISOString()
    );
    return {
      content: enrolled.content,
      todos: enrolled.todos.map((todo) => ({ ...todo, date, time, filePath }))
    };
  }
  async upsertEnrolledTodoLines(todos) {
    if (todos.length === 0 || !this.isSyncReady()) return;
    try {
      for (const todo of todos) {
        await this.upsertRemoteReminder({ id: todo.id, title: todo.title, date: todo.date, time: todo.time, updatedAt: todo.updatedAt, completed: todo.completed });
      }
      const refs = todos.map((todo) => ({
        id: todo.id,
        filePath: todo.filePath,
        title: todo.title,
        completed: todo.completed,
        localUpdatedAt: todo.updatedAt,
        remoteUpdatedAt: todo.updatedAt
      }));
      await this.replaceSyncState([...this.settings.syncedTodos, ...refs], this.settings.tombstones);
      new import_obsidian2.Notice(`\u5DF2\u540C\u6B65 ${todos.length} \u4E2A\u63D0\u9192\u3002`);
    } catch (error) {
      console.warn("Memoria Reminders enrollment failed", error);
      new import_obsidian2.Notice(error instanceof Error ? `\u63D0\u9192\u540C\u6B65\u5931\u8D25\uFF0C\u5DF2\u4FDD\u5B58\u5230\u672C\u5730\u5E76\u5C06\u5728\u4E0B\u6B21\u540C\u6B65\u91CD\u8BD5\uFF1A${error.message}` : "\u63D0\u9192\u540C\u6B65\u5931\u8D25\uFF0C\u5DF2\u4FDD\u5B58\u5230\u672C\u5730\u5E76\u5C06\u5728\u4E0B\u6B21\u540C\u6B65\u91CD\u8BD5\u3002");
    }
  }
  async createSyncedTodo(title) {
    if (!this.isSyncReady()) {
      new import_obsidian2.Notice("Sync is disabled or unpaired. Enable sync and configure the companion before creating synced todos.");
      return;
    }
    const cleanTitle = title.trim();
    if (!cleanTitle) {
      new import_obsidian2.Notice("Todo title is required.");
      return;
    }
    const now = /* @__PURE__ */ new Date();
    const date = formatDate(now);
    const time = formatTime(now);
    const updatedAt = now.toISOString();
    const id = `memoria-${crypto.randomUUID()}`;
    const year = date.slice(0, 4);
    const filePath = `${this.settings.folder}/${year}.md`;
    const payload = { id, title: cleanTitle, date, time, updatedAt, completed: false };
    await this.upsertRemoteReminder(payload);
    await this.ensureFolder(this.settings.folder);
    await this.appendTodo(filePath, payload);
    await this.trackTodo({ id, filePath, title: cleanTitle, completed: false, localUpdatedAt: updatedAt, remoteUpdatedAt: updatedAt });
    new import_obsidian2.Notice("Synced todo created.");
  }
  async syncReminderState(options = {}) {
    if (!this.isSyncReady()) {
      if (options.notify) new import_obsidian2.Notice("Sync is disabled or unpaired. Nothing was synced.");
      return;
    }
    let remoteStates;
    try {
      remoteStates = await this.fetchTodoStates();
    } catch (error) {
      console.warn("Memoria Reminders sync failed", error);
      if (options.notify) new import_obsidian2.Notice(error instanceof Error ? error.message : "Reminder sync failed.");
      return;
    }
    const localTodos = await this.readMarkdownSyncedTodos();
    const duplicateIds = findDuplicateIds(localTodos.map((todo) => todo.id));
    if (duplicateIds.length > 0) {
      const message = `Duplicate Memoria reminder IDs found: ${duplicateIds.join(", ")}. Run cleanup or repair before syncing.`;
      console.warn(message);
      if (options.notify) new import_obsidian2.Notice(message);
      return;
    }
    const localById = new Map(localTodos.map((todo) => [todo.id, todo]));
    const remoteById = new Map(remoteStates.map((state) => [state.id, state]));
    const trackedById = new Map(this.settings.syncedTodos.map((todo) => [todo.id, todo]));
    const tombstoneById = new Map(this.settings.tombstones.map((tombstone) => [tombstone.id, tombstone]));
    const nextTracked = new Map(trackedById);
    const nextTombstones = new Map(tombstoneById);
    for (const tracked of this.settings.syncedTodos) {
      if (localById.has(tracked.id)) continue;
      if (nextTombstones.has(tracked.id)) {
        nextTracked.delete(tracked.id);
        continue;
      }
      const deletedAt = (/* @__PURE__ */ new Date()).toISOString();
      await this.deleteRemoteReminder({ id: tracked.id, updatedAt: deletedAt });
      nextTracked.delete(tracked.id);
      nextTombstones.set(tracked.id, { id: tracked.id, deletedAt, source: "markdown" });
    }
    for (const remote of remoteStates) {
      if (!remote.deleted) continue;
      const deletedAt = remote.deletedAt ?? remote.updatedAt;
      const local = localById.get(remote.id);
      if (local) await this.removeTodoLine(local.filePath, remote.id);
      nextTracked.delete(remote.id);
      nextTombstones.set(remote.id, { id: remote.id, deletedAt, source: "reminders" });
    }
    for (const remote of remoteStates) {
      if (remote.deleted) continue;
      if (localById.has(remote.id)) continue;
      if (nextTracked.has(remote.id)) continue;
      if (nextTombstones.has(remote.id)) continue;
      const ref = await this.importRemoteTodo(remote);
      nextTracked.set(ref.id, ref);
    }
    for (const local of localTodos) {
      if (nextTombstones.has(local.id)) continue;
      const tracked = nextTracked.get(local.id);
      const remote = remoteById.get(local.id);
      if (!tracked) {
        const updatedAt = local.updatedAt || (/* @__PURE__ */ new Date()).toISOString();
        await this.upsertRemoteReminder({ ...local, updatedAt });
        await this.updateTodoLine(local.filePath, local.id, { title: local.title, completed: local.completed, updatedAt });
        nextTracked.set(local.id, {
          id: local.id,
          filePath: local.filePath,
          title: local.title,
          completed: local.completed,
          localUpdatedAt: updatedAt,
          remoteUpdatedAt: remote?.updatedAt ?? updatedAt
        });
        continue;
      }
      if (!remote) {
        const deletedAt = (/* @__PURE__ */ new Date()).toISOString();
        await this.removeTodoLine(local.filePath, local.id);
        nextTracked.delete(local.id);
        nextTombstones.set(local.id, { id: local.id, deletedAt, source: "reminders" });
        continue;
      }
      const remoteTitle = sanitizeTodoTitle(remote.title);
      const localChanged = local.title !== tracked.title || local.completed !== tracked.completed;
      const remoteChanged = remoteTitle !== tracked.title || remote.completed !== tracked.completed || remote.updatedAt !== tracked.remoteUpdatedAt;
      if (localChanged) {
        const updatedAt = (/* @__PURE__ */ new Date()).toISOString();
        await this.upsertRemoteReminder({ ...local, updatedAt });
        await this.updateTodoLine(local.filePath, local.id, { title: local.title, completed: local.completed, updatedAt });
        nextTracked.set(local.id, {
          id: local.id,
          filePath: local.filePath,
          title: local.title,
          completed: local.completed,
          localUpdatedAt: updatedAt,
          remoteUpdatedAt: updatedAt
        });
        continue;
      }
      if (remoteChanged && compareIso(remote.updatedAt, tracked.remoteUpdatedAt) >= 0) {
        await this.updateTodoLine(local.filePath, local.id, { title: remoteTitle, completed: remote.completed, updatedAt: remote.updatedAt });
        nextTracked.set(local.id, {
          id: local.id,
          filePath: local.filePath,
          title: remoteTitle,
          completed: remote.completed,
          localUpdatedAt: remote.updatedAt,
          remoteUpdatedAt: remote.updatedAt
        });
      }
    }
    await this.replaceSyncState([...nextTracked.values()], [...nextTombstones.values()]);
    if (options.notify) new import_obsidian2.Notice("Reminder sync complete.");
  }
  async repairReminderSync() {
    if (!this.isSyncReady()) {
      new import_obsidian2.Notice("Sync is disabled or unpaired. Nothing was repaired.");
      return;
    }
    try {
      await this.fetchJson("/repair", { method: "POST", body: "{}" });
      await this.syncReminderState({ notify: true });
    } catch (error) {
      console.error("Memoria Reminders repair failed", error);
      new import_obsidian2.Notice(error instanceof Error ? error.message : "Reminder repair failed.");
    }
  }
  async cleanupReminderSyncMetadata(options) {
    if (options.deleteReminders && !this.isCompanionConfigured()) {
      new import_obsidian2.Notice("Pair the companion before choosing cleanup with Reminders deletion.");
      return;
    }
    const deletedAt = (/* @__PURE__ */ new Date()).toISOString();
    try {
      if (options.deleteReminders) {
        const localTodos = await this.readMarkdownSyncedTodos();
        const ids = /* @__PURE__ */ new Set([...this.settings.syncedTodos.map((todo) => todo.id), ...localTodos.map((todo) => todo.id)]);
        for (const id of ids) {
          await this.deleteRemoteReminder({ id, updatedAt: deletedAt });
        }
      }
      await this.stripMetadataFromSyncedFiles();
      await this.replaceSyncState([], []);
      new import_obsidian2.Notice(options.deleteReminders ? "Sync metadata cleaned up and mapped Reminders deleted." : "Sync metadata cleaned up. Reminders were left unchanged.");
    } catch (error) {
      console.error("Memoria Reminders cleanup failed", error);
      new import_obsidian2.Notice(error instanceof Error ? error.message : "Reminder cleanup failed.");
    }
  }
  isCompanionConfigured() {
    return this.settings.companionUrl.trim().length > 0 && this.settings.pairingToken.trim().length > 0;
  }
  isSyncReady() {
    return this.settings.syncEnabled && this.isCompanionConfigured();
  }
  async upsertRemoteReminder(payload) {
    const value = await this.fetchJson("/todos", { method: "POST", body: JSON.stringify(payload) });
    if (!isCompanionTodoState(value)) throw new Error("Companion returned an invalid todo response.");
  }
  async deleteRemoteReminder(payload) {
    const value = await this.fetchJson("/todos/delete", { method: "POST", body: JSON.stringify(payload) });
    if (!isCompanionTodoState(value)) throw new Error("Companion returned an invalid delete response.");
  }
  async fetchCompanionHealth() {
    const value = await this.fetchJson("/health");
    if (!isCompanionHealth(value)) throw new Error("Companion returned an invalid health response.");
    return value;
  }
  async fetchTodoStates() {
    const value = await this.fetchJson("/todos");
    if (!Array.isArray(value) || !value.every(isCompanionTodoState)) throw new Error("Companion returned an invalid todo list.");
    return value;
  }
  async fetchJson(path, init = {}) {
    const response = await fetch(`${this.settings.companionUrl}${path}`, {
      ...init,
      headers: {
        "Content-Type": "application/json",
        "X-Memoria-Token": this.settings.pairingToken
      }
    });
    if (!response.ok) {
      const errorText = await response.text();
      const detail = errorText.trim() || response.statusText || "No response body";
      throw new Error(`Companion request failed: ${response.status} ${detail}`);
    }
    const json = await response.json();
    return json;
  }
  async ensureFolder(folder) {
    const parts = folder.split("/").filter(Boolean);
    let current = "";
    for (const part of parts) {
      current = current ? `${current}/${part}` : part;
      if (!this.app.vault.getAbstractFileByPath(current)) await this.app.vault.createFolder(current);
    }
  }
  async appendTodo(filePath, todo) {
    const file = this.app.vault.getAbstractFileByPath(filePath);
    if (file instanceof import_obsidian2.TFile) {
      await this.app.vault.process(file, (text2) => appendMemoToYear(text2, todo.date, todo.time, formatTodoLine(todo.title, todo.completed, todo.id, todo.updatedAt)));
      return;
    }
    const text = createYearMarkdown(todo.date, todo.time, formatTodoLine(todo.title, todo.completed, todo.id, todo.updatedAt));
    await this.app.vault.create(filePath, text);
  }
  async importRemoteTodo(remote) {
    const placement = pickInboundPlacement(remote.dueDate, remote.creationDate, /* @__PURE__ */ new Date());
    const title = sanitizeTodoTitle(remote.title);
    const year = placement.date.slice(0, 4);
    const filePath = `${this.settings.folder}/${year}.md`;
    await this.ensureFolder(this.settings.folder);
    await this.appendTodo(filePath, {
      id: remote.id,
      title,
      date: placement.date,
      time: placement.time,
      updatedAt: remote.updatedAt,
      completed: remote.completed
    });
    return {
      id: remote.id,
      filePath,
      title,
      completed: remote.completed,
      localUpdatedAt: remote.updatedAt,
      remoteUpdatedAt: remote.updatedAt
    };
  }
  async readMarkdownSyncedTodos() {
    const folder = this.app.vault.getAbstractFileByPath(this.settings.folder);
    if (!(folder instanceof import_obsidian2.TFolder)) return [];
    const files = this.app.vault.getMarkdownFiles().filter((file) => file.path.startsWith(`${folder.path}/`) && /^\d{4}\.md$/.test(file.name));
    const todos = [];
    for (const file of files) {
      const text = await this.app.vault.read(file);
      todos.push(...parseSyncedTodos(text, file.path));
    }
    return todos;
  }
  async updateTodoLine(filePath, id, patch) {
    const file = this.app.vault.getAbstractFileByPath(filePath);
    if (!(file instanceof import_obsidian2.TFile)) return;
    await this.app.vault.process(file, (text) => replaceSyncedTodoLine(text, id, patch));
  }
  async removeTodoLine(filePath, id) {
    const file = this.app.vault.getAbstractFileByPath(filePath);
    if (!(file instanceof import_obsidian2.TFile)) return;
    await this.app.vault.process(file, (text) => removeSyncedTodoLine(text, id));
  }
  async stripMetadataFromSyncedFiles() {
    const filePaths = new Set(this.settings.syncedTodos.map((todo) => todo.filePath));
    const folder = this.app.vault.getAbstractFileByPath(this.settings.folder);
    if (folder instanceof import_obsidian2.TFolder) {
      for (const file of this.app.vault.getMarkdownFiles()) {
        if (file.path.startsWith(`${folder.path}/`) && /^\d{4}\.md$/.test(file.name)) filePaths.add(file.path);
      }
    }
    for (const filePath of filePaths) {
      const file = this.app.vault.getAbstractFileByPath(filePath);
      if (!(file instanceof import_obsidian2.TFile)) continue;
      await this.app.vault.process(file, (text) => stripSyncedTodoMetadata(text));
    }
  }
  async trackTodo(todo) {
    if (this.settings.syncedTodos.some((existing) => existing.id === todo.id)) return;
    await this.replaceSyncState([...this.settings.syncedTodos, todo], this.settings.tombstones);
  }
  async replaceSyncState(syncedTodos, tombstones) {
    this.settings = { ...this.settings, syncedTodos, tombstones };
    await this.saveSettings();
  }
};
var CreateTodoModal = class extends import_obsidian2.Modal {
  constructor(app, onSubmit) {
    super(app);
    this.onSubmit = onSubmit;
  }
  onSubmit;
  title = "";
  inputEl;
  handleInput = () => {
    if (this.inputEl) this.title = this.inputEl.value;
  };
  handleKeydown = (event) => {
    if (event.key === "Enter" && this.statusEl) void this.submit(this.statusEl);
  };
  statusEl;
  cleanupCallbacks = [];
  onOpen() {
    this.titleEl.setText("Create synced Reminder todo");
    const root = this.contentEl.createDiv({ cls: "memoria-reminders-modal" });
    const input = root.createEl("input", { type: "text", placeholder: "Todo title" });
    const status = root.createDiv({ cls: "memoria-reminders-status", text: "Requires sync to be enabled and paired in settings." });
    this.inputEl = input;
    this.statusEl = status;
    this.listen(input, "input", this.handleInput);
    this.listen(input, "keydown", this.handleKeydown);
    new import_obsidian2.Setting(root).addButton((button) => button.setButtonText("Create").setCta().onClick(() => void this.submit(status)));
    input.focus();
  }
  onClose() {
    while (this.cleanupCallbacks.length > 0) this.cleanupCallbacks.pop()?.();
    this.inputEl = void 0;
    this.statusEl = void 0;
    this.contentEl.empty();
  }
  listen(element, type, listener) {
    element.addEventListener(type, listener);
    this.cleanupCallbacks.push(() => element.removeEventListener(type, listener));
  }
  async submit(status) {
    status.setText("Creating...");
    try {
      await this.onSubmit(this.title);
      this.close();
    } catch (error) {
      console.error(error);
      status.setText(error instanceof Error ? error.message : "Failed to create todo.");
    }
  }
};
var MemoriaRemindersSettingTab = class extends import_obsidian2.PluginSettingTab {
  constructor(app, plugin) {
    super(app, plugin);
    this.plugin = plugin;
  }
  plugin;
  display() {
    const { containerEl } = this;
    containerEl.empty();
    containerEl.createEl("h2", { text: "Memoria Reminders" });
    containerEl.createEl("p", {
      cls: "memoria-reminders-status",
      text: "Sync is off by default. Existing checkbox rows are ignored unless they contain memoria-reminder:id metadata."
    });
    new import_obsidian2.Setting(containerEl).setName("Open Memoria").setDesc("Open the Memoria Reminders view.").addButton((button) => button.setButtonText("Open").onClick(() => void this.plugin.activateMemoriaView()));
    new import_obsidian2.Setting(containerEl).setName("Enable companion sync").setDesc("Keep disabled until the macOS companion is installed, running, and paired. iOS Obsidian remains file-sync-only.").addToggle((toggle) => toggle.setValue(this.plugin.settings.syncEnabled).onChange(async (value) => {
      this.plugin.settings = { ...this.plugin.settings, syncEnabled: value };
      await this.plugin.saveSettings();
    }));
    new import_obsidian2.Setting(containerEl).setName("Companion URL").setDesc("Local Swift companion endpoint, for example http://127.0.0.1:8765.").addText((text) => text.setValue(this.plugin.settings.companionUrl).onChange(async (value) => {
      this.plugin.settings = { ...this.plugin.settings, companionUrl: value.trim() || DEFAULT_SETTINGS.companionUrl };
      await this.plugin.saveSettings();
    }));
    new import_obsidian2.Setting(containerEl).setName("Memo folder").setDesc("Folder containing Memoria-compatible YYYY.md files. Existing yearly notes are not rewritten wholesale.").addText((text) => text.setValue(this.plugin.settings.folder).onChange(async (value) => {
      this.plugin.settings = { ...this.plugin.settings, folder: value.trim() || DEFAULT_SETTINGS.folder };
      await this.plugin.saveSettings();
    }));
    new import_obsidian2.Setting(containerEl).setName("Pairing token").setDesc("Must match MEMORIA_REMINDERS_TOKEN for the companion. Blank means unpaired.").addText((text) => text.setValue(this.plugin.settings.pairingToken).onChange(async (value) => {
      this.plugin.settings = { ...this.plugin.settings, pairingToken: value.trim() };
      await this.plugin.saveSettings();
    }));
    new import_obsidian2.Setting(containerEl).setName("Check companion health").setDesc("Verifies the configured URL and pairing token without enabling full sync.").addButton((button) => button.setButtonText("Check").onClick(() => void this.plugin.checkCompanionHealth()));
    new import_obsidian2.Setting(containerEl).setName("Repair sync").setDesc("Asks the companion to reconcile stale mappings and then runs one sync pass.").addButton((button) => button.setButtonText("Repair").onClick(() => void this.plugin.repairReminderSync()));
    new import_obsidian2.Setting(containerEl).setName("Cleanup sync metadata only").setDesc("Removes memoria-reminder comments from tracked markdown todos and clears local sync state. Reminders are left untouched.").addButton((button) => button.setButtonText("Unlink only").onClick(() => void this.plugin.cleanupReminderSyncMetadata({ deleteReminders: false })));
    new import_obsidian2.Setting(containerEl).setName("Cleanup sync metadata and delete Reminders").setDesc("Deletes currently tracked Reminders through the companion, then removes markdown metadata and clears local sync state.").addButton((button) => button.setButtonText("Delete Reminders + unlink").setWarning().onClick(() => void this.plugin.cleanupReminderSyncMetadata({ deleteReminders: true })));
  }
};
function compareIso(left, right) {
  if (left === right) return 0;
  return left > right ? 1 : -1;
}
function findDuplicateIds(ids) {
  const seen = /* @__PURE__ */ new Set();
  const duplicates = /* @__PURE__ */ new Set();
  for (const id of ids) {
    if (seen.has(id)) duplicates.add(id);
    else seen.add(id);
  }
  return [...duplicates];
}
//# sourceMappingURL=data:application/json;base64,ewogICJ2ZXJzaW9uIjogMywKICAic291cmNlcyI6IFsic3JjL21haW4udHMiLCAic3JjL2FwcC9jb25zdGFudHMudHMiLCAic3JjL2RhdGEvbWVtb3JpYU1hcmtkb3duLnRzIiwgInNyYy9zZXR0aW5ncy9zZXR0aW5ncy50cyIsICJzcmMvc3luYy9jb21wYW5pb25HdWFyZHMudHMiLCAic3JjL3N5bmMvc3luY01hcmtkb3duLnRzIiwgInNyYy92aWV3cy9NZW1vcmlhUmVjb25zdHJ1Y3Rpb25WaWV3LnRzIl0sCiAgInNvdXJjZXNDb250ZW50IjogWyJpbXBvcnQgeyBBcHAsIE1vZGFsLCBOb3RpY2UsIFBsdWdpbiwgUGx1Z2luU2V0dGluZ1RhYiwgU2V0dGluZywgVEZpbGUsIFRGb2xkZXIsIFdvcmtzcGFjZUxlYWYgfSBmcm9tICdvYnNpZGlhbic7XG5pbXBvcnQgeyBNRU1PUklBX1JFQ09OU1RSVUNUSU9OX1ZJRVdfVFlQRSB9IGZyb20gJy4vYXBwL2NvbnN0YW50cyc7XG5pbXBvcnQgeyBhcHBlbmRNZW1vVG9ZZWFyLCBjcmVhdGVZZWFyTWFya2Rvd24gfSBmcm9tICcuL2RhdGEvbWVtb3JpYU1hcmtkb3duJztcbmltcG9ydCB7IERFRkFVTFRfU0VUVElOR1MsIG5vcm1hbGl6ZVNldHRpbmdzIH0gZnJvbSAnLi9zZXR0aW5ncy9zZXR0aW5ncyc7XG5pbXBvcnQgdHlwZSB7IE1lbW9yaWFSZW1pbmRlcnNTZXR0aW5ncyB9IGZyb20gJy4vc2V0dGluZ3Mvc2V0dGluZ3MnO1xuaW1wb3J0IHsgaXNDb21wYW5pb25IZWFsdGgsIGlzQ29tcGFuaW9uVG9kb1N0YXRlIH0gZnJvbSAnLi9zeW5jL2NvbXBhbmlvbkd1YXJkcyc7XG5pbXBvcnQge1xuICBlbnJvbGxDaGVja2JveFRvZG9zLFxuICBmb3JtYXREYXRlLFxuICBmb3JtYXRUaW1lLFxuICBmb3JtYXRUb2RvTGluZSxcbiAgcGFyc2VTeW5jZWRUb2RvcyxcbiAgcGlja0luYm91bmRQbGFjZW1lbnQsXG4gIHJlbW92ZVN5bmNlZFRvZG9MaW5lLFxuICByZXBsYWNlU3luY2VkVG9kb0xpbmUsXG4gIHNhbml0aXplVG9kb1RpdGxlLFxuICBzdHJpcFN5bmNlZFRvZG9NZXRhZGF0YVxufSBmcm9tICcuL3N5bmMvc3luY01hcmtkb3duJztcbmltcG9ydCB0eXBlIHsgRW5yb2xsZWRUb2RvTGluZSwgTWFya2Rvd25TeW5jZWRUb2RvIH0gZnJvbSAnLi9zeW5jL3N5bmNNYXJrZG93bic7XG5pbXBvcnQgdHlwZSB7IENvbXBhbmlvbkhlYWx0aCwgQ29tcGFuaW9uVG9kb1N0YXRlLCBEZWxldGVUb2RvUGF5bG9hZCwgU3luY1RvZG9QYXlsb2FkLCBTeW5jZWRUb2RvUmVmLCBUb21ic3RvbmVSZWYgfSBmcm9tICcuL3N5bmMvdHlwZXMnO1xuaW1wb3J0IHsgTWVtb3JpYVJlY29uc3RydWN0aW9uVmlldyB9IGZyb20gJy4vdmlld3MvTWVtb3JpYVJlY29uc3RydWN0aW9uVmlldyc7XG5cbmV4cG9ydCBkZWZhdWx0IGNsYXNzIE1lbW9yaWFSZW1pbmRlcnNQbHVnaW4gZXh0ZW5kcyBQbHVnaW4ge1xuICBzZXR0aW5nczogTWVtb3JpYVJlbWluZGVyc1NldHRpbmdzID0gREVGQVVMVF9TRVRUSU5HUztcblxuICBhc3luYyBvbmxvYWQoKSB7XG4gICAgYXdhaXQgdGhpcy5sb2FkU2V0dGluZ3MoKTtcblxuICAgIHRoaXMucmVnaXN0ZXJWaWV3KE1FTU9SSUFfUkVDT05TVFJVQ1RJT05fVklFV19UWVBFLCBsZWFmID0+IG5ldyBNZW1vcmlhUmVjb25zdHJ1Y3Rpb25WaWV3KGxlYWYsIHRoaXMpKTtcbiAgICB0aGlzLmFkZFJpYmJvbkljb24oJ2ZlYXRoZXInLCAnTWVtb3JpYScsICgpID0+IHZvaWQgdGhpcy5hY3RpdmF0ZU1lbW9yaWFWaWV3KCkpO1xuXG4gICAgdGhpcy5hZGRDb21tYW5kKHtcbiAgICAgIGlkOiAnb3Blbi1tZW1vcmlhLXJlbWluZGVycy12aWV3JyxcbiAgICAgIG5hbWU6ICdPcGVuIE1lbW9yaWEgUmVtaW5kZXJzJyxcbiAgICAgIGNhbGxiYWNrOiBhc3luYyAoKSA9PiB0aGlzLmFjdGl2YXRlTWVtb3JpYVZpZXcoKVxuICAgIH0pO1xuXG4gICAgdGhpcy5hZGRDb21tYW5kKHtcbiAgICAgIGlkOiAnY2hlY2stY29tcGFuaW9uLWhlYWx0aCcsXG4gICAgICBuYW1lOiAnQ2hlY2sgY29tcGFuaW9uIHBhaXJpbmcgaGVhbHRoJyxcbiAgICAgIGNhbGxiYWNrOiBhc3luYyAoKSA9PiB0aGlzLmNoZWNrQ29tcGFuaW9uSGVhbHRoKClcbiAgICB9KTtcblxuICAgIHRoaXMuYWRkQ29tbWFuZCh7XG4gICAgICBpZDogJ2NyZWF0ZS1zeW5jZWQtcmVtaW5kZXItdG9kbycsXG4gICAgICBuYW1lOiAnQ3JlYXRlIHN5bmNlZCBSZW1pbmRlciB0b2RvJyxcbiAgICAgIGNhbGxiYWNrOiAoKSA9PiBuZXcgQ3JlYXRlVG9kb01vZGFsKHRoaXMuYXBwLCBhc3luYyB0aXRsZSA9PiB0aGlzLmNyZWF0ZVN5bmNlZFRvZG8odGl0bGUpKS5vcGVuKClcbiAgICB9KTtcblxuICAgIHRoaXMuYWRkQ29tbWFuZCh7XG4gICAgICBpZDogJ3N5bmMtcmVtaW5kZXItc3RhdGUnLFxuICAgICAgbmFtZTogJ1N5bmMgUmVtaW5kZXIgc3RhdGUgbm93JyxcbiAgICAgIGNhbGxiYWNrOiBhc3luYyAoKSA9PiB0aGlzLnN5bmNSZW1pbmRlclN0YXRlKHsgbm90aWZ5OiB0cnVlIH0pXG4gICAgfSk7XG5cbiAgICB0aGlzLmFkZENvbW1hbmQoe1xuICAgICAgaWQ6ICdyZXBhaXItcmVtaW5kZXItc3luYycsXG4gICAgICBuYW1lOiAnUmVwYWlyIFJlbWluZGVyIHN5bmMgbWFwcGluZ3MnLFxuICAgICAgY2FsbGJhY2s6IGFzeW5jICgpID0+IHRoaXMucmVwYWlyUmVtaW5kZXJTeW5jKClcbiAgICB9KTtcblxuICAgIHRoaXMuYWRkQ29tbWFuZCh7XG4gICAgICBpZDogJ2NsZWFudXAtcmVtaW5kZXItc3luYy1tZXRhZGF0YScsXG4gICAgICBuYW1lOiAnQ2xlYW51cCBSZW1pbmRlciBzeW5jIG1ldGFkYXRhIG9ubHknLFxuICAgICAgY2FsbGJhY2s6IGFzeW5jICgpID0+IHRoaXMuY2xlYW51cFJlbWluZGVyU3luY01ldGFkYXRhKHsgZGVsZXRlUmVtaW5kZXJzOiBmYWxzZSB9KVxuICAgIH0pO1xuXG4gICAgdGhpcy5hZGRDb21tYW5kKHtcbiAgICAgIGlkOiAnY2xlYW51cC1yZW1pbmRlci1zeW5jLW1ldGFkYXRhLWFuZC1kZWxldGUtcmVtaW5kZXJzJyxcbiAgICAgIG5hbWU6ICdDbGVhbnVwIFJlbWluZGVyIHN5bmMgbWV0YWRhdGEgYW5kIGRlbGV0ZSBSZW1pbmRlcnMnLFxuICAgICAgY2FsbGJhY2s6IGFzeW5jICgpID0+IHRoaXMuY2xlYW51cFJlbWluZGVyU3luY01ldGFkYXRhKHsgZGVsZXRlUmVtaW5kZXJzOiB0cnVlIH0pXG4gICAgfSk7XG5cbiAgICB0aGlzLmFkZFNldHRpbmdUYWIobmV3IE1lbW9yaWFSZW1pbmRlcnNTZXR0aW5nVGFiKHRoaXMuYXBwLCB0aGlzKSk7XG4gICAgdGhpcy5yZWdpc3RlckludGVydmFsKHdpbmRvdy5zZXRJbnRlcnZhbCgoKSA9PiB2b2lkIHRoaXMuc3luY1JlbWluZGVyU3RhdGUoKSwgdGhpcy5zZXR0aW5ncy5wb2xsSW50ZXJ2YWxNcykpO1xuICB9XG5cbiAgYXN5bmMgbG9hZFNldHRpbmdzKCkge1xuICAgIGNvbnN0IGxvYWRlZCA9IG5vcm1hbGl6ZVNldHRpbmdzKGF3YWl0IHRoaXMubG9hZERhdGEoKSk7XG4gICAgdGhpcy5zZXR0aW5ncyA9IHtcbiAgICAgIC4uLkRFRkFVTFRfU0VUVElOR1MsXG4gICAgICAuLi5sb2FkZWQsXG4gICAgICBwaW5uZWRNZW1vczogbG9hZGVkLnBpbm5lZE1lbW9zID8/IFtdLFxuICAgICAgc3RhcnJlZE1lbW9zOiBsb2FkZWQuc3RhcnJlZE1lbW9zID8/IFtdLFxuICAgICAgc3luY2VkVG9kb3M6IGxvYWRlZC5zeW5jZWRUb2RvcyA/PyBbXSxcbiAgICAgIHRvbWJzdG9uZXM6IGxvYWRlZC50b21ic3RvbmVzID8/IFtdXG4gICAgfTtcbiAgfVxuXG4gIGFzeW5jIHNhdmVTZXR0aW5ncygpIHtcbiAgICBhd2FpdCB0aGlzLnNhdmVEYXRhKHRoaXMuc2V0dGluZ3MpO1xuICB9XG5cbiAgYXN5bmMgYWN0aXZhdGVNZW1vcmlhVmlldygpOiBQcm9taXNlPHZvaWQ+IHtcbiAgICBjb25zdCB7IHdvcmtzcGFjZSB9ID0gdGhpcy5hcHA7XG4gICAgY29uc3Qgcm9vdExlYXZlcyA9IHRoaXMuZ2V0Um9vdExlYXZlcygpO1xuICAgIGNvbnN0IG1vc3RSZWNlbnRSb290TGVhZiA9IHdvcmtzcGFjZS5nZXRNb3N0UmVjZW50TGVhZih3b3Jrc3BhY2Uucm9vdFNwbGl0KTtcbiAgICBjb25zdCBhY3RpdmVSb290TGVhZiA9IG1vc3RSZWNlbnRSb290TGVhZiAmJiByb290TGVhdmVzLmluY2x1ZGVzKG1vc3RSZWNlbnRSb290TGVhZikgPyBtb3N0UmVjZW50Um9vdExlYWYgOiB1bmRlZmluZWQ7XG4gICAgY29uc3Qgcm9vdE1lbW9yaWFMZWF2ZXMgPSB3b3Jrc3BhY2UuZ2V0TGVhdmVzT2ZUeXBlKE1FTU9SSUFfUkVDT05TVFJVQ1RJT05fVklFV19UWVBFKS5maWx0ZXIobGVhZiA9PiByb290TGVhdmVzLmluY2x1ZGVzKGxlYWYpKTtcblxuICAgIGxldCBsZWFmOiBXb3Jrc3BhY2VMZWFmO1xuICAgIGlmIChhY3RpdmVSb290TGVhZiAmJiB0aGlzLmlzTWVtb3JpYUxlYWYoYWN0aXZlUm9vdExlYWYpKSB7XG4gICAgICBsZWFmID0gYWN0aXZlUm9vdExlYWY7XG4gICAgfSBlbHNlIGlmIChhY3RpdmVSb290TGVhZiAmJiB0aGlzLmlzRW1wdHlMZWFmKGFjdGl2ZVJvb3RMZWFmKSkge1xuICAgICAgbGVhZiA9IGFjdGl2ZVJvb3RMZWFmO1xuICAgIH0gZWxzZSB7XG4gICAgICBjb25zdCBzYW1lVGFiR3JvdXBNZW1vcmlhTGVhZiA9IGFjdGl2ZVJvb3RMZWFmXG4gICAgICAgID8gcm9vdE1lbW9yaWFMZWF2ZXMuZmluZChtZW1vcmlhTGVhZiA9PiBtZW1vcmlhTGVhZi5wYXJlbnQgPT09IGFjdGl2ZVJvb3RMZWFmLnBhcmVudClcbiAgICAgICAgOiB1bmRlZmluZWQ7XG4gICAgICBsZWFmID0gc2FtZVRhYkdyb3VwTWVtb3JpYUxlYWYgPz8gd29ya3NwYWNlLmdldExlYWYoJ3RhYicpO1xuICAgIH1cblxuICAgIGZvciAoY29uc3Qgc3RhbGVMZWFmIG9mIHJvb3RNZW1vcmlhTGVhdmVzKSB7XG4gICAgICBpZiAoc3RhbGVMZWFmICE9PSBsZWFmKSBzdGFsZUxlYWYuZGV0YWNoKCk7XG4gICAgfVxuXG4gICAgaWYgKCF0aGlzLmlzTWVtb3JpYUxlYWYobGVhZikpIHtcbiAgICAgIGF3YWl0IGxlYWYuc2V0Vmlld1N0YXRlKHsgdHlwZTogTUVNT1JJQV9SRUNPTlNUUlVDVElPTl9WSUVXX1RZUEUsIGFjdGl2ZTogdHJ1ZSB9KTtcbiAgICB9XG4gICAgYXdhaXQgd29ya3NwYWNlLnJldmVhbExlYWYobGVhZik7XG4gICAgdGhpcy5kZXRhY2hFbXB0eVJvb3RMZWF2ZXNPdXRzaWRlVGFiR3JvdXAobGVhZik7XG4gIH1cblxuICBwcml2YXRlIGdldFJvb3RMZWF2ZXMoKTogV29ya3NwYWNlTGVhZltdIHtcbiAgICBjb25zdCBsZWF2ZXM6IFdvcmtzcGFjZUxlYWZbXSA9IFtdO1xuICAgIHRoaXMuYXBwLndvcmtzcGFjZS5pdGVyYXRlUm9vdExlYXZlcyhsZWFmID0+IGxlYXZlcy5wdXNoKGxlYWYpKTtcbiAgICByZXR1cm4gbGVhdmVzO1xuICB9XG5cbiAgcHJpdmF0ZSBkZXRhY2hFbXB0eVJvb3RMZWF2ZXNPdXRzaWRlVGFiR3JvdXAoYWN0aXZlTGVhZjogV29ya3NwYWNlTGVhZik6IHZvaWQge1xuICAgIGZvciAoY29uc3QgbGVhZiBvZiB0aGlzLmdldFJvb3RMZWF2ZXMoKSkge1xuICAgICAgaWYgKGxlYWYgIT09IGFjdGl2ZUxlYWYgJiYgbGVhZi5wYXJlbnQgIT09IGFjdGl2ZUxlYWYucGFyZW50ICYmIHRoaXMuaXNFbXB0eUxlYWYobGVhZikpIGxlYWYuZGV0YWNoKCk7XG4gICAgfVxuICB9XG5cbiAgcHJpdmF0ZSBpc01lbW9yaWFMZWFmKGxlYWY6IFdvcmtzcGFjZUxlYWYpOiBib29sZWFuIHtcbiAgICByZXR1cm4gbGVhZi5nZXRWaWV3U3RhdGUoKS50eXBlID09PSBNRU1PUklBX1JFQ09OU1RSVUNUSU9OX1ZJRVdfVFlQRTtcbiAgfVxuXG4gIHByaXZhdGUgaXNFbXB0eUxlYWYobGVhZjogV29ya3NwYWNlTGVhZik6IGJvb2xlYW4ge1xuICAgIHJldHVybiBsZWFmLmdldFZpZXdTdGF0ZSgpLnR5cGUgPT09ICdlbXB0eSc7XG4gIH1cblxuICBhc3luYyBjaGVja0NvbXBhbmlvbkhlYWx0aCgpOiBQcm9taXNlPHZvaWQ+IHtcbiAgICBpZiAoIXRoaXMuaXNDb21wYW5pb25Db25maWd1cmVkKCkpIHtcbiAgICAgIG5ldyBOb3RpY2UoJ01lbW9yaWEgUmVtaW5kZXJzIGlzIHVucGFpcmVkLiBTZXQgYSBjb21wYW5pb24gVVJMIGFuZCBwYWlyaW5nIHRva2VuIGZpcnN0LicpO1xuICAgICAgcmV0dXJuO1xuICAgIH1cblxuICAgIHRyeSB7XG4gICAgICBjb25zdCBoZWFsdGggPSBhd2FpdCB0aGlzLmZldGNoQ29tcGFuaW9uSGVhbHRoKCk7XG4gICAgICBpZiAoIWhlYWx0aC5vaykgdGhyb3cgbmV3IEVycm9yKCdDb21wYW5pb24gaGVhbHRoIGNoZWNrIHJlcG9ydGVkIGFuIHVuaGVhbHRoeSBzdGF0ZS4nKTtcbiAgICAgIG5ldyBOb3RpY2UoYENvbXBhbmlvbiByZWFjaGFibGUuIExpc3Q6ICR7aGVhbHRoLmxpc3ROYW1lfTsga25vd24gdG9kb3M6ICR7aGVhbHRoLmtub3duVG9kb3N9OyB0b21ic3RvbmVzOiAke2hlYWx0aC50b21ic3RvbmVzfS5gKTtcbiAgICB9IGNhdGNoIChlcnJvcikge1xuICAgICAgY29uc29sZS5lcnJvcignTWVtb3JpYSBSZW1pbmRlcnMgaGVhbHRoIGNoZWNrIGZhaWxlZCcsIGVycm9yKTtcbiAgICAgIG5ldyBOb3RpY2UoZXJyb3IgaW5zdGFuY2VvZiBFcnJvciA/IGVycm9yLm1lc3NhZ2UgOiAnQ29tcGFuaW9uIGhlYWx0aCBjaGVjayBmYWlsZWQuJyk7XG4gICAgfVxuICB9XG5cbiAgcHJlcGFyZVRvZG9MaW5lc0Zvck5ld01lbW8oY29udGVudDogc3RyaW5nLCBkYXRlOiBzdHJpbmcsIHRpbWU6IHN0cmluZywgZmlsZVBhdGg6IHN0cmluZyk6IHsgcmVhZG9ubHkgY29udGVudDogc3RyaW5nOyByZWFkb25seSB0b2RvczogcmVhZG9ubHkgRW5yb2xsZWRUb2RvTGluZVtdIH0ge1xuICAgIGlmICghdGhpcy5pc1N5bmNSZWFkeSgpKSByZXR1cm4geyBjb250ZW50LCB0b2RvczogW10gfTtcblxuICAgIGNvbnN0IGVucm9sbGVkID0gZW5yb2xsQ2hlY2tib3hUb2RvcyhcbiAgICAgIGNvbnRlbnQsXG4gICAgICAoKSA9PiBgbWVtb3JpYS0ke2NyeXB0by5yYW5kb21VVUlEKCl9YCxcbiAgICAgICgpID0+IG5ldyBEYXRlKCkudG9JU09TdHJpbmcoKVxuICAgICk7XG4gICAgcmV0dXJuIHtcbiAgICAgIGNvbnRlbnQ6IGVucm9sbGVkLmNvbnRlbnQsXG4gICAgICB0b2RvczogZW5yb2xsZWQudG9kb3MubWFwKHRvZG8gPT4gKHsgLi4udG9kbywgZGF0ZSwgdGltZSwgZmlsZVBhdGggfSkpXG4gICAgfTtcbiAgfVxuXG4gIGFzeW5jIHVwc2VydEVucm9sbGVkVG9kb0xpbmVzKHRvZG9zOiByZWFkb25seSBFbnJvbGxlZFRvZG9MaW5lW10pOiBQcm9taXNlPHZvaWQ+IHtcbiAgICBpZiAodG9kb3MubGVuZ3RoID09PSAwIHx8ICF0aGlzLmlzU3luY1JlYWR5KCkpIHJldHVybjtcblxuICAgIHRyeSB7XG4gICAgICBmb3IgKGNvbnN0IHRvZG8gb2YgdG9kb3MpIHtcbiAgICAgICAgYXdhaXQgdGhpcy51cHNlcnRSZW1vdGVSZW1pbmRlcih7IGlkOiB0b2RvLmlkLCB0aXRsZTogdG9kby50aXRsZSwgZGF0ZTogdG9kby5kYXRlLCB0aW1lOiB0b2RvLnRpbWUsIHVwZGF0ZWRBdDogdG9kby51cGRhdGVkQXQsIGNvbXBsZXRlZDogdG9kby5jb21wbGV0ZWQgfSk7XG4gICAgICB9XG4gICAgICBjb25zdCByZWZzID0gdG9kb3MubWFwKHRvZG8gPT4gKHtcbiAgICAgICAgaWQ6IHRvZG8uaWQsXG4gICAgICAgIGZpbGVQYXRoOiB0b2RvLmZpbGVQYXRoLFxuICAgICAgICB0aXRsZTogdG9kby50aXRsZSxcbiAgICAgICAgY29tcGxldGVkOiB0b2RvLmNvbXBsZXRlZCxcbiAgICAgICAgbG9jYWxVcGRhdGVkQXQ6IHRvZG8udXBkYXRlZEF0LFxuICAgICAgICByZW1vdGVVcGRhdGVkQXQ6IHRvZG8udXBkYXRlZEF0XG4gICAgICB9KSk7XG4gICAgICBhd2FpdCB0aGlzLnJlcGxhY2VTeW5jU3RhdGUoWy4uLnRoaXMuc2V0dGluZ3Muc3luY2VkVG9kb3MsIC4uLnJlZnNdLCB0aGlzLnNldHRpbmdzLnRvbWJzdG9uZXMpO1xuICAgICAgbmV3IE5vdGljZShgXHU1REYyXHU1NDBDXHU2QjY1ICR7dG9kb3MubGVuZ3RofSBcdTRFMkFcdTYzRDBcdTkxOTJcdTMwMDJgKTtcbiAgICB9IGNhdGNoIChlcnJvcikge1xuICAgICAgY29uc29sZS53YXJuKCdNZW1vcmlhIFJlbWluZGVycyBlbnJvbGxtZW50IGZhaWxlZCcsIGVycm9yKTtcbiAgICAgIG5ldyBOb3RpY2UoZXJyb3IgaW5zdGFuY2VvZiBFcnJvciA/IGBcdTYzRDBcdTkxOTJcdTU0MENcdTZCNjVcdTU5MzFcdThEMjVcdUZGMENcdTVERjJcdTRGRERcdTVCNThcdTUyMzBcdTY3MkNcdTU3MzBcdTVFNzZcdTVDMDZcdTU3MjhcdTRFMEJcdTZCMjFcdTU0MENcdTZCNjVcdTkxQ0RcdThCRDVcdUZGMUEke2Vycm9yLm1lc3NhZ2V9YCA6ICdcdTYzRDBcdTkxOTJcdTU0MENcdTZCNjVcdTU5MzFcdThEMjVcdUZGMENcdTVERjJcdTRGRERcdTVCNThcdTUyMzBcdTY3MkNcdTU3MzBcdTVFNzZcdTVDMDZcdTU3MjhcdTRFMEJcdTZCMjFcdTU0MENcdTZCNjVcdTkxQ0RcdThCRDVcdTMwMDInKTtcbiAgICB9XG4gIH1cblxuICBhc3luYyBjcmVhdGVTeW5jZWRUb2RvKHRpdGxlOiBzdHJpbmcpIHtcbiAgICBpZiAoIXRoaXMuaXNTeW5jUmVhZHkoKSkge1xuICAgICAgbmV3IE5vdGljZSgnU3luYyBpcyBkaXNhYmxlZCBvciB1bnBhaXJlZC4gRW5hYmxlIHN5bmMgYW5kIGNvbmZpZ3VyZSB0aGUgY29tcGFuaW9uIGJlZm9yZSBjcmVhdGluZyBzeW5jZWQgdG9kb3MuJyk7XG4gICAgICByZXR1cm47XG4gICAgfVxuXG4gICAgY29uc3QgY2xlYW5UaXRsZSA9IHRpdGxlLnRyaW0oKTtcbiAgICBpZiAoIWNsZWFuVGl0bGUpIHtcbiAgICAgIG5ldyBOb3RpY2UoJ1RvZG8gdGl0bGUgaXMgcmVxdWlyZWQuJyk7XG4gICAgICByZXR1cm47XG4gICAgfVxuXG4gICAgY29uc3Qgbm93ID0gbmV3IERhdGUoKTtcbiAgICBjb25zdCBkYXRlID0gZm9ybWF0RGF0ZShub3cpO1xuICAgIGNvbnN0IHRpbWUgPSBmb3JtYXRUaW1lKG5vdyk7XG4gICAgY29uc3QgdXBkYXRlZEF0ID0gbm93LnRvSVNPU3RyaW5nKCk7XG4gICAgY29uc3QgaWQgPSBgbWVtb3JpYS0ke2NyeXB0by5yYW5kb21VVUlEKCl9YDtcbiAgICBjb25zdCB5ZWFyID0gZGF0ZS5zbGljZSgwLCA0KTtcbiAgICBjb25zdCBmaWxlUGF0aCA9IGAke3RoaXMuc2V0dGluZ3MuZm9sZGVyfS8ke3llYXJ9Lm1kYDtcbiAgICBjb25zdCBwYXlsb2FkOiBTeW5jVG9kb1BheWxvYWQgPSB7IGlkLCB0aXRsZTogY2xlYW5UaXRsZSwgZGF0ZSwgdGltZSwgdXBkYXRlZEF0LCBjb21wbGV0ZWQ6IGZhbHNlIH07XG5cbiAgICBhd2FpdCB0aGlzLnVwc2VydFJlbW90ZVJlbWluZGVyKHBheWxvYWQpO1xuICAgIGF3YWl0IHRoaXMuZW5zdXJlRm9sZGVyKHRoaXMuc2V0dGluZ3MuZm9sZGVyKTtcbiAgICBhd2FpdCB0aGlzLmFwcGVuZFRvZG8oZmlsZVBhdGgsIHBheWxvYWQpO1xuICAgIGF3YWl0IHRoaXMudHJhY2tUb2RvKHsgaWQsIGZpbGVQYXRoLCB0aXRsZTogY2xlYW5UaXRsZSwgY29tcGxldGVkOiBmYWxzZSwgbG9jYWxVcGRhdGVkQXQ6IHVwZGF0ZWRBdCwgcmVtb3RlVXBkYXRlZEF0OiB1cGRhdGVkQXQgfSk7XG4gICAgbmV3IE5vdGljZSgnU3luY2VkIHRvZG8gY3JlYXRlZC4nKTtcbiAgfVxuXG4gIGFzeW5jIHN5bmNSZW1pbmRlclN0YXRlKG9wdGlvbnM6IHsgcmVhZG9ubHkgbm90aWZ5PzogYm9vbGVhbiB9ID0ge30pIHtcbiAgICBpZiAoIXRoaXMuaXNTeW5jUmVhZHkoKSkge1xuICAgICAgaWYgKG9wdGlvbnMubm90aWZ5KSBuZXcgTm90aWNlKCdTeW5jIGlzIGRpc2FibGVkIG9yIHVucGFpcmVkLiBOb3RoaW5nIHdhcyBzeW5jZWQuJyk7XG4gICAgICByZXR1cm47XG4gICAgfVxuXG4gICAgbGV0IHJlbW90ZVN0YXRlczogcmVhZG9ubHkgQ29tcGFuaW9uVG9kb1N0YXRlW107XG4gICAgdHJ5IHtcbiAgICAgIHJlbW90ZVN0YXRlcyA9IGF3YWl0IHRoaXMuZmV0Y2hUb2RvU3RhdGVzKCk7XG4gICAgfSBjYXRjaCAoZXJyb3IpIHtcbiAgICAgIGNvbnNvbGUud2FybignTWVtb3JpYSBSZW1pbmRlcnMgc3luYyBmYWlsZWQnLCBlcnJvcik7XG4gICAgICBpZiAob3B0aW9ucy5ub3RpZnkpIG5ldyBOb3RpY2UoZXJyb3IgaW5zdGFuY2VvZiBFcnJvciA/IGVycm9yLm1lc3NhZ2UgOiAnUmVtaW5kZXIgc3luYyBmYWlsZWQuJyk7XG4gICAgICByZXR1cm47XG4gICAgfVxuXG4gICAgY29uc3QgbG9jYWxUb2RvcyA9IGF3YWl0IHRoaXMucmVhZE1hcmtkb3duU3luY2VkVG9kb3MoKTtcbiAgICBjb25zdCBkdXBsaWNhdGVJZHMgPSBmaW5kRHVwbGljYXRlSWRzKGxvY2FsVG9kb3MubWFwKHRvZG8gPT4gdG9kby5pZCkpO1xuICAgIGlmIChkdXBsaWNhdGVJZHMubGVuZ3RoID4gMCkge1xuICAgICAgY29uc3QgbWVzc2FnZSA9IGBEdXBsaWNhdGUgTWVtb3JpYSByZW1pbmRlciBJRHMgZm91bmQ6ICR7ZHVwbGljYXRlSWRzLmpvaW4oJywgJyl9LiBSdW4gY2xlYW51cCBvciByZXBhaXIgYmVmb3JlIHN5bmNpbmcuYDtcbiAgICAgIGNvbnNvbGUud2FybihtZXNzYWdlKTtcbiAgICAgIGlmIChvcHRpb25zLm5vdGlmeSkgbmV3IE5vdGljZShtZXNzYWdlKTtcbiAgICAgIHJldHVybjtcbiAgICB9XG5cbiAgICBjb25zdCBsb2NhbEJ5SWQgPSBuZXcgTWFwKGxvY2FsVG9kb3MubWFwKHRvZG8gPT4gW3RvZG8uaWQsIHRvZG9dKSk7XG4gICAgY29uc3QgcmVtb3RlQnlJZCA9IG5ldyBNYXAocmVtb3RlU3RhdGVzLm1hcChzdGF0ZSA9PiBbc3RhdGUuaWQsIHN0YXRlXSkpO1xuICAgIGNvbnN0IHRyYWNrZWRCeUlkID0gbmV3IE1hcCh0aGlzLnNldHRpbmdzLnN5bmNlZFRvZG9zLm1hcCh0b2RvID0+IFt0b2RvLmlkLCB0b2RvXSkpO1xuICAgIGNvbnN0IHRvbWJzdG9uZUJ5SWQgPSBuZXcgTWFwKHRoaXMuc2V0dGluZ3MudG9tYnN0b25lcy5tYXAodG9tYnN0b25lID0+IFt0b21ic3RvbmUuaWQsIHRvbWJzdG9uZV0pKTtcbiAgICBjb25zdCBuZXh0VHJhY2tlZCA9IG5ldyBNYXAodHJhY2tlZEJ5SWQpO1xuICAgIGNvbnN0IG5leHRUb21ic3RvbmVzID0gbmV3IE1hcCh0b21ic3RvbmVCeUlkKTtcblxuICAgIGZvciAoY29uc3QgdHJhY2tlZCBvZiB0aGlzLnNldHRpbmdzLnN5bmNlZFRvZG9zKSB7XG4gICAgICBpZiAobG9jYWxCeUlkLmhhcyh0cmFja2VkLmlkKSkgY29udGludWU7XG4gICAgICBpZiAobmV4dFRvbWJzdG9uZXMuaGFzKHRyYWNrZWQuaWQpKSB7XG4gICAgICAgIG5leHRUcmFja2VkLmRlbGV0ZSh0cmFja2VkLmlkKTtcbiAgICAgICAgY29udGludWU7XG4gICAgICB9XG5cbiAgICAgIGNvbnN0IGRlbGV0ZWRBdCA9IG5ldyBEYXRlKCkudG9JU09TdHJpbmcoKTtcbiAgICAgIGF3YWl0IHRoaXMuZGVsZXRlUmVtb3RlUmVtaW5kZXIoeyBpZDogdHJhY2tlZC5pZCwgdXBkYXRlZEF0OiBkZWxldGVkQXQgfSk7XG4gICAgICBuZXh0VHJhY2tlZC5kZWxldGUodHJhY2tlZC5pZCk7XG4gICAgICBuZXh0VG9tYnN0b25lcy5zZXQodHJhY2tlZC5pZCwgeyBpZDogdHJhY2tlZC5pZCwgZGVsZXRlZEF0LCBzb3VyY2U6ICdtYXJrZG93bicgfSk7XG4gICAgfVxuXG4gICAgZm9yIChjb25zdCByZW1vdGUgb2YgcmVtb3RlU3RhdGVzKSB7XG4gICAgICBpZiAoIXJlbW90ZS5kZWxldGVkKSBjb250aW51ZTtcbiAgICAgIGNvbnN0IGRlbGV0ZWRBdCA9IHJlbW90ZS5kZWxldGVkQXQgPz8gcmVtb3RlLnVwZGF0ZWRBdDtcbiAgICAgIGNvbnN0IGxvY2FsID0gbG9jYWxCeUlkLmdldChyZW1vdGUuaWQpO1xuICAgICAgaWYgKGxvY2FsKSBhd2FpdCB0aGlzLnJlbW92ZVRvZG9MaW5lKGxvY2FsLmZpbGVQYXRoLCByZW1vdGUuaWQpO1xuICAgICAgbmV4dFRyYWNrZWQuZGVsZXRlKHJlbW90ZS5pZCk7XG4gICAgICBuZXh0VG9tYnN0b25lcy5zZXQocmVtb3RlLmlkLCB7IGlkOiByZW1vdGUuaWQsIGRlbGV0ZWRBdCwgc291cmNlOiAncmVtaW5kZXJzJyB9KTtcbiAgICB9XG5cbiAgICBmb3IgKGNvbnN0IHJlbW90ZSBvZiByZW1vdGVTdGF0ZXMpIHtcbiAgICAgIGlmIChyZW1vdGUuZGVsZXRlZCkgY29udGludWU7XG4gICAgICBpZiAobG9jYWxCeUlkLmhhcyhyZW1vdGUuaWQpKSBjb250aW51ZTtcbiAgICAgIGlmIChuZXh0VHJhY2tlZC5oYXMocmVtb3RlLmlkKSkgY29udGludWU7XG4gICAgICBpZiAobmV4dFRvbWJzdG9uZXMuaGFzKHJlbW90ZS5pZCkpIGNvbnRpbnVlO1xuXG4gICAgICBjb25zdCByZWYgPSBhd2FpdCB0aGlzLmltcG9ydFJlbW90ZVRvZG8ocmVtb3RlKTtcbiAgICAgIG5leHRUcmFja2VkLnNldChyZWYuaWQsIHJlZik7XG4gICAgfVxuXG4gICAgZm9yIChjb25zdCBsb2NhbCBvZiBsb2NhbFRvZG9zKSB7XG4gICAgICBpZiAobmV4dFRvbWJzdG9uZXMuaGFzKGxvY2FsLmlkKSkgY29udGludWU7XG5cbiAgICAgIGNvbnN0IHRyYWNrZWQgPSBuZXh0VHJhY2tlZC5nZXQobG9jYWwuaWQpO1xuICAgICAgY29uc3QgcmVtb3RlID0gcmVtb3RlQnlJZC5nZXQobG9jYWwuaWQpO1xuICAgICAgaWYgKCF0cmFja2VkKSB7XG4gICAgICAgIGNvbnN0IHVwZGF0ZWRBdCA9IGxvY2FsLnVwZGF0ZWRBdCB8fCBuZXcgRGF0ZSgpLnRvSVNPU3RyaW5nKCk7XG4gICAgICAgIGF3YWl0IHRoaXMudXBzZXJ0UmVtb3RlUmVtaW5kZXIoeyAuLi5sb2NhbCwgdXBkYXRlZEF0IH0pO1xuICAgICAgICBhd2FpdCB0aGlzLnVwZGF0ZVRvZG9MaW5lKGxvY2FsLmZpbGVQYXRoLCBsb2NhbC5pZCwgeyB0aXRsZTogbG9jYWwudGl0bGUsIGNvbXBsZXRlZDogbG9jYWwuY29tcGxldGVkLCB1cGRhdGVkQXQgfSk7XG4gICAgICAgIG5leHRUcmFja2VkLnNldChsb2NhbC5pZCwge1xuICAgICAgICAgIGlkOiBsb2NhbC5pZCxcbiAgICAgICAgICBmaWxlUGF0aDogbG9jYWwuZmlsZVBhdGgsXG4gICAgICAgICAgdGl0bGU6IGxvY2FsLnRpdGxlLFxuICAgICAgICAgIGNvbXBsZXRlZDogbG9jYWwuY29tcGxldGVkLFxuICAgICAgICAgIGxvY2FsVXBkYXRlZEF0OiB1cGRhdGVkQXQsXG4gICAgICAgICAgcmVtb3RlVXBkYXRlZEF0OiByZW1vdGU/LnVwZGF0ZWRBdCA/PyB1cGRhdGVkQXRcbiAgICAgICAgfSk7XG4gICAgICAgIGNvbnRpbnVlO1xuICAgICAgfVxuXG4gICAgICBpZiAoIXJlbW90ZSkge1xuICAgICAgICBjb25zdCBkZWxldGVkQXQgPSBuZXcgRGF0ZSgpLnRvSVNPU3RyaW5nKCk7XG4gICAgICAgIGF3YWl0IHRoaXMucmVtb3ZlVG9kb0xpbmUobG9jYWwuZmlsZVBhdGgsIGxvY2FsLmlkKTtcbiAgICAgICAgbmV4dFRyYWNrZWQuZGVsZXRlKGxvY2FsLmlkKTtcbiAgICAgICAgbmV4dFRvbWJzdG9uZXMuc2V0KGxvY2FsLmlkLCB7IGlkOiBsb2NhbC5pZCwgZGVsZXRlZEF0LCBzb3VyY2U6ICdyZW1pbmRlcnMnIH0pO1xuICAgICAgICBjb250aW51ZTtcbiAgICAgIH1cblxuICAgICAgY29uc3QgcmVtb3RlVGl0bGUgPSBzYW5pdGl6ZVRvZG9UaXRsZShyZW1vdGUudGl0bGUpO1xuICAgICAgY29uc3QgbG9jYWxDaGFuZ2VkID0gbG9jYWwudGl0bGUgIT09IHRyYWNrZWQudGl0bGUgfHwgbG9jYWwuY29tcGxldGVkICE9PSB0cmFja2VkLmNvbXBsZXRlZDtcbiAgICAgIGNvbnN0IHJlbW90ZUNoYW5nZWQgPSByZW1vdGVUaXRsZSAhPT0gdHJhY2tlZC50aXRsZSB8fCByZW1vdGUuY29tcGxldGVkICE9PSB0cmFja2VkLmNvbXBsZXRlZCB8fCByZW1vdGUudXBkYXRlZEF0ICE9PSB0cmFja2VkLnJlbW90ZVVwZGF0ZWRBdDtcblxuICAgICAgaWYgKGxvY2FsQ2hhbmdlZCkge1xuICAgICAgICBjb25zdCB1cGRhdGVkQXQgPSBuZXcgRGF0ZSgpLnRvSVNPU3RyaW5nKCk7XG4gICAgICAgIGF3YWl0IHRoaXMudXBzZXJ0UmVtb3RlUmVtaW5kZXIoeyAuLi5sb2NhbCwgdXBkYXRlZEF0IH0pO1xuICAgICAgICBhd2FpdCB0aGlzLnVwZGF0ZVRvZG9MaW5lKGxvY2FsLmZpbGVQYXRoLCBsb2NhbC5pZCwgeyB0aXRsZTogbG9jYWwudGl0bGUsIGNvbXBsZXRlZDogbG9jYWwuY29tcGxldGVkLCB1cGRhdGVkQXQgfSk7XG4gICAgICAgIG5leHRUcmFja2VkLnNldChsb2NhbC5pZCwge1xuICAgICAgICAgIGlkOiBsb2NhbC5pZCxcbiAgICAgICAgICBmaWxlUGF0aDogbG9jYWwuZmlsZVBhdGgsXG4gICAgICAgICAgdGl0bGU6IGxvY2FsLnRpdGxlLFxuICAgICAgICAgIGNvbXBsZXRlZDogbG9jYWwuY29tcGxldGVkLFxuICAgICAgICAgIGxvY2FsVXBkYXRlZEF0OiB1cGRhdGVkQXQsXG4gICAgICAgICAgcmVtb3RlVXBkYXRlZEF0OiB1cGRhdGVkQXRcbiAgICAgICAgfSk7XG4gICAgICAgIGNvbnRpbnVlO1xuICAgICAgfVxuXG4gICAgICBpZiAocmVtb3RlQ2hhbmdlZCAmJiBjb21wYXJlSXNvKHJlbW90ZS51cGRhdGVkQXQsIHRyYWNrZWQucmVtb3RlVXBkYXRlZEF0KSA+PSAwKSB7XG4gICAgICAgIGF3YWl0IHRoaXMudXBkYXRlVG9kb0xpbmUobG9jYWwuZmlsZVBhdGgsIGxvY2FsLmlkLCB7IHRpdGxlOiByZW1vdGVUaXRsZSwgY29tcGxldGVkOiByZW1vdGUuY29tcGxldGVkLCB1cGRhdGVkQXQ6IHJlbW90ZS51cGRhdGVkQXQgfSk7XG4gICAgICAgIG5leHRUcmFja2VkLnNldChsb2NhbC5pZCwge1xuICAgICAgICAgIGlkOiBsb2NhbC5pZCxcbiAgICAgICAgICBmaWxlUGF0aDogbG9jYWwuZmlsZVBhdGgsXG4gICAgICAgICAgdGl0bGU6IHJlbW90ZVRpdGxlLFxuICAgICAgICAgIGNvbXBsZXRlZDogcmVtb3RlLmNvbXBsZXRlZCxcbiAgICAgICAgICBsb2NhbFVwZGF0ZWRBdDogcmVtb3RlLnVwZGF0ZWRBdCxcbiAgICAgICAgICByZW1vdGVVcGRhdGVkQXQ6IHJlbW90ZS51cGRhdGVkQXRcbiAgICAgICAgfSk7XG4gICAgICB9XG4gICAgfVxuXG4gICAgYXdhaXQgdGhpcy5yZXBsYWNlU3luY1N0YXRlKFsuLi5uZXh0VHJhY2tlZC52YWx1ZXMoKV0sIFsuLi5uZXh0VG9tYnN0b25lcy52YWx1ZXMoKV0pO1xuICAgIGlmIChvcHRpb25zLm5vdGlmeSkgbmV3IE5vdGljZSgnUmVtaW5kZXIgc3luYyBjb21wbGV0ZS4nKTtcbiAgfVxuXG4gIGFzeW5jIHJlcGFpclJlbWluZGVyU3luYygpIHtcbiAgICBpZiAoIXRoaXMuaXNTeW5jUmVhZHkoKSkge1xuICAgICAgbmV3IE5vdGljZSgnU3luYyBpcyBkaXNhYmxlZCBvciB1bnBhaXJlZC4gTm90aGluZyB3YXMgcmVwYWlyZWQuJyk7XG4gICAgICByZXR1cm47XG4gICAgfVxuXG4gICAgdHJ5IHtcbiAgICAgIGF3YWl0IHRoaXMuZmV0Y2hKc29uKCcvcmVwYWlyJywgeyBtZXRob2Q6ICdQT1NUJywgYm9keTogJ3t9JyB9KTtcbiAgICAgIGF3YWl0IHRoaXMuc3luY1JlbWluZGVyU3RhdGUoeyBub3RpZnk6IHRydWUgfSk7XG4gICAgfSBjYXRjaCAoZXJyb3IpIHtcbiAgICAgIGNvbnNvbGUuZXJyb3IoJ01lbW9yaWEgUmVtaW5kZXJzIHJlcGFpciBmYWlsZWQnLCBlcnJvcik7XG4gICAgICBuZXcgTm90aWNlKGVycm9yIGluc3RhbmNlb2YgRXJyb3IgPyBlcnJvci5tZXNzYWdlIDogJ1JlbWluZGVyIHJlcGFpciBmYWlsZWQuJyk7XG4gICAgfVxuICB9XG5cbiAgYXN5bmMgY2xlYW51cFJlbWluZGVyU3luY01ldGFkYXRhKG9wdGlvbnM6IHsgcmVhZG9ubHkgZGVsZXRlUmVtaW5kZXJzOiBib29sZWFuIH0pIHtcbiAgICBpZiAob3B0aW9ucy5kZWxldGVSZW1pbmRlcnMgJiYgIXRoaXMuaXNDb21wYW5pb25Db25maWd1cmVkKCkpIHtcbiAgICAgIG5ldyBOb3RpY2UoJ1BhaXIgdGhlIGNvbXBhbmlvbiBiZWZvcmUgY2hvb3NpbmcgY2xlYW51cCB3aXRoIFJlbWluZGVycyBkZWxldGlvbi4nKTtcbiAgICAgIHJldHVybjtcbiAgICB9XG5cbiAgICBjb25zdCBkZWxldGVkQXQgPSBuZXcgRGF0ZSgpLnRvSVNPU3RyaW5nKCk7XG4gICAgdHJ5IHtcbiAgICAgIGlmIChvcHRpb25zLmRlbGV0ZVJlbWluZGVycykge1xuICAgICAgICBjb25zdCBsb2NhbFRvZG9zID0gYXdhaXQgdGhpcy5yZWFkTWFya2Rvd25TeW5jZWRUb2RvcygpO1xuICAgICAgICBjb25zdCBpZHMgPSBuZXcgU2V0KFsuLi50aGlzLnNldHRpbmdzLnN5bmNlZFRvZG9zLm1hcCh0b2RvID0+IHRvZG8uaWQpLCAuLi5sb2NhbFRvZG9zLm1hcCh0b2RvID0+IHRvZG8uaWQpXSk7XG4gICAgICAgIGZvciAoY29uc3QgaWQgb2YgaWRzKSB7XG4gICAgICAgICAgYXdhaXQgdGhpcy5kZWxldGVSZW1vdGVSZW1pbmRlcih7IGlkLCB1cGRhdGVkQXQ6IGRlbGV0ZWRBdCB9KTtcbiAgICAgICAgfVxuICAgICAgfVxuXG4gICAgICBhd2FpdCB0aGlzLnN0cmlwTWV0YWRhdGFGcm9tU3luY2VkRmlsZXMoKTtcbiAgICAgIGF3YWl0IHRoaXMucmVwbGFjZVN5bmNTdGF0ZShbXSwgW10pO1xuICAgICAgbmV3IE5vdGljZShvcHRpb25zLmRlbGV0ZVJlbWluZGVycyA/ICdTeW5jIG1ldGFkYXRhIGNsZWFuZWQgdXAgYW5kIG1hcHBlZCBSZW1pbmRlcnMgZGVsZXRlZC4nIDogJ1N5bmMgbWV0YWRhdGEgY2xlYW5lZCB1cC4gUmVtaW5kZXJzIHdlcmUgbGVmdCB1bmNoYW5nZWQuJyk7XG4gICAgfSBjYXRjaCAoZXJyb3IpIHtcbiAgICAgIGNvbnNvbGUuZXJyb3IoJ01lbW9yaWEgUmVtaW5kZXJzIGNsZWFudXAgZmFpbGVkJywgZXJyb3IpO1xuICAgICAgbmV3IE5vdGljZShlcnJvciBpbnN0YW5jZW9mIEVycm9yID8gZXJyb3IubWVzc2FnZSA6ICdSZW1pbmRlciBjbGVhbnVwIGZhaWxlZC4nKTtcbiAgICB9XG4gIH1cblxuICBwcml2YXRlIGlzQ29tcGFuaW9uQ29uZmlndXJlZCgpOiBib29sZWFuIHtcbiAgICByZXR1cm4gdGhpcy5zZXR0aW5ncy5jb21wYW5pb25VcmwudHJpbSgpLmxlbmd0aCA+IDAgJiYgdGhpcy5zZXR0aW5ncy5wYWlyaW5nVG9rZW4udHJpbSgpLmxlbmd0aCA+IDA7XG4gIH1cblxuICBwcml2YXRlIGlzU3luY1JlYWR5KCk6IGJvb2xlYW4ge1xuICAgIHJldHVybiB0aGlzLnNldHRpbmdzLnN5bmNFbmFibGVkICYmIHRoaXMuaXNDb21wYW5pb25Db25maWd1cmVkKCk7XG4gIH1cblxuICBwcml2YXRlIGFzeW5jIHVwc2VydFJlbW90ZVJlbWluZGVyKHBheWxvYWQ6IFN5bmNUb2RvUGF5bG9hZCkge1xuICAgIGNvbnN0IHZhbHVlID0gYXdhaXQgdGhpcy5mZXRjaEpzb24oJy90b2RvcycsIHsgbWV0aG9kOiAnUE9TVCcsIGJvZHk6IEpTT04uc3RyaW5naWZ5KHBheWxvYWQpIH0pO1xuICAgIGlmICghaXNDb21wYW5pb25Ub2RvU3RhdGUodmFsdWUpKSB0aHJvdyBuZXcgRXJyb3IoJ0NvbXBhbmlvbiByZXR1cm5lZCBhbiBpbnZhbGlkIHRvZG8gcmVzcG9uc2UuJyk7XG4gIH1cblxuICBwcml2YXRlIGFzeW5jIGRlbGV0ZVJlbW90ZVJlbWluZGVyKHBheWxvYWQ6IERlbGV0ZVRvZG9QYXlsb2FkKSB7XG4gICAgY29uc3QgdmFsdWUgPSBhd2FpdCB0aGlzLmZldGNoSnNvbignL3RvZG9zL2RlbGV0ZScsIHsgbWV0aG9kOiAnUE9TVCcsIGJvZHk6IEpTT04uc3RyaW5naWZ5KHBheWxvYWQpIH0pO1xuICAgIGlmICghaXNDb21wYW5pb25Ub2RvU3RhdGUodmFsdWUpKSB0aHJvdyBuZXcgRXJyb3IoJ0NvbXBhbmlvbiByZXR1cm5lZCBhbiBpbnZhbGlkIGRlbGV0ZSByZXNwb25zZS4nKTtcbiAgfVxuXG4gIHByaXZhdGUgYXN5bmMgZmV0Y2hDb21wYW5pb25IZWFsdGgoKTogUHJvbWlzZTxDb21wYW5pb25IZWFsdGg+IHtcbiAgICBjb25zdCB2YWx1ZSA9IGF3YWl0IHRoaXMuZmV0Y2hKc29uKCcvaGVhbHRoJyk7XG4gICAgaWYgKCFpc0NvbXBhbmlvbkhlYWx0aCh2YWx1ZSkpIHRocm93IG5ldyBFcnJvcignQ29tcGFuaW9uIHJldHVybmVkIGFuIGludmFsaWQgaGVhbHRoIHJlc3BvbnNlLicpO1xuICAgIHJldHVybiB2YWx1ZTtcbiAgfVxuXG4gIHByaXZhdGUgYXN5bmMgZmV0Y2hUb2RvU3RhdGVzKCk6IFByb21pc2U8cmVhZG9ubHkgQ29tcGFuaW9uVG9kb1N0YXRlW10+IHtcbiAgICBjb25zdCB2YWx1ZSA9IGF3YWl0IHRoaXMuZmV0Y2hKc29uKCcvdG9kb3MnKTtcbiAgICBpZiAoIUFycmF5LmlzQXJyYXkodmFsdWUpIHx8ICF2YWx1ZS5ldmVyeShpc0NvbXBhbmlvblRvZG9TdGF0ZSkpIHRocm93IG5ldyBFcnJvcignQ29tcGFuaW9uIHJldHVybmVkIGFuIGludmFsaWQgdG9kbyBsaXN0LicpO1xuICAgIHJldHVybiB2YWx1ZTtcbiAgfVxuXG4gIHByaXZhdGUgYXN5bmMgZmV0Y2hKc29uKHBhdGg6IHN0cmluZywgaW5pdDogUmVxdWVzdEluaXQgPSB7fSk6IFByb21pc2U8dW5rbm93bj4ge1xuICAgIGNvbnN0IHJlc3BvbnNlID0gYXdhaXQgZmV0Y2goYCR7dGhpcy5zZXR0aW5ncy5jb21wYW5pb25Vcmx9JHtwYXRofWAsIHtcbiAgICAgIC4uLmluaXQsXG4gICAgICBoZWFkZXJzOiB7XG4gICAgICAgICdDb250ZW50LVR5cGUnOiAnYXBwbGljYXRpb24vanNvbicsXG4gICAgICAgICdYLU1lbW9yaWEtVG9rZW4nOiB0aGlzLnNldHRpbmdzLnBhaXJpbmdUb2tlblxuICAgICAgfVxuICAgIH0pO1xuXG4gICAgaWYgKCFyZXNwb25zZS5vaykge1xuICAgICAgY29uc3QgZXJyb3JUZXh0ID0gYXdhaXQgcmVzcG9uc2UudGV4dCgpO1xuICAgICAgY29uc3QgZGV0YWlsID0gZXJyb3JUZXh0LnRyaW0oKSB8fCByZXNwb25zZS5zdGF0dXNUZXh0IHx8ICdObyByZXNwb25zZSBib2R5JztcbiAgICAgIHRocm93IG5ldyBFcnJvcihgQ29tcGFuaW9uIHJlcXVlc3QgZmFpbGVkOiAke3Jlc3BvbnNlLnN0YXR1c30gJHtkZXRhaWx9YCk7XG4gICAgfVxuXG4gICAgY29uc3QganNvbjogdW5rbm93biA9IGF3YWl0IHJlc3BvbnNlLmpzb24oKTtcbiAgICByZXR1cm4ganNvbjtcbiAgfVxuXG4gIHByaXZhdGUgYXN5bmMgZW5zdXJlRm9sZGVyKGZvbGRlcjogc3RyaW5nKSB7XG4gICAgY29uc3QgcGFydHMgPSBmb2xkZXIuc3BsaXQoJy8nKS5maWx0ZXIoQm9vbGVhbik7XG4gICAgbGV0IGN1cnJlbnQgPSAnJztcbiAgICBmb3IgKGNvbnN0IHBhcnQgb2YgcGFydHMpIHtcbiAgICAgIGN1cnJlbnQgPSBjdXJyZW50ID8gYCR7Y3VycmVudH0vJHtwYXJ0fWAgOiBwYXJ0O1xuICAgICAgaWYgKCF0aGlzLmFwcC52YXVsdC5nZXRBYnN0cmFjdEZpbGVCeVBhdGgoY3VycmVudCkpIGF3YWl0IHRoaXMuYXBwLnZhdWx0LmNyZWF0ZUZvbGRlcihjdXJyZW50KTtcbiAgICB9XG4gIH1cblxuICBwcml2YXRlIGFzeW5jIGFwcGVuZFRvZG8oZmlsZVBhdGg6IHN0cmluZywgdG9kbzogU3luY1RvZG9QYXlsb2FkKSB7XG4gICAgY29uc3QgZmlsZSA9IHRoaXMuYXBwLnZhdWx0LmdldEFic3RyYWN0RmlsZUJ5UGF0aChmaWxlUGF0aCk7XG5cbiAgICBpZiAoZmlsZSBpbnN0YW5jZW9mIFRGaWxlKSB7XG4gICAgICBhd2FpdCB0aGlzLmFwcC52YXVsdC5wcm9jZXNzKGZpbGUsIHRleHQgPT4gYXBwZW5kTWVtb1RvWWVhcih0ZXh0LCB0b2RvLmRhdGUsIHRvZG8udGltZSwgZm9ybWF0VG9kb0xpbmUodG9kby50aXRsZSwgdG9kby5jb21wbGV0ZWQsIHRvZG8uaWQsIHRvZG8udXBkYXRlZEF0KSkpO1xuICAgICAgcmV0dXJuO1xuICAgIH1cblxuICAgIGNvbnN0IHRleHQgPSBjcmVhdGVZZWFyTWFya2Rvd24odG9kby5kYXRlLCB0b2RvLnRpbWUsIGZvcm1hdFRvZG9MaW5lKHRvZG8udGl0bGUsIHRvZG8uY29tcGxldGVkLCB0b2RvLmlkLCB0b2RvLnVwZGF0ZWRBdCkpO1xuICAgIGF3YWl0IHRoaXMuYXBwLnZhdWx0LmNyZWF0ZShmaWxlUGF0aCwgdGV4dCk7XG4gIH1cblxuICBwcml2YXRlIGFzeW5jIGltcG9ydFJlbW90ZVRvZG8ocmVtb3RlOiBDb21wYW5pb25Ub2RvU3RhdGUpOiBQcm9taXNlPFN5bmNlZFRvZG9SZWY+IHtcbiAgICBjb25zdCBwbGFjZW1lbnQgPSBwaWNrSW5ib3VuZFBsYWNlbWVudChyZW1vdGUuZHVlRGF0ZSwgcmVtb3RlLmNyZWF0aW9uRGF0ZSwgbmV3IERhdGUoKSk7XG4gICAgY29uc3QgdGl0bGUgPSBzYW5pdGl6ZVRvZG9UaXRsZShyZW1vdGUudGl0bGUpO1xuICAgIGNvbnN0IHllYXIgPSBwbGFjZW1lbnQuZGF0ZS5zbGljZSgwLCA0KTtcbiAgICBjb25zdCBmaWxlUGF0aCA9IGAke3RoaXMuc2V0dGluZ3MuZm9sZGVyfS8ke3llYXJ9Lm1kYDtcblxuICAgIGF3YWl0IHRoaXMuZW5zdXJlRm9sZGVyKHRoaXMuc2V0dGluZ3MuZm9sZGVyKTtcbiAgICBhd2FpdCB0aGlzLmFwcGVuZFRvZG8oZmlsZVBhdGgsIHtcbiAgICAgIGlkOiByZW1vdGUuaWQsXG4gICAgICB0aXRsZSxcbiAgICAgIGRhdGU6IHBsYWNlbWVudC5kYXRlLFxuICAgICAgdGltZTogcGxhY2VtZW50LnRpbWUsXG4gICAgICB1cGRhdGVkQXQ6IHJlbW90ZS51cGRhdGVkQXQsXG4gICAgICBjb21wbGV0ZWQ6IHJlbW90ZS5jb21wbGV0ZWRcbiAgICB9KTtcblxuICAgIHJldHVybiB7XG4gICAgICBpZDogcmVtb3RlLmlkLFxuICAgICAgZmlsZVBhdGgsXG4gICAgICB0aXRsZSxcbiAgICAgIGNvbXBsZXRlZDogcmVtb3RlLmNvbXBsZXRlZCxcbiAgICAgIGxvY2FsVXBkYXRlZEF0OiByZW1vdGUudXBkYXRlZEF0LFxuICAgICAgcmVtb3RlVXBkYXRlZEF0OiByZW1vdGUudXBkYXRlZEF0XG4gICAgfTtcbiAgfVxuXG4gIHByaXZhdGUgYXN5bmMgcmVhZE1hcmtkb3duU3luY2VkVG9kb3MoKTogUHJvbWlzZTxyZWFkb25seSBNYXJrZG93blN5bmNlZFRvZG9bXT4ge1xuICAgIGNvbnN0IGZvbGRlciA9IHRoaXMuYXBwLnZhdWx0LmdldEFic3RyYWN0RmlsZUJ5UGF0aCh0aGlzLnNldHRpbmdzLmZvbGRlcik7XG4gICAgaWYgKCEoZm9sZGVyIGluc3RhbmNlb2YgVEZvbGRlcikpIHJldHVybiBbXTtcblxuICAgIGNvbnN0IGZpbGVzID0gdGhpcy5hcHAudmF1bHQuZ2V0TWFya2Rvd25GaWxlcygpLmZpbHRlcihmaWxlID0+IGZpbGUucGF0aC5zdGFydHNXaXRoKGAke2ZvbGRlci5wYXRofS9gKSAmJiAvXlxcZHs0fVxcLm1kJC8udGVzdChmaWxlLm5hbWUpKTtcbiAgICBjb25zdCB0b2RvczogTWFya2Rvd25TeW5jZWRUb2RvW10gPSBbXTtcbiAgICBmb3IgKGNvbnN0IGZpbGUgb2YgZmlsZXMpIHtcbiAgICAgIGNvbnN0IHRleHQgPSBhd2FpdCB0aGlzLmFwcC52YXVsdC5yZWFkKGZpbGUpO1xuICAgICAgdG9kb3MucHVzaCguLi5wYXJzZVN5bmNlZFRvZG9zKHRleHQsIGZpbGUucGF0aCkpO1xuICAgIH1cbiAgICByZXR1cm4gdG9kb3M7XG4gIH1cblxuICBwcml2YXRlIGFzeW5jIHVwZGF0ZVRvZG9MaW5lKGZpbGVQYXRoOiBzdHJpbmcsIGlkOiBzdHJpbmcsIHBhdGNoOiB7IHJlYWRvbmx5IHRpdGxlOiBzdHJpbmc7IHJlYWRvbmx5IGNvbXBsZXRlZDogYm9vbGVhbjsgcmVhZG9ubHkgdXBkYXRlZEF0OiBzdHJpbmcgfSkge1xuICAgIGNvbnN0IGZpbGUgPSB0aGlzLmFwcC52YXVsdC5nZXRBYnN0cmFjdEZpbGVCeVBhdGgoZmlsZVBhdGgpO1xuICAgIGlmICghKGZpbGUgaW5zdGFuY2VvZiBURmlsZSkpIHJldHVybjtcblxuICAgIGF3YWl0IHRoaXMuYXBwLnZhdWx0LnByb2Nlc3MoZmlsZSwgdGV4dCA9PiByZXBsYWNlU3luY2VkVG9kb0xpbmUodGV4dCwgaWQsIHBhdGNoKSk7XG4gIH1cblxuICBwcml2YXRlIGFzeW5jIHJlbW92ZVRvZG9MaW5lKGZpbGVQYXRoOiBzdHJpbmcsIGlkOiBzdHJpbmcpIHtcbiAgICBjb25zdCBmaWxlID0gdGhpcy5hcHAudmF1bHQuZ2V0QWJzdHJhY3RGaWxlQnlQYXRoKGZpbGVQYXRoKTtcbiAgICBpZiAoIShmaWxlIGluc3RhbmNlb2YgVEZpbGUpKSByZXR1cm47XG5cbiAgICBhd2FpdCB0aGlzLmFwcC52YXVsdC5wcm9jZXNzKGZpbGUsIHRleHQgPT4gcmVtb3ZlU3luY2VkVG9kb0xpbmUodGV4dCwgaWQpKTtcbiAgfVxuXG4gIHByaXZhdGUgYXN5bmMgc3RyaXBNZXRhZGF0YUZyb21TeW5jZWRGaWxlcygpIHtcbiAgICBjb25zdCBmaWxlUGF0aHMgPSBuZXcgU2V0KHRoaXMuc2V0dGluZ3Muc3luY2VkVG9kb3MubWFwKHRvZG8gPT4gdG9kby5maWxlUGF0aCkpO1xuICAgIGNvbnN0IGZvbGRlciA9IHRoaXMuYXBwLnZhdWx0LmdldEFic3RyYWN0RmlsZUJ5UGF0aCh0aGlzLnNldHRpbmdzLmZvbGRlcik7XG4gICAgaWYgKGZvbGRlciBpbnN0YW5jZW9mIFRGb2xkZXIpIHtcbiAgICAgIGZvciAoY29uc3QgZmlsZSBvZiB0aGlzLmFwcC52YXVsdC5nZXRNYXJrZG93bkZpbGVzKCkpIHtcbiAgICAgICAgaWYgKGZpbGUucGF0aC5zdGFydHNXaXRoKGAke2ZvbGRlci5wYXRofS9gKSAmJiAvXlxcZHs0fVxcLm1kJC8udGVzdChmaWxlLm5hbWUpKSBmaWxlUGF0aHMuYWRkKGZpbGUucGF0aCk7XG4gICAgICB9XG4gICAgfVxuXG4gICAgZm9yIChjb25zdCBmaWxlUGF0aCBvZiBmaWxlUGF0aHMpIHtcbiAgICAgIGNvbnN0IGZpbGUgPSB0aGlzLmFwcC52YXVsdC5nZXRBYnN0cmFjdEZpbGVCeVBhdGgoZmlsZVBhdGgpO1xuICAgICAgaWYgKCEoZmlsZSBpbnN0YW5jZW9mIFRGaWxlKSkgY29udGludWU7XG5cbiAgICAgIGF3YWl0IHRoaXMuYXBwLnZhdWx0LnByb2Nlc3MoZmlsZSwgdGV4dCA9PiBzdHJpcFN5bmNlZFRvZG9NZXRhZGF0YSh0ZXh0KSk7XG4gICAgfVxuICB9XG5cbiAgcHJpdmF0ZSBhc3luYyB0cmFja1RvZG8odG9kbzogU3luY2VkVG9kb1JlZikge1xuICAgIGlmICh0aGlzLnNldHRpbmdzLnN5bmNlZFRvZG9zLnNvbWUoZXhpc3RpbmcgPT4gZXhpc3RpbmcuaWQgPT09IHRvZG8uaWQpKSByZXR1cm47XG4gICAgYXdhaXQgdGhpcy5yZXBsYWNlU3luY1N0YXRlKFsuLi50aGlzLnNldHRpbmdzLnN5bmNlZFRvZG9zLCB0b2RvXSwgdGhpcy5zZXR0aW5ncy50b21ic3RvbmVzKTtcbiAgfVxuXG4gIHByaXZhdGUgYXN5bmMgcmVwbGFjZVN5bmNTdGF0ZShzeW5jZWRUb2RvczogcmVhZG9ubHkgU3luY2VkVG9kb1JlZltdLCB0b21ic3RvbmVzOiByZWFkb25seSBUb21ic3RvbmVSZWZbXSkge1xuICAgIHRoaXMuc2V0dGluZ3MgPSB7IC4uLnRoaXMuc2V0dGluZ3MsIHN5bmNlZFRvZG9zLCB0b21ic3RvbmVzIH07XG4gICAgYXdhaXQgdGhpcy5zYXZlU2V0dGluZ3MoKTtcbiAgfVxufVxuXG5jbGFzcyBDcmVhdGVUb2RvTW9kYWwgZXh0ZW5kcyBNb2RhbCB7XG4gIHByaXZhdGUgdGl0bGUgPSAnJztcbiAgcHJpdmF0ZSBpbnB1dEVsPzogSFRNTElucHV0RWxlbWVudDtcbiAgcHJpdmF0ZSByZWFkb25seSBoYW5kbGVJbnB1dCA9ICgpID0+IHtcbiAgICBpZiAodGhpcy5pbnB1dEVsKSB0aGlzLnRpdGxlID0gdGhpcy5pbnB1dEVsLnZhbHVlO1xuICB9O1xuICBwcml2YXRlIHJlYWRvbmx5IGhhbmRsZUtleWRvd24gPSAoZXZlbnQ6IEtleWJvYXJkRXZlbnQpID0+IHtcbiAgICBpZiAoZXZlbnQua2V5ID09PSAnRW50ZXInICYmIHRoaXMuc3RhdHVzRWwpIHZvaWQgdGhpcy5zdWJtaXQodGhpcy5zdGF0dXNFbCk7XG4gIH07XG4gIHByaXZhdGUgc3RhdHVzRWw/OiBIVE1MRWxlbWVudDtcbiAgcHJpdmF0ZSByZWFkb25seSBjbGVhbnVwQ2FsbGJhY2tzOiBBcnJheTwoKSA9PiB2b2lkPiA9IFtdO1xuXG4gIGNvbnN0cnVjdG9yKGFwcDogQXBwLCBwcml2YXRlIHJlYWRvbmx5IG9uU3VibWl0OiAodGl0bGU6IHN0cmluZykgPT4gUHJvbWlzZTx2b2lkPikge1xuICAgIHN1cGVyKGFwcCk7XG4gIH1cblxuICBvbk9wZW4oKSB7XG4gICAgdGhpcy50aXRsZUVsLnNldFRleHQoJ0NyZWF0ZSBzeW5jZWQgUmVtaW5kZXIgdG9kbycpO1xuICAgIGNvbnN0IHJvb3QgPSB0aGlzLmNvbnRlbnRFbC5jcmVhdGVEaXYoeyBjbHM6ICdtZW1vcmlhLXJlbWluZGVycy1tb2RhbCcgfSk7XG4gICAgY29uc3QgaW5wdXQgPSByb290LmNyZWF0ZUVsKCdpbnB1dCcsIHsgdHlwZTogJ3RleHQnLCBwbGFjZWhvbGRlcjogJ1RvZG8gdGl0bGUnIH0pO1xuICAgIGNvbnN0IHN0YXR1cyA9IHJvb3QuY3JlYXRlRGl2KHsgY2xzOiAnbWVtb3JpYS1yZW1pbmRlcnMtc3RhdHVzJywgdGV4dDogJ1JlcXVpcmVzIHN5bmMgdG8gYmUgZW5hYmxlZCBhbmQgcGFpcmVkIGluIHNldHRpbmdzLicgfSk7XG5cbiAgICB0aGlzLmlucHV0RWwgPSBpbnB1dDtcbiAgICB0aGlzLnN0YXR1c0VsID0gc3RhdHVzO1xuICAgIHRoaXMubGlzdGVuKGlucHV0LCAnaW5wdXQnLCB0aGlzLmhhbmRsZUlucHV0KTtcbiAgICB0aGlzLmxpc3RlbihpbnB1dCwgJ2tleWRvd24nLCB0aGlzLmhhbmRsZUtleWRvd24pO1xuXG4gICAgbmV3IFNldHRpbmcocm9vdCkuYWRkQnV0dG9uKGJ1dHRvbiA9PiBidXR0b24uc2V0QnV0dG9uVGV4dCgnQ3JlYXRlJykuc2V0Q3RhKCkub25DbGljaygoKSA9PiB2b2lkIHRoaXMuc3VibWl0KHN0YXR1cykpKTtcbiAgICBpbnB1dC5mb2N1cygpO1xuICB9XG5cbiAgb25DbG9zZSgpIHtcbiAgICB3aGlsZSAodGhpcy5jbGVhbnVwQ2FsbGJhY2tzLmxlbmd0aCA+IDApIHRoaXMuY2xlYW51cENhbGxiYWNrcy5wb3AoKT8uKCk7XG4gICAgdGhpcy5pbnB1dEVsID0gdW5kZWZpbmVkO1xuICAgIHRoaXMuc3RhdHVzRWwgPSB1bmRlZmluZWQ7XG4gICAgdGhpcy5jb250ZW50RWwuZW1wdHkoKTtcbiAgfVxuXG4gIHByaXZhdGUgbGlzdGVuPEsgZXh0ZW5kcyBrZXlvZiBIVE1MRWxlbWVudEV2ZW50TWFwPihlbGVtZW50OiBIVE1MRWxlbWVudCwgdHlwZTogSywgbGlzdGVuZXI6IChldmVudDogSFRNTEVsZW1lbnRFdmVudE1hcFtLXSkgPT4gdm9pZCkge1xuICAgIGVsZW1lbnQuYWRkRXZlbnRMaXN0ZW5lcih0eXBlLCBsaXN0ZW5lciBhcyBFdmVudExpc3RlbmVyKTtcbiAgICB0aGlzLmNsZWFudXBDYWxsYmFja3MucHVzaCgoKSA9PiBlbGVtZW50LnJlbW92ZUV2ZW50TGlzdGVuZXIodHlwZSwgbGlzdGVuZXIgYXMgRXZlbnRMaXN0ZW5lcikpO1xuICB9XG5cbiAgcHJpdmF0ZSBhc3luYyBzdWJtaXQoc3RhdHVzOiBIVE1MRWxlbWVudCkge1xuICAgIHN0YXR1cy5zZXRUZXh0KCdDcmVhdGluZy4uLicpO1xuICAgIHRyeSB7XG4gICAgICBhd2FpdCB0aGlzLm9uU3VibWl0KHRoaXMudGl0bGUpO1xuICAgICAgdGhpcy5jbG9zZSgpO1xuICAgIH0gY2F0Y2ggKGVycm9yKSB7XG4gICAgICBjb25zb2xlLmVycm9yKGVycm9yKTtcbiAgICAgIHN0YXR1cy5zZXRUZXh0KGVycm9yIGluc3RhbmNlb2YgRXJyb3IgPyBlcnJvci5tZXNzYWdlIDogJ0ZhaWxlZCB0byBjcmVhdGUgdG9kby4nKTtcbiAgICB9XG4gIH1cbn1cblxuY2xhc3MgTWVtb3JpYVJlbWluZGVyc1NldHRpbmdUYWIgZXh0ZW5kcyBQbHVnaW5TZXR0aW5nVGFiIHtcbiAgY29uc3RydWN0b3IoYXBwOiBBcHAsIHByaXZhdGUgcmVhZG9ubHkgcGx1Z2luOiBNZW1vcmlhUmVtaW5kZXJzUGx1Z2luKSB7XG4gICAgc3VwZXIoYXBwLCBwbHVnaW4pO1xuICB9XG5cbiAgZGlzcGxheSgpIHtcbiAgICBjb25zdCB7IGNvbnRhaW5lckVsIH0gPSB0aGlzO1xuICAgIGNvbnRhaW5lckVsLmVtcHR5KCk7XG4gICAgY29udGFpbmVyRWwuY3JlYXRlRWwoJ2gyJywgeyB0ZXh0OiAnTWVtb3JpYSBSZW1pbmRlcnMnIH0pO1xuICAgIGNvbnRhaW5lckVsLmNyZWF0ZUVsKCdwJywge1xuICAgICAgY2xzOiAnbWVtb3JpYS1yZW1pbmRlcnMtc3RhdHVzJyxcbiAgICAgIHRleHQ6ICdTeW5jIGlzIG9mZiBieSBkZWZhdWx0LiBFeGlzdGluZyBjaGVja2JveCByb3dzIGFyZSBpZ25vcmVkIHVubGVzcyB0aGV5IGNvbnRhaW4gbWVtb3JpYS1yZW1pbmRlcjppZCBtZXRhZGF0YS4nXG4gICAgfSk7XG5cbiAgICBuZXcgU2V0dGluZyhjb250YWluZXJFbClcbiAgICAgIC5zZXROYW1lKCdPcGVuIE1lbW9yaWEnKVxuICAgICAgLnNldERlc2MoJ09wZW4gdGhlIE1lbW9yaWEgUmVtaW5kZXJzIHZpZXcuJylcbiAgICAgIC5hZGRCdXR0b24oYnV0dG9uID0+IGJ1dHRvbi5zZXRCdXR0b25UZXh0KCdPcGVuJykub25DbGljaygoKSA9PiB2b2lkIHRoaXMucGx1Z2luLmFjdGl2YXRlTWVtb3JpYVZpZXcoKSkpO1xuXG4gICAgbmV3IFNldHRpbmcoY29udGFpbmVyRWwpXG4gICAgICAuc2V0TmFtZSgnRW5hYmxlIGNvbXBhbmlvbiBzeW5jJylcbiAgICAgIC5zZXREZXNjKCdLZWVwIGRpc2FibGVkIHVudGlsIHRoZSBtYWNPUyBjb21wYW5pb24gaXMgaW5zdGFsbGVkLCBydW5uaW5nLCBhbmQgcGFpcmVkLiBpT1MgT2JzaWRpYW4gcmVtYWlucyBmaWxlLXN5bmMtb25seS4nKVxuICAgICAgLmFkZFRvZ2dsZSh0b2dnbGUgPT4gdG9nZ2xlLnNldFZhbHVlKHRoaXMucGx1Z2luLnNldHRpbmdzLnN5bmNFbmFibGVkKS5vbkNoYW5nZShhc3luYyB2YWx1ZSA9PiB7XG4gICAgICAgIHRoaXMucGx1Z2luLnNldHRpbmdzID0geyAuLi50aGlzLnBsdWdpbi5zZXR0aW5ncywgc3luY0VuYWJsZWQ6IHZhbHVlIH07XG4gICAgICAgIGF3YWl0IHRoaXMucGx1Z2luLnNhdmVTZXR0aW5ncygpO1xuICAgICAgfSkpO1xuXG4gICAgbmV3IFNldHRpbmcoY29udGFpbmVyRWwpXG4gICAgICAuc2V0TmFtZSgnQ29tcGFuaW9uIFVSTCcpXG4gICAgICAuc2V0RGVzYygnTG9jYWwgU3dpZnQgY29tcGFuaW9uIGVuZHBvaW50LCBmb3IgZXhhbXBsZSBodHRwOi8vMTI3LjAuMC4xOjg3NjUuJylcbiAgICAgIC5hZGRUZXh0KHRleHQgPT4gdGV4dC5zZXRWYWx1ZSh0aGlzLnBsdWdpbi5zZXR0aW5ncy5jb21wYW5pb25VcmwpLm9uQ2hhbmdlKGFzeW5jIHZhbHVlID0+IHtcbiAgICAgICAgdGhpcy5wbHVnaW4uc2V0dGluZ3MgPSB7IC4uLnRoaXMucGx1Z2luLnNldHRpbmdzLCBjb21wYW5pb25Vcmw6IHZhbHVlLnRyaW0oKSB8fCBERUZBVUxUX1NFVFRJTkdTLmNvbXBhbmlvblVybCB9O1xuICAgICAgICBhd2FpdCB0aGlzLnBsdWdpbi5zYXZlU2V0dGluZ3MoKTtcbiAgICAgIH0pKTtcblxuICAgIG5ldyBTZXR0aW5nKGNvbnRhaW5lckVsKVxuICAgICAgLnNldE5hbWUoJ01lbW8gZm9sZGVyJylcbiAgICAgIC5zZXREZXNjKCdGb2xkZXIgY29udGFpbmluZyBNZW1vcmlhLWNvbXBhdGlibGUgWVlZWS5tZCBmaWxlcy4gRXhpc3RpbmcgeWVhcmx5IG5vdGVzIGFyZSBub3QgcmV3cml0dGVuIHdob2xlc2FsZS4nKVxuICAgICAgLmFkZFRleHQodGV4dCA9PiB0ZXh0LnNldFZhbHVlKHRoaXMucGx1Z2luLnNldHRpbmdzLmZvbGRlcikub25DaGFuZ2UoYXN5bmMgdmFsdWUgPT4ge1xuICAgICAgICB0aGlzLnBsdWdpbi5zZXR0aW5ncyA9IHsgLi4udGhpcy5wbHVnaW4uc2V0dGluZ3MsIGZvbGRlcjogdmFsdWUudHJpbSgpIHx8IERFRkFVTFRfU0VUVElOR1MuZm9sZGVyIH07XG4gICAgICAgIGF3YWl0IHRoaXMucGx1Z2luLnNhdmVTZXR0aW5ncygpO1xuICAgICAgfSkpO1xuXG4gICAgbmV3IFNldHRpbmcoY29udGFpbmVyRWwpXG4gICAgICAuc2V0TmFtZSgnUGFpcmluZyB0b2tlbicpXG4gICAgICAuc2V0RGVzYygnTXVzdCBtYXRjaCBNRU1PUklBX1JFTUlOREVSU19UT0tFTiBmb3IgdGhlIGNvbXBhbmlvbi4gQmxhbmsgbWVhbnMgdW5wYWlyZWQuJylcbiAgICAgIC5hZGRUZXh0KHRleHQgPT4gdGV4dC5zZXRWYWx1ZSh0aGlzLnBsdWdpbi5zZXR0aW5ncy5wYWlyaW5nVG9rZW4pLm9uQ2hhbmdlKGFzeW5jIHZhbHVlID0+IHtcbiAgICAgICAgdGhpcy5wbHVnaW4uc2V0dGluZ3MgPSB7IC4uLnRoaXMucGx1Z2luLnNldHRpbmdzLCBwYWlyaW5nVG9rZW46IHZhbHVlLnRyaW0oKSB9O1xuICAgICAgICBhd2FpdCB0aGlzLnBsdWdpbi5zYXZlU2V0dGluZ3MoKTtcbiAgICAgIH0pKTtcblxuICAgIG5ldyBTZXR0aW5nKGNvbnRhaW5lckVsKVxuICAgICAgLnNldE5hbWUoJ0NoZWNrIGNvbXBhbmlvbiBoZWFsdGgnKVxuICAgICAgLnNldERlc2MoJ1ZlcmlmaWVzIHRoZSBjb25maWd1cmVkIFVSTCBhbmQgcGFpcmluZyB0b2tlbiB3aXRob3V0IGVuYWJsaW5nIGZ1bGwgc3luYy4nKVxuICAgICAgLmFkZEJ1dHRvbihidXR0b24gPT4gYnV0dG9uLnNldEJ1dHRvblRleHQoJ0NoZWNrJykub25DbGljaygoKSA9PiB2b2lkIHRoaXMucGx1Z2luLmNoZWNrQ29tcGFuaW9uSGVhbHRoKCkpKTtcblxuICAgIG5ldyBTZXR0aW5nKGNvbnRhaW5lckVsKVxuICAgICAgLnNldE5hbWUoJ1JlcGFpciBzeW5jJylcbiAgICAgIC5zZXREZXNjKCdBc2tzIHRoZSBjb21wYW5pb24gdG8gcmVjb25jaWxlIHN0YWxlIG1hcHBpbmdzIGFuZCB0aGVuIHJ1bnMgb25lIHN5bmMgcGFzcy4nKVxuICAgICAgLmFkZEJ1dHRvbihidXR0b24gPT4gYnV0dG9uLnNldEJ1dHRvblRleHQoJ1JlcGFpcicpLm9uQ2xpY2soKCkgPT4gdm9pZCB0aGlzLnBsdWdpbi5yZXBhaXJSZW1pbmRlclN5bmMoKSkpO1xuXG4gICAgbmV3IFNldHRpbmcoY29udGFpbmVyRWwpXG4gICAgICAuc2V0TmFtZSgnQ2xlYW51cCBzeW5jIG1ldGFkYXRhIG9ubHknKVxuICAgICAgLnNldERlc2MoJ1JlbW92ZXMgbWVtb3JpYS1yZW1pbmRlciBjb21tZW50cyBmcm9tIHRyYWNrZWQgbWFya2Rvd24gdG9kb3MgYW5kIGNsZWFycyBsb2NhbCBzeW5jIHN0YXRlLiBSZW1pbmRlcnMgYXJlIGxlZnQgdW50b3VjaGVkLicpXG4gICAgICAuYWRkQnV0dG9uKGJ1dHRvbiA9PiBidXR0b24uc2V0QnV0dG9uVGV4dCgnVW5saW5rIG9ubHknKS5vbkNsaWNrKCgpID0+IHZvaWQgdGhpcy5wbHVnaW4uY2xlYW51cFJlbWluZGVyU3luY01ldGFkYXRhKHsgZGVsZXRlUmVtaW5kZXJzOiBmYWxzZSB9KSkpO1xuXG4gICAgbmV3IFNldHRpbmcoY29udGFpbmVyRWwpXG4gICAgICAuc2V0TmFtZSgnQ2xlYW51cCBzeW5jIG1ldGFkYXRhIGFuZCBkZWxldGUgUmVtaW5kZXJzJylcbiAgICAgIC5zZXREZXNjKCdEZWxldGVzIGN1cnJlbnRseSB0cmFja2VkIFJlbWluZGVycyB0aHJvdWdoIHRoZSBjb21wYW5pb24sIHRoZW4gcmVtb3ZlcyBtYXJrZG93biBtZXRhZGF0YSBhbmQgY2xlYXJzIGxvY2FsIHN5bmMgc3RhdGUuJylcbiAgICAgIC5hZGRCdXR0b24oYnV0dG9uID0+IGJ1dHRvbi5zZXRCdXR0b25UZXh0KCdEZWxldGUgUmVtaW5kZXJzICsgdW5saW5rJykuc2V0V2FybmluZygpLm9uQ2xpY2soKCkgPT4gdm9pZCB0aGlzLnBsdWdpbi5jbGVhbnVwUmVtaW5kZXJTeW5jTWV0YWRhdGEoeyBkZWxldGVSZW1pbmRlcnM6IHRydWUgfSkpKTtcbiAgfVxufVxuXG5mdW5jdGlvbiBjb21wYXJlSXNvKGxlZnQ6IHN0cmluZywgcmlnaHQ6IHN0cmluZyk6IG51bWJlciB7XG4gIGlmIChsZWZ0ID09PSByaWdodCkgcmV0dXJuIDA7XG4gIHJldHVybiBsZWZ0ID4gcmlnaHQgPyAxIDogLTE7XG59XG5cbmZ1bmN0aW9uIGZpbmREdXBsaWNhdGVJZHMoaWRzOiByZWFkb25seSBzdHJpbmdbXSk6IHJlYWRvbmx5IHN0cmluZ1tdIHtcbiAgY29uc3Qgc2VlbiA9IG5ldyBTZXQ8c3RyaW5nPigpO1xuICBjb25zdCBkdXBsaWNhdGVzID0gbmV3IFNldDxzdHJpbmc+KCk7XG4gIGZvciAoY29uc3QgaWQgb2YgaWRzKSB7XG4gICAgaWYgKHNlZW4uaGFzKGlkKSkgZHVwbGljYXRlcy5hZGQoaWQpO1xuICAgIGVsc2Ugc2Vlbi5hZGQoaWQpO1xuICB9XG4gIHJldHVybiBbLi4uZHVwbGljYXRlc107XG59XG4iLCAiZXhwb3J0IGNvbnN0IERFVkVMT1BNRU5UX1BMVUdJTl9JRCA9ICdtZW1vcmlhLXJlbWluZGVycyc7XG5leHBvcnQgY29uc3QgREVWRUxPUE1FTlRfUExVR0lOX05BTUUgPSAnTWVtb3JpYSBSZW1pbmRlcnMnO1xuXG5leHBvcnQgY29uc3QgTUVNT1JJQV9SRUNPTlNUUlVDVElPTl9WSUVXX1RZUEUgPSAnbWVtb3JpYS1yZW1pbmRlcnMtdmlldyc7XG5cbmV4cG9ydCBjb25zdCBVUFNUUkVBTV9NRU1PUklBX1BMVUdJTl9JRCA9ICdtZW1vcmlhJztcbmV4cG9ydCBjb25zdCBVUFNUUkVBTV9NRU1PUklBX1BMVUdJTl9OQU1FID0gJ01lbW9yaWEnO1xuZXhwb3J0IGNvbnN0IFVQU1RSRUFNX01FTU9SSUFfVkVSU0lPTl9SRUZFUkVOQ0UgPSAnMi4xLjInO1xuIiwgImV4cG9ydCBpbnRlcmZhY2UgTWVtb0NoZWNrYm94IHtcbiAgcmVhZG9ubHkgaW5kZXg6IG51bWJlcjtcbiAgcmVhZG9ubHkgbGluZUluZGV4OiBudW1iZXI7XG4gIHJlYWRvbmx5IGNoZWNrZWQ6IGJvb2xlYW47XG4gIHJlYWRvbmx5IHRpdGxlOiBzdHJpbmc7XG4gIHJlYWRvbmx5IHJlbWluZGVySWQ/OiBzdHJpbmc7XG4gIHJlYWRvbmx5IHVwZGF0ZWRBdD86IHN0cmluZztcbn1cblxuZXhwb3J0IGludGVyZmFjZSBNZW1vUmVjb3JkIHtcbiAgcmVhZG9ubHkgZGF0ZTogc3RyaW5nO1xuICByZWFkb25seSB3ZWVrZGF5OiBzdHJpbmc7XG4gIHJlYWRvbmx5IHRpbWU6IHN0cmluZztcbiAgcmVhZG9ubHkgb3JkaW5hbEluRGF5OiBudW1iZXI7XG4gIHJlYWRvbmx5IGNvbnRlbnQ6IHN0cmluZztcbiAgcmVhZG9ubHkgY29udGVudExpbmVzOiByZWFkb25seSBzdHJpbmdbXTtcbiAgcmVhZG9ubHkgcmF3QmxvY2s6IHN0cmluZztcbiAgcmVhZG9ubHkgdGFnczogcmVhZG9ubHkgc3RyaW5nW107XG4gIHJlYWRvbmx5IGNoZWNrYm94ZXM6IHJlYWRvbmx5IE1lbW9DaGVja2JveFtdO1xuICByZWFkb25seSBzdGFydExpbmU6IG51bWJlcjtcbiAgcmVhZG9ubHkgZW5kTGluZTogbnVtYmVyO1xufVxuXG5leHBvcnQgaW50ZXJmYWNlIERheVJlY29yZCB7XG4gIHJlYWRvbmx5IGRhdGU6IHN0cmluZztcbiAgcmVhZG9ubHkgd2Vla2RheTogc3RyaW5nO1xuICByZWFkb25seSBoZWFkaW5nOiBzdHJpbmc7XG4gIHJlYWRvbmx5IHN0YXJ0TGluZTogbnVtYmVyO1xuICByZWFkb25seSBlbmRMaW5lOiBudW1iZXI7XG4gIHJlYWRvbmx5IG1lbW9zOiByZWFkb25seSBNZW1vUmVjb3JkW107XG59XG5cbmV4cG9ydCBpbnRlcmZhY2UgWWVhck1hcmtkb3duUGFyc2VSZXN1bHQge1xuICByZWFkb25seSB5ZWFyPzogc3RyaW5nO1xuICByZWFkb25seSBkYXlzOiByZWFkb25seSBEYXlSZWNvcmRbXTtcbiAgcmVhZG9ubHkgbWVtb3M6IHJlYWRvbmx5IE1lbW9SZWNvcmRbXTtcbn1cblxuZXhwb3J0IGludGVyZmFjZSBNZW1vTG9jYXRvciB7XG4gIHJlYWRvbmx5IGRhdGU6IHN0cmluZztcbiAgcmVhZG9ubHkgdGltZTogc3RyaW5nO1xuICByZWFkb25seSBvcmRpbmFsSW5EYXk/OiBudW1iZXI7XG59XG5cbmV4cG9ydCBpbnRlcmZhY2UgRGVsZXRlTWVtb1Jlc3VsdCB7XG4gIHJlYWRvbmx5IHllYXJUZXh0OiBzdHJpbmc7XG4gIHJlYWRvbmx5IHRyYXNoQmxvY2s6IHN0cmluZztcbn1cblxuZXhwb3J0IGNvbnN0IERFRkFVTFRfTUFYX1RSQVNIX01FTU9TID0gMjAwO1xuXG5jb25zdCBZRUFSX0hFQURJTkdfUEFUVEVSTiA9IC9eI1xccysoXFxkezR9KVxccyokLztcbmNvbnN0IERBWV9IRUFESU5HX1BBVFRFUk4gPSAvXiMjXFxzKyhcXGR7NH0tXFxkezJ9LVxcZHsyfSkoPzpcXHMrKFteXFxzXSspKT8uKiQvO1xuY29uc3QgTUVNT19USU1FX1BBVFRFUk4gPSAvXi1cXHMrKFxcZHsyfTpcXGR7Mn0pXFxzKiQvO1xuY29uc3QgQ0hFQ0tCT1hfUEFUVEVSTiA9IC9eKFxccyopLVxccytcXFsoWyB4WF0pXVxccysoLio/KVxccyokLztcbmNvbnN0IFJFTUlOREVSX01FVEFEQVRBX1BBVFRFUk4gPSAvPCEtLVxccyptZW1vcmlhLXJlbWluZGVyOmlkPShbXlxccz5dKykoPzpcXHMrdXBkYXRlZEF0PShbXlxccz5dKykpP1xccyotLT4vO1xuY29uc3QgVEFHX1BBVFRFUk4gPSAvKF58XFxzKSMoW1xccHtMfVxccHtOfV8vLV0rKS9ndTtcblxuZXhwb3J0IGZ1bmN0aW9uIHBhcnNlWWVhck1hcmtkb3duKHRleHQ6IHN0cmluZyk6IFllYXJNYXJrZG93blBhcnNlUmVzdWx0IHtcbiAgY29uc3QgbGluZXMgPSBzcGxpdE1hcmtkb3duTGluZXModGV4dCk7XG4gIGNvbnN0IHllYXIgPSBsaW5lcy5maW5kKGxpbmUgPT4gWUVBUl9IRUFESU5HX1BBVFRFUk4udGVzdChsaW5lKSk/Lm1hdGNoKFlFQVJfSEVBRElOR19QQVRURVJOKT8uWzFdO1xuICBjb25zdCBkYXlSYW5nZXMgPSBjb2xsZWN0RGF5UmFuZ2VzKGxpbmVzKTtcbiAgY29uc3QgZGF5cyA9IGRheVJhbmdlcy5tYXAocmFuZ2UgPT4gcGFyc2VEYXkobGluZXMsIHJhbmdlKSk7XG4gIHJldHVybiB7XG4gICAgeWVhcixcbiAgICBkYXlzLFxuICAgIG1lbW9zOiBkYXlzLmZsYXRNYXAoZGF5ID0+IGRheS5tZW1vcylcbiAgfTtcbn1cblxuZXhwb3J0IGZ1bmN0aW9uIGZvcm1hdE1lbW9CbG9jayh0aW1lOiBzdHJpbmcsIGNvbnRlbnQ6IHN0cmluZyk6IHN0cmluZyB7XG4gIHJldHVybiBbYC0gJHt0aW1lfWAsIC4uLmluZGVudE1lbW9Db250ZW50KGNvbnRlbnQpXS5qb2luKCdcXG4nKTtcbn1cblxuZXhwb3J0IGZ1bmN0aW9uIGNyZWF0ZVllYXJNYXJrZG93bihkYXRlOiBzdHJpbmcsIHRpbWU6IHN0cmluZywgY29udGVudDogc3RyaW5nKTogc3RyaW5nIHtcbiAgY29uc3QgeWVhciA9IGRhdGUuc2xpY2UoMCwgNCk7XG4gIHJldHVybiBgIyAke3llYXJ9XFxuXFxuIyMgJHtkYXRlfSAke3dlZWtkYXlaaChkYXRlKX1cXG5cXG4ke2Zvcm1hdE1lbW9CbG9jayh0aW1lLCBjb250ZW50KX1cXG5gO1xufVxuXG5leHBvcnQgZnVuY3Rpb24gYXBwZW5kTWVtb1RvWWVhcih0ZXh0OiBzdHJpbmcsIGRhdGU6IHN0cmluZywgdGltZTogc3RyaW5nLCBjb250ZW50OiBzdHJpbmcpOiBzdHJpbmcge1xuICBjb25zdCBibG9jayA9IGZvcm1hdE1lbW9CbG9jayh0aW1lLCBjb250ZW50KTtcbiAgaWYgKHRleHQudHJpbSgpLmxlbmd0aCA9PT0gMCkgcmV0dXJuIGNyZWF0ZVllYXJNYXJrZG93bihkYXRlLCB0aW1lLCBjb250ZW50KTtcblxuICBjb25zdCBub3JtYWxpemVkID0gdGV4dC50cmltRW5kKCk7XG4gIGNvbnN0IGxpbmVzID0gc3BsaXRNYXJrZG93bkxpbmVzKG5vcm1hbGl6ZWQpO1xuICBjb25zdCBkYXlSYW5nZXMgPSBjb2xsZWN0RGF5UmFuZ2VzKGxpbmVzKTtcbiAgY29uc3QgZXhpc3RpbmdEYXkgPSBkYXlSYW5nZXMuZmluZChyYW5nZSA9PiByYW5nZS5kYXRlID09PSBkYXRlKTtcblxuICBpZiAoIWV4aXN0aW5nRGF5KSB7XG4gICAgY29uc3Qgc2VwYXJhdG9yID0gbm9ybWFsaXplZC5sZW5ndGggPiAwID8gJ1xcblxcbicgOiAnJztcbiAgICByZXR1cm4gYCR7bm9ybWFsaXplZH0ke3NlcGFyYXRvcn0jIyAke2RhdGV9ICR7d2Vla2RheVpoKGRhdGUpfVxcblxcbiR7YmxvY2t9XFxuYDtcbiAgfVxuXG4gIGNvbnN0IGluc2VydEF0ID0gbGluZVN0YXJ0T2Zmc2V0KGxpbmVzLCBleGlzdGluZ0RheS5lbmRMaW5lKTtcbiAgY29uc3QgYmVmb3JlID0gbm9ybWFsaXplZC5zbGljZSgwLCBpbnNlcnRBdCkudHJpbUVuZCgpO1xuICBjb25zdCBhZnRlciA9IG5vcm1hbGl6ZWQuc2xpY2UoaW5zZXJ0QXQpLnRyaW1TdGFydCgpO1xuICBjb25zdCBqb2luZWQgPSBgJHtiZWZvcmV9XFxuXFxuJHtibG9ja31cXG5gO1xuICByZXR1cm4gYWZ0ZXIgPyBgJHtqb2luZWR9XFxuJHthZnRlcn1cXG5gIDogam9pbmVkO1xufVxuXG5leHBvcnQgZnVuY3Rpb24gcmVwbGFjZU1lbW9Db250ZW50KHRleHQ6IHN0cmluZywgbG9jYXRvcjogTWVtb0xvY2F0b3IsIGNvbnRlbnQ6IHN0cmluZyk6IHN0cmluZyB7XG4gIGNvbnN0IGxpbmVzID0gc3BsaXRNYXJrZG93bkxpbmVzKHRleHQpO1xuICBjb25zdCBtZW1vID0gZmluZE1lbW8obGluZXMsIGxvY2F0b3IpO1xuICBpZiAoIW1lbW8pIHJldHVybiB0ZXh0O1xuXG4gIGNvbnN0IG5leHRMaW5lID0gbGluZXNbbWVtby5lbmRMaW5lXTtcbiAgY29uc3QgbmVlZHNTZXBhcmF0b3IgPSBuZXh0TGluZSAhPT0gdW5kZWZpbmVkICYmIChEQVlfSEVBRElOR19QQVRURVJOLnRlc3QobmV4dExpbmUpIHx8IE1FTU9fVElNRV9QQVRURVJOLnRlc3QobmV4dExpbmUpKTtcbiAgY29uc3QgcmVwbGFjZW1lbnQgPSBbYC0gJHttZW1vLnRpbWV9YCwgLi4uaW5kZW50TWVtb0NvbnRlbnQoY29udGVudCksIC4uLihuZWVkc1NlcGFyYXRvciA/IFsnJ10gOiBbXSldO1xuICByZXR1cm4gcmVwbGFjZUxpbmVSYW5nZShsaW5lcywgbWVtby5zdGFydExpbmUsIG1lbW8uZW5kTGluZSwgcmVwbGFjZW1lbnQsIGhhc1RyYWlsaW5nTmV3bGluZSh0ZXh0KSk7XG59XG5cbmV4cG9ydCBmdW5jdGlvbiBkZWxldGVNZW1vVG9UcmFzaCh0ZXh0OiBzdHJpbmcsIGxvY2F0b3I6IE1lbW9Mb2NhdG9yKTogRGVsZXRlTWVtb1Jlc3VsdCB8IG51bGwge1xuICBjb25zdCBsaW5lcyA9IHNwbGl0TWFya2Rvd25MaW5lcyh0ZXh0KTtcbiAgY29uc3QgbWVtbyA9IGZpbmRNZW1vKGxpbmVzLCBsb2NhdG9yKTtcbiAgaWYgKCFtZW1vKSByZXR1cm4gbnVsbDtcblxuICBjb25zdCByZW1haW5pbmcgPSByZXBsYWNlTGluZVJhbmdlKGxpbmVzLCBtZW1vLnN0YXJ0TGluZSwgbWVtby5lbmRMaW5lLCBbXSwgaGFzVHJhaWxpbmdOZXdsaW5lKHRleHQpKTtcbiAgcmV0dXJuIHtcbiAgICB5ZWFyVGV4dDogY29sbGFwc2VFeGNlc3NCbGFua0xpbmVzQXJvdW5kRGF5Qm91bmRhcmllcyhyZW1haW5pbmcpLFxuICAgIHRyYXNoQmxvY2s6IG1lbW8ucmF3QmxvY2tcbiAgfTtcbn1cblxuZXhwb3J0IGZ1bmN0aW9uIGFwcGVuZFRyYXNoQmxvY2sodHJhc2hUZXh0OiBzdHJpbmcsIGRhdGU6IHN0cmluZywgcmF3TWVtb0Jsb2NrOiBzdHJpbmcsIG1heE1lbW9zID0gREVGQVVMVF9NQVhfVFJBU0hfTUVNT1MpOiBzdHJpbmcge1xuICBjb25zdCBub3JtYWxpemVkID0gYXBwZW5kUmF3TWVtb0Jsb2NrKHRyYXNoVGV4dCwgZGF0ZSwgcmF3TWVtb0Jsb2NrKTtcbiAgcmV0dXJuIHBydW5lVHJhc2hNYXJrZG93bihub3JtYWxpemVkLCBtYXhNZW1vcyk7XG59XG5cbmV4cG9ydCBmdW5jdGlvbiByZXN0b3JlTWVtb0Zyb21UcmFzaCh5ZWFyVGV4dDogc3RyaW5nLCB0cmFzaFRleHQ6IHN0cmluZywgbG9jYXRvcjogTWVtb0xvY2F0b3IpOiB7IHJlYWRvbmx5IHllYXJUZXh0OiBzdHJpbmc7IHJlYWRvbmx5IHRyYXNoVGV4dDogc3RyaW5nIH0gfCBudWxsIHtcbiAgY29uc3QgdHJhc2hMaW5lcyA9IHNwbGl0TWFya2Rvd25MaW5lcyh0cmFzaFRleHQpO1xuICBjb25zdCBtZW1vID0gZmluZE1lbW8odHJhc2hMaW5lcywgbG9jYXRvcik7XG4gIGlmICghbWVtbykgcmV0dXJuIG51bGw7XG5cbiAgcmV0dXJuIHtcbiAgICB5ZWFyVGV4dDogYXBwZW5kUmF3TWVtb0Jsb2NrKHllYXJUZXh0LCBtZW1vLmRhdGUsIG1lbW8ucmF3QmxvY2spLFxuICAgIHRyYXNoVGV4dDogY29sbGFwc2VFeGNlc3NCbGFua0xpbmVzQXJvdW5kRGF5Qm91bmRhcmllcyhyZXBsYWNlTGluZVJhbmdlKHRyYXNoTGluZXMsIG1lbW8uc3RhcnRMaW5lLCBtZW1vLmVuZExpbmUsIFtdLCBoYXNUcmFpbGluZ05ld2xpbmUodHJhc2hUZXh0KSkpXG4gIH07XG59XG5cbmV4cG9ydCBmdW5jdGlvbiB0b2dnbGVNZW1vQ2hlY2tib3godGV4dDogc3RyaW5nLCBsb2NhdG9yOiBNZW1vTG9jYXRvciwgY2hlY2tib3hJbmRleDogbnVtYmVyLCBjaGVja2VkOiBib29sZWFuKTogc3RyaW5nIHtcbiAgY29uc3QgbGluZXMgPSBzcGxpdE1hcmtkb3duTGluZXModGV4dCk7XG4gIGNvbnN0IG1lbW8gPSBmaW5kTWVtbyhsaW5lcywgbG9jYXRvcik7XG4gIGlmICghbWVtbykgcmV0dXJuIHRleHQ7XG5cbiAgY29uc3QgY2hlY2tib3ggPSBtZW1vLmNoZWNrYm94ZXMuZmluZChpdGVtID0+IGl0ZW0uaW5kZXggPT09IGNoZWNrYm94SW5kZXgpO1xuICBpZiAoIWNoZWNrYm94KSByZXR1cm4gdGV4dDtcblxuICBjb25zdCBsaW5lTnVtYmVyID0gbWVtby5zdGFydExpbmUgKyAxICsgY2hlY2tib3gubGluZUluZGV4O1xuICBjb25zdCBvcmlnaW5hbCA9IGxpbmVzW2xpbmVOdW1iZXJdO1xuICBpZiAob3JpZ2luYWwgPT09IHVuZGVmaW5lZCkgcmV0dXJuIHRleHQ7XG5cbiAgY29uc3QgdXBkYXRlZCA9IG9yaWdpbmFsLnJlcGxhY2UoLy1cXHMrXFxbWyB4WF1dLywgYC0gWyR7Y2hlY2tlZCA/ICd4JyA6ICcgJ31dYCk7XG4gIGNvbnN0IG5leHRMaW5lcyA9IFsuLi5saW5lc107XG4gIG5leHRMaW5lc1tsaW5lTnVtYmVyXSA9IHVwZGF0ZWQ7XG4gIHJldHVybiBqb2luTWFya2Rvd25MaW5lcyhuZXh0TGluZXMsIGhhc1RyYWlsaW5nTmV3bGluZSh0ZXh0KSk7XG59XG5cbmV4cG9ydCBmdW5jdGlvbiBwcnVuZVRyYXNoTWFya2Rvd24odHJhc2hUZXh0OiBzdHJpbmcsIG1heE1lbW9zID0gREVGQVVMVF9NQVhfVFJBU0hfTUVNT1MpOiBzdHJpbmcge1xuICBpZiAobWF4TWVtb3MgPCAxKSByZXR1cm4gJyc7XG5cbiAgY29uc3QgcGFyc2VkID0gcGFyc2VZZWFyTWFya2Rvd24odHJhc2hUZXh0KTtcbiAgaWYgKHBhcnNlZC5tZW1vcy5sZW5ndGggPD0gbWF4TWVtb3MpIHJldHVybiB0cmFzaFRleHQ7XG5cbiAgY29uc3Qga2VlcCA9IG5ldyBTZXQocGFyc2VkLm1lbW9zLnNsaWNlKE1hdGgubWF4KHBhcnNlZC5tZW1vcy5sZW5ndGggLSBtYXhNZW1vcykpLm1hcChtZW1vID0+IG1lbW9LZXkobWVtbykpKTtcbiAgbGV0IG5leHQgPSAnJztcbiAgZm9yIChjb25zdCBkYXkgb2YgcGFyc2VkLmRheXMpIHtcbiAgICBjb25zdCBibG9ja3MgPSBkYXkubWVtb3MuZmlsdGVyKG1lbW8gPT4ga2VlcC5oYXMobWVtb0tleShtZW1vKSkpLm1hcChtZW1vID0+IG1lbW8ucmF3QmxvY2spO1xuICAgIGlmIChibG9ja3MubGVuZ3RoID09PSAwKSBjb250aW51ZTtcbiAgICBuZXh0ID0gYXBwZW5kUmF3QmxvY2tzVG9EYXkobmV4dCwgZGF5LmRhdGUsIGJsb2Nrcyk7XG4gIH1cbiAgcmV0dXJuIG5leHQ7XG59XG5cbmV4cG9ydCBmdW5jdGlvbiB3ZWVrZGF5WmgoZGF0ZTogc3RyaW5nKTogc3RyaW5nIHtcbiAgY29uc3QgbGFiZWxzID0gWydcdTU0NjhcdTY1RTUnLCAnXHU1NDY4XHU0RTAwJywgJ1x1NTQ2OFx1NEU4QycsICdcdTU0NjhcdTRFMDknLCAnXHU1NDY4XHU1NkRCJywgJ1x1NTQ2OFx1NEU5NCcsICdcdTU0NjhcdTUxNkQnXTtcbiAgY29uc3QgcGFyc2VkID0gbmV3IERhdGUoYCR7ZGF0ZX1UMDA6MDA6MDBgKTtcbiAgcmV0dXJuIGxhYmVsc1twYXJzZWQuZ2V0RGF5KCldID8/ICdcdTU0NjhcdTY1RTUnO1xufVxuXG5mdW5jdGlvbiBwYXJzZURheShsaW5lczogcmVhZG9ubHkgc3RyaW5nW10sIHJhbmdlOiB7IHJlYWRvbmx5IGRhdGU6IHN0cmluZzsgcmVhZG9ubHkgd2Vla2RheTogc3RyaW5nOyByZWFkb25seSBoZWFkaW5nOiBzdHJpbmc7IHJlYWRvbmx5IHN0YXJ0TGluZTogbnVtYmVyOyByZWFkb25seSBlbmRMaW5lOiBudW1iZXIgfSk6IERheVJlY29yZCB7XG4gIGNvbnN0IG1lbW9TdGFydHM6IEFycmF5PHsgcmVhZG9ubHkgbGluZTogbnVtYmVyOyByZWFkb25seSB0aW1lOiBzdHJpbmcgfT4gPSBbXTtcbiAgZm9yIChsZXQgaW5kZXggPSByYW5nZS5zdGFydExpbmUgKyAxOyBpbmRleCA8IHJhbmdlLmVuZExpbmU7IGluZGV4ICs9IDEpIHtcbiAgICBjb25zdCBtYXRjaCA9IGxpbmVzW2luZGV4XT8ubWF0Y2goTUVNT19USU1FX1BBVFRFUk4pO1xuICAgIGlmIChtYXRjaCkgbWVtb1N0YXJ0cy5wdXNoKHsgbGluZTogaW5kZXgsIHRpbWU6IG1hdGNoWzFdIH0pO1xuICB9XG5cbiAgY29uc3Qgb3JkaW5hbEJ5VGltZSA9IG5ldyBNYXA8c3RyaW5nLCBudW1iZXI+KCk7XG4gIGNvbnN0IG1lbW9zID0gbWVtb1N0YXJ0cy5tYXAoKHN0YXJ0LCBpbmRleCkgPT4ge1xuICAgIGNvbnN0IGVuZExpbmUgPSBtZW1vU3RhcnRzW2luZGV4ICsgMV0/LmxpbmUgPz8gcmFuZ2UuZW5kTGluZTtcbiAgICBjb25zdCBvcmRpbmFsID0gb3JkaW5hbEJ5VGltZS5nZXQoc3RhcnQudGltZSkgPz8gMDtcbiAgICBvcmRpbmFsQnlUaW1lLnNldChzdGFydC50aW1lLCBvcmRpbmFsICsgMSk7XG4gICAgcmV0dXJuIHBhcnNlTWVtbyhsaW5lcywgcmFuZ2UuZGF0ZSwgcmFuZ2Uud2Vla2RheSwgc3RhcnQudGltZSwgb3JkaW5hbCwgc3RhcnQubGluZSwgZW5kTGluZSk7XG4gIH0pO1xuXG4gIHJldHVybiB7IC4uLnJhbmdlLCBtZW1vcyB9O1xufVxuXG5mdW5jdGlvbiBwYXJzZU1lbW8obGluZXM6IHJlYWRvbmx5IHN0cmluZ1tdLCBkYXRlOiBzdHJpbmcsIHdlZWtkYXk6IHN0cmluZywgdGltZTogc3RyaW5nLCBvcmRpbmFsSW5EYXk6IG51bWJlciwgc3RhcnRMaW5lOiBudW1iZXIsIGVuZExpbmU6IG51bWJlcik6IE1lbW9SZWNvcmQge1xuICBjb25zdCByYXdDb250ZW50TGluZXMgPSBsaW5lcy5zbGljZShzdGFydExpbmUgKyAxLCBlbmRMaW5lKTtcbiAgY29uc3QgdHJpbW1lZENvbnRlbnQgPSB0cmltT3V0ZXJCbGFua0NvbnRlbnRMaW5lcyhyYXdDb250ZW50TGluZXMubWFwKHVuaW5kZW50TWVtb0xpbmUpKTtcbiAgY29uc3QgY29udGVudCA9IHRyaW1tZWRDb250ZW50LmxpbmVzLmpvaW4oJ1xcbicpO1xuICByZXR1cm4ge1xuICAgIGRhdGUsXG4gICAgd2Vla2RheSxcbiAgICB0aW1lLFxuICAgIG9yZGluYWxJbkRheSxcbiAgICBjb250ZW50LFxuICAgIGNvbnRlbnRMaW5lczogdHJpbW1lZENvbnRlbnQubGluZXMsXG4gICAgcmF3QmxvY2s6IGxpbmVzLnNsaWNlKHN0YXJ0TGluZSwgZW5kTGluZSkuam9pbignXFxuJykudHJpbUVuZCgpLFxuICAgIHRhZ3M6IGV4dHJhY3RUYWdzKGNvbnRlbnQpLFxuICAgIGNoZWNrYm94ZXM6IGV4dHJhY3RDaGVja2JveGVzKHRyaW1tZWRDb250ZW50LmxpbmVzLCB0cmltbWVkQ29udGVudC5zdGFydE9mZnNldCksXG4gICAgc3RhcnRMaW5lLFxuICAgIGVuZExpbmVcbiAgfTtcbn1cblxuZnVuY3Rpb24gY29sbGVjdERheVJhbmdlcyhsaW5lczogcmVhZG9ubHkgc3RyaW5nW10pOiBBcnJheTx7IHJlYWRvbmx5IGRhdGU6IHN0cmluZzsgcmVhZG9ubHkgd2Vla2RheTogc3RyaW5nOyByZWFkb25seSBoZWFkaW5nOiBzdHJpbmc7IHJlYWRvbmx5IHN0YXJ0TGluZTogbnVtYmVyOyByZWFkb25seSBlbmRMaW5lOiBudW1iZXIgfT4ge1xuICBjb25zdCBoZWFkaW5nczogQXJyYXk8eyByZWFkb25seSBkYXRlOiBzdHJpbmc7IHJlYWRvbmx5IHdlZWtkYXk6IHN0cmluZzsgcmVhZG9ubHkgaGVhZGluZzogc3RyaW5nOyByZWFkb25seSBzdGFydExpbmU6IG51bWJlciB9PiA9IFtdO1xuICBmb3IgKGxldCBpbmRleCA9IDA7IGluZGV4IDwgbGluZXMubGVuZ3RoOyBpbmRleCArPSAxKSB7XG4gICAgY29uc3QgbGluZSA9IGxpbmVzW2luZGV4XTtcbiAgICBjb25zdCBtYXRjaCA9IGxpbmU/Lm1hdGNoKERBWV9IRUFESU5HX1BBVFRFUk4pO1xuICAgIGlmIChtYXRjaCkgaGVhZGluZ3MucHVzaCh7IGRhdGU6IG1hdGNoWzFdLCB3ZWVrZGF5OiBtYXRjaFsyXSA/PyB3ZWVrZGF5WmgobWF0Y2hbMV0pLCBoZWFkaW5nOiBsaW5lID8/ICcnLCBzdGFydExpbmU6IGluZGV4IH0pO1xuICB9XG5cbiAgcmV0dXJuIGhlYWRpbmdzLm1hcCgoaGVhZGluZywgaW5kZXgpID0+ICh7XG4gICAgLi4uaGVhZGluZyxcbiAgICBlbmRMaW5lOiBoZWFkaW5nc1tpbmRleCArIDFdPy5zdGFydExpbmUgPz8gbGluZXMubGVuZ3RoXG4gIH0pKTtcbn1cblxuZnVuY3Rpb24gZmluZE1lbW8obGluZXM6IHJlYWRvbmx5IHN0cmluZ1tdLCBsb2NhdG9yOiBNZW1vTG9jYXRvcik6IE1lbW9SZWNvcmQgfCBudWxsIHtcbiAgY29uc3QgcGFyc2VkID0gcGFyc2VZZWFyTWFya2Rvd24obGluZXMuam9pbignXFxuJykpO1xuICByZXR1cm4gcGFyc2VkLm1lbW9zLmZpbmQobWVtbyA9PiBtZW1vLmRhdGUgPT09IGxvY2F0b3IuZGF0ZSAmJiBtZW1vLnRpbWUgPT09IGxvY2F0b3IudGltZSAmJiBtZW1vLm9yZGluYWxJbkRheSA9PT0gKGxvY2F0b3Iub3JkaW5hbEluRGF5ID8/IDApKSA/PyBudWxsO1xufVxuXG5mdW5jdGlvbiBhcHBlbmRSYXdNZW1vQmxvY2sodGV4dDogc3RyaW5nLCBkYXRlOiBzdHJpbmcsIHJhd01lbW9CbG9jazogc3RyaW5nKTogc3RyaW5nIHtcbiAgcmV0dXJuIGFwcGVuZFJhd0Jsb2Nrc1RvRGF5KHRleHQsIGRhdGUsIFtyYXdNZW1vQmxvY2tdKTtcbn1cblxuZnVuY3Rpb24gYXBwZW5kUmF3QmxvY2tzVG9EYXkodGV4dDogc3RyaW5nLCBkYXRlOiBzdHJpbmcsIHJhd01lbW9CbG9ja3M6IHJlYWRvbmx5IHN0cmluZ1tdKTogc3RyaW5nIHtcbiAgY29uc3QgYmxvY2sgPSByYXdNZW1vQmxvY2tzLm1hcChyYXcgPT4gcmF3LnRyaW0oKSkuZmlsdGVyKEJvb2xlYW4pLmpvaW4oJ1xcblxcbicpO1xuICBpZiAoIWJsb2NrKSByZXR1cm4gdGV4dDtcblxuICBpZiAodGV4dC50cmltKCkubGVuZ3RoID09PSAwKSB7XG4gICAgcmV0dXJuIGAjICR7ZGF0ZS5zbGljZSgwLCA0KX1cXG5cXG4jIyAke2RhdGV9ICR7d2Vla2RheVpoKGRhdGUpfVxcblxcbiR7YmxvY2t9XFxuYDtcbiAgfVxuXG4gIGNvbnN0IG5vcm1hbGl6ZWQgPSB0ZXh0LnRyaW1FbmQoKTtcbiAgY29uc3QgbGluZXMgPSBzcGxpdE1hcmtkb3duTGluZXMobm9ybWFsaXplZCk7XG4gIGNvbnN0IGRheVJhbmdlcyA9IGNvbGxlY3REYXlSYW5nZXMobGluZXMpO1xuICBjb25zdCBleGlzdGluZ0RheSA9IGRheVJhbmdlcy5maW5kKHJhbmdlID0+IHJhbmdlLmRhdGUgPT09IGRhdGUpO1xuXG4gIGlmICghZXhpc3RpbmdEYXkpIHJldHVybiBgJHtub3JtYWxpemVkfVxcblxcbiMjICR7ZGF0ZX0gJHt3ZWVrZGF5WmgoZGF0ZSl9XFxuXFxuJHtibG9ja31cXG5gO1xuXG4gIGNvbnN0IGluc2VydEF0ID0gbGluZVN0YXJ0T2Zmc2V0KGxpbmVzLCBleGlzdGluZ0RheS5lbmRMaW5lKTtcbiAgY29uc3QgYmVmb3JlID0gbm9ybWFsaXplZC5zbGljZSgwLCBpbnNlcnRBdCkudHJpbUVuZCgpO1xuICBjb25zdCBhZnRlciA9IG5vcm1hbGl6ZWQuc2xpY2UoaW5zZXJ0QXQpLnRyaW1TdGFydCgpO1xuICBjb25zdCBqb2luZWQgPSBgJHtiZWZvcmV9XFxuXFxuJHtibG9ja31cXG5gO1xuICByZXR1cm4gYWZ0ZXIgPyBgJHtqb2luZWR9XFxuJHthZnRlcn1cXG5gIDogam9pbmVkO1xufVxuXG5mdW5jdGlvbiBpbmRlbnRNZW1vQ29udGVudChjb250ZW50OiBzdHJpbmcpOiByZWFkb25seSBzdHJpbmdbXSB7XG4gIGNvbnN0IGxpbmVzID0gY29udGVudC5zcGxpdCgvXFxyP1xcbi8pO1xuICByZXR1cm4gbGluZXMubWFwKGxpbmUgPT4gKGxpbmUubGVuZ3RoID4gMCA/IGAgICR7bGluZX1gIDogJyAgJykpO1xufVxuXG5mdW5jdGlvbiB1bmluZGVudE1lbW9MaW5lKGxpbmU6IHN0cmluZyk6IHN0cmluZyB7XG4gIGlmIChsaW5lLnN0YXJ0c1dpdGgoJyAgJykpIHJldHVybiBsaW5lLnNsaWNlKDIpO1xuICBpZiAobGluZS5zdGFydHNXaXRoKCcgJykpIHJldHVybiBsaW5lLnNsaWNlKDEpO1xuICByZXR1cm4gbGluZTtcbn1cblxuZnVuY3Rpb24gdHJpbU91dGVyQmxhbmtDb250ZW50TGluZXMobGluZXM6IHJlYWRvbmx5IHN0cmluZ1tdKTogeyByZWFkb25seSBsaW5lczogcmVhZG9ubHkgc3RyaW5nW107IHJlYWRvbmx5IHN0YXJ0T2Zmc2V0OiBudW1iZXIgfSB7XG4gIGxldCBzdGFydCA9IDA7XG4gIGxldCBlbmQgPSBsaW5lcy5sZW5ndGg7XG4gIHdoaWxlIChzdGFydCA8IGVuZCAmJiBsaW5lc1tzdGFydF0/LnRyaW0oKSA9PT0gJycpIHN0YXJ0ICs9IDE7XG4gIHdoaWxlIChlbmQgPiBzdGFydCAmJiBsaW5lc1tlbmQgLSAxXT8udHJpbSgpID09PSAnJykgZW5kIC09IDE7XG4gIHJldHVybiB7IGxpbmVzOiBsaW5lcy5zbGljZShzdGFydCwgZW5kKSwgc3RhcnRPZmZzZXQ6IHN0YXJ0IH07XG59XG5cbmZ1bmN0aW9uIGV4dHJhY3RUYWdzKGNvbnRlbnQ6IHN0cmluZyk6IHJlYWRvbmx5IHN0cmluZ1tdIHtcbiAgY29uc3QgdGFncyA9IG5ldyBTZXQ8c3RyaW5nPigpO1xuICBmb3IgKGNvbnN0IG1hdGNoIG9mIGNvbnRlbnQubWF0Y2hBbGwoVEFHX1BBVFRFUk4pKSB0YWdzLmFkZChtYXRjaFsyXSk7XG4gIHJldHVybiBbLi4udGFnc107XG59XG5cbmZ1bmN0aW9uIGV4dHJhY3RDaGVja2JveGVzKGNvbnRlbnRMaW5lczogcmVhZG9ubHkgc3RyaW5nW10sIHN0YXJ0T2Zmc2V0OiBudW1iZXIpOiByZWFkb25seSBNZW1vQ2hlY2tib3hbXSB7XG4gIGNvbnN0IGNoZWNrYm94ZXM6IE1lbW9DaGVja2JveFtdID0gW107XG4gIGZvciAobGV0IGxpbmVJbmRleCA9IDA7IGxpbmVJbmRleCA8IGNvbnRlbnRMaW5lcy5sZW5ndGg7IGxpbmVJbmRleCArPSAxKSB7XG4gICAgY29uc3QgbGluZSA9IGNvbnRlbnRMaW5lc1tsaW5lSW5kZXhdID8/ICcnO1xuICAgIGNvbnN0IG1hdGNoID0gbGluZS5tYXRjaChDSEVDS0JPWF9QQVRURVJOKTtcbiAgICBpZiAoIW1hdGNoKSBjb250aW51ZTtcblxuICAgIGNvbnN0IG1ldGFkYXRhID0gbWF0Y2hbM10ubWF0Y2goUkVNSU5ERVJfTUVUQURBVEFfUEFUVEVSTik7XG4gICAgY29uc3QgdGl0bGUgPSBtYXRjaFszXS5yZXBsYWNlKC9cXHMqPCEtLVxccyptZW1vcmlhLXJlbWluZGVyOmlkPVtePl0rLS0+XFxzKiQvLCAnJykudHJpbSgpO1xuICAgIGNoZWNrYm94ZXMucHVzaCh7XG4gICAgICBpbmRleDogY2hlY2tib3hlcy5sZW5ndGgsXG4gICAgICBsaW5lSW5kZXg6IHN0YXJ0T2Zmc2V0ICsgbGluZUluZGV4LFxuICAgICAgY2hlY2tlZDogbWF0Y2hbMl0udG9Mb3dlckNhc2UoKSA9PT0gJ3gnLFxuICAgICAgdGl0bGUsXG4gICAgICByZW1pbmRlcklkOiBtZXRhZGF0YT8uWzFdLFxuICAgICAgdXBkYXRlZEF0OiBtZXRhZGF0YT8uWzJdXG4gICAgfSk7XG4gIH1cbiAgcmV0dXJuIGNoZWNrYm94ZXM7XG59XG5cbmZ1bmN0aW9uIHJlcGxhY2VMaW5lUmFuZ2UobGluZXM6IHJlYWRvbmx5IHN0cmluZ1tdLCBzdGFydExpbmU6IG51bWJlciwgZW5kTGluZTogbnVtYmVyLCByZXBsYWNlbWVudDogcmVhZG9ubHkgc3RyaW5nW10sIHRyYWlsaW5nTmV3bGluZTogYm9vbGVhbik6IHN0cmluZyB7XG4gIGNvbnN0IG5leHRMaW5lcyA9IFsuLi5saW5lcy5zbGljZSgwLCBzdGFydExpbmUpLCAuLi5yZXBsYWNlbWVudCwgLi4ubGluZXMuc2xpY2UoZW5kTGluZSldO1xuICByZXR1cm4gam9pbk1hcmtkb3duTGluZXMobmV4dExpbmVzLCB0cmFpbGluZ05ld2xpbmUpO1xufVxuXG5mdW5jdGlvbiBjb2xsYXBzZUV4Y2Vzc0JsYW5rTGluZXNBcm91bmREYXlCb3VuZGFyaWVzKHRleHQ6IHN0cmluZyk6IHN0cmluZyB7XG4gIHJldHVybiB0ZXh0LnJlcGxhY2UoL1xcbns0LH0vZywgJ1xcblxcblxcbicpO1xufVxuXG5mdW5jdGlvbiBzcGxpdE1hcmtkb3duTGluZXModGV4dDogc3RyaW5nKTogcmVhZG9ubHkgc3RyaW5nW10ge1xuICByZXR1cm4gdGV4dC5yZXBsYWNlKC9cXHJcXG4vZywgJ1xcbicpLnNwbGl0KCdcXG4nKTtcbn1cblxuZnVuY3Rpb24gam9pbk1hcmtkb3duTGluZXMobGluZXM6IHJlYWRvbmx5IHN0cmluZ1tdLCB0cmFpbGluZ05ld2xpbmU6IGJvb2xlYW4pOiBzdHJpbmcge1xuICBjb25zdCBqb2luZWQgPSBsaW5lcy5qb2luKCdcXG4nKTtcbiAgcmV0dXJuIHRyYWlsaW5nTmV3bGluZSAmJiBqb2luZWQubGVuZ3RoID4gMCAmJiAham9pbmVkLmVuZHNXaXRoKCdcXG4nKSA/IGAke2pvaW5lZH1cXG5gIDogam9pbmVkO1xufVxuXG5mdW5jdGlvbiBoYXNUcmFpbGluZ05ld2xpbmUodGV4dDogc3RyaW5nKTogYm9vbGVhbiB7XG4gIHJldHVybiB0ZXh0LmVuZHNXaXRoKCdcXG4nKSB8fCB0ZXh0LmVuZHNXaXRoKCdcXHJcXG4nKTtcbn1cblxuZnVuY3Rpb24gbGluZVN0YXJ0T2Zmc2V0KGxpbmVzOiByZWFkb25seSBzdHJpbmdbXSwgbGluZU51bWJlcjogbnVtYmVyKTogbnVtYmVyIHtcbiAgaWYgKGxpbmVOdW1iZXIgPD0gMCkgcmV0dXJuIDA7XG4gIHJldHVybiBsaW5lcy5zbGljZSgwLCBsaW5lTnVtYmVyKS5qb2luKCdcXG4nKS5sZW5ndGggKyAxO1xufVxuXG5mdW5jdGlvbiBtZW1vS2V5KG1lbW86IE1lbW9SZWNvcmQpOiBzdHJpbmcge1xuICByZXR1cm4gYCR7bWVtby5kYXRlfVx1MDAwMCR7bWVtby50aW1lfVx1MDAwMCR7bWVtby5vcmRpbmFsSW5EYXl9XHUwMDAwJHttZW1vLnN0YXJ0TGluZX1gO1xufVxuIiwgImltcG9ydCB0eXBlIHsgU3luY2VkVG9kb1JlZiwgVG9tYnN0b25lUmVmIH0gZnJvbSAnLi4vc3luYy90eXBlcyc7XG5cbmV4cG9ydCBpbnRlcmZhY2UgTWVtb3JpYURyYWZ0U3RhdGUge1xuICByZWFkb25seSBpbnB1dFRleHQ6IHN0cmluZztcbiAgcmVhZG9ubHkgdXBkYXRlZEF0OiBzdHJpbmc7XG59XG5cbmV4cG9ydCBpbnRlcmZhY2UgTWVtb3JpYVJlbWluZGVyc1NldHRpbmdzIHtcbiAgcmVhZG9ubHkgY29tcGFuaW9uVXJsOiBzdHJpbmc7XG4gIHJlYWRvbmx5IGZvbGRlcjogc3RyaW5nO1xuICByZWFkb25seSBwYWlyaW5nVG9rZW46IHN0cmluZztcbiAgcmVhZG9ubHkgcG9sbEludGVydmFsTXM6IG51bWJlcjtcbiAgcmVhZG9ubHkgc3luY0VuYWJsZWQ6IGJvb2xlYW47XG4gIHJlYWRvbmx5IHNvZnREZWxldGU6IGJvb2xlYW47XG4gIHJlYWRvbmx5IG1heFRyYXNoTWVtb3M6IG51bWJlcjtcbiAgcmVhZG9ubHkgZHJhZnRzOiBSZWNvcmQ8c3RyaW5nLCBNZW1vcmlhRHJhZnRTdGF0ZT47XG4gIHJlYWRvbmx5IHBpbm5lZE1lbW9zOiByZWFkb25seSBzdHJpbmdbXTtcbiAgcmVhZG9ubHkgc3RhcnJlZE1lbW9zOiByZWFkb25seSBzdHJpbmdbXTtcbiAgcmVhZG9ubHkgc3luY2VkVG9kb3M6IHJlYWRvbmx5IFN5bmNlZFRvZG9SZWZbXTtcbiAgcmVhZG9ubHkgdG9tYnN0b25lczogcmVhZG9ubHkgVG9tYnN0b25lUmVmW107XG59XG5cbmV4cG9ydCB0eXBlIE11dGFibGVTZXR0aW5nc1BhdGNoID0ge1xuICAtcmVhZG9ubHkgW0tleSBpbiBrZXlvZiBNZW1vcmlhUmVtaW5kZXJzU2V0dGluZ3NdPzogTWVtb3JpYVJlbWluZGVyc1NldHRpbmdzW0tleV07XG59O1xuXG5leHBvcnQgY29uc3QgREVGQVVMVF9TRVRUSU5HUzogTWVtb3JpYVJlbWluZGVyc1NldHRpbmdzID0ge1xuICBjb21wYW5pb25Vcmw6ICdodHRwOi8vMTI3LjAuMC4xOjg3NjUnLFxuICBmb2xkZXI6ICdNZW1vcmlhJyxcbiAgcGFpcmluZ1Rva2VuOiAnJyxcbiAgcG9sbEludGVydmFsTXM6IDUwMDAsXG4gIHN5bmNFbmFibGVkOiBmYWxzZSxcbiAgc29mdERlbGV0ZTogdHJ1ZSxcbiAgbWF4VHJhc2hNZW1vczogMjAwLFxuICBkcmFmdHM6IHt9LFxuICBwaW5uZWRNZW1vczogW10sXG4gIHN0YXJyZWRNZW1vczogW10sXG4gIHN5bmNlZFRvZG9zOiBbXSxcbiAgdG9tYnN0b25lczogW11cbn07XG5cbmV4cG9ydCBmdW5jdGlvbiBub3JtYWxpemVTZXR0aW5ncyh2YWx1ZTogdW5rbm93bik6IE11dGFibGVTZXR0aW5nc1BhdGNoIHtcbiAgaWYgKCFpc1JlY29yZCh2YWx1ZSkpIHJldHVybiB7fTtcblxuICBjb25zdCBzZXR0aW5nczogTXV0YWJsZVNldHRpbmdzUGF0Y2ggPSB7fTtcbiAgaWYgKHR5cGVvZiB2YWx1ZS5jb21wYW5pb25VcmwgPT09ICdzdHJpbmcnKSBzZXR0aW5ncy5jb21wYW5pb25VcmwgPSB2YWx1ZS5jb21wYW5pb25Vcmw7XG4gIGlmICh0eXBlb2YgdmFsdWUuZm9sZGVyID09PSAnc3RyaW5nJykgc2V0dGluZ3MuZm9sZGVyID0gdmFsdWUuZm9sZGVyO1xuICBpZiAodHlwZW9mIHZhbHVlLnBhaXJpbmdUb2tlbiA9PT0gJ3N0cmluZycpIHNldHRpbmdzLnBhaXJpbmdUb2tlbiA9IHZhbHVlLnBhaXJpbmdUb2tlbjtcbiAgaWYgKHR5cGVvZiB2YWx1ZS5wb2xsSW50ZXJ2YWxNcyA9PT0gJ251bWJlcicgJiYgTnVtYmVyLmlzRmluaXRlKHZhbHVlLnBvbGxJbnRlcnZhbE1zKSAmJiB2YWx1ZS5wb2xsSW50ZXJ2YWxNcyA+IDApIHNldHRpbmdzLnBvbGxJbnRlcnZhbE1zID0gdmFsdWUucG9sbEludGVydmFsTXM7XG4gIGlmICh0eXBlb2YgdmFsdWUuc3luY0VuYWJsZWQgPT09ICdib29sZWFuJykgc2V0dGluZ3Muc3luY0VuYWJsZWQgPSB2YWx1ZS5zeW5jRW5hYmxlZDtcbiAgaWYgKHR5cGVvZiB2YWx1ZS5zb2Z0RGVsZXRlID09PSAnYm9vbGVhbicpIHNldHRpbmdzLnNvZnREZWxldGUgPSB2YWx1ZS5zb2Z0RGVsZXRlO1xuICBpZiAodHlwZW9mIHZhbHVlLm1heFRyYXNoTWVtb3MgPT09ICdudW1iZXInICYmIE51bWJlci5pc0ludGVnZXIodmFsdWUubWF4VHJhc2hNZW1vcykgJiYgdmFsdWUubWF4VHJhc2hNZW1vcyA+IDApIHNldHRpbmdzLm1heFRyYXNoTWVtb3MgPSB2YWx1ZS5tYXhUcmFzaE1lbW9zO1xuICBpZiAoaXNSZWNvcmQodmFsdWUuZHJhZnRzKSkgc2V0dGluZ3MuZHJhZnRzID0gbm9ybWFsaXplRHJhZnRzKHZhbHVlLmRyYWZ0cyk7XG4gIGlmIChBcnJheS5pc0FycmF5KHZhbHVlLnBpbm5lZE1lbW9zKSkgc2V0dGluZ3MucGlubmVkTWVtb3MgPSB2YWx1ZS5waW5uZWRNZW1vcy5maWx0ZXIoaXNTdHJpbmdBcnJheUl0ZW0pO1xuICBpZiAoQXJyYXkuaXNBcnJheSh2YWx1ZS5zdGFycmVkTWVtb3MpKSBzZXR0aW5ncy5zdGFycmVkTWVtb3MgPSB2YWx1ZS5zdGFycmVkTWVtb3MuZmlsdGVyKGlzU3RyaW5nQXJyYXlJdGVtKTtcbiAgaWYgKEFycmF5LmlzQXJyYXkodmFsdWUuc3luY2VkVG9kb3MpKSBzZXR0aW5ncy5zeW5jZWRUb2RvcyA9IHZhbHVlLnN5bmNlZFRvZG9zLmZpbHRlcihpc1N5bmNlZFRvZG9SZWYpO1xuICBpZiAoQXJyYXkuaXNBcnJheSh2YWx1ZS50b21ic3RvbmVzKSkgc2V0dGluZ3MudG9tYnN0b25lcyA9IHZhbHVlLnRvbWJzdG9uZXMuZmlsdGVyKGlzVG9tYnN0b25lUmVmKTtcbiAgcmV0dXJuIHNldHRpbmdzO1xufVxuXG5leHBvcnQgZnVuY3Rpb24gd2l0aERyYWZ0KHNldHRpbmdzOiBNZW1vcmlhUmVtaW5kZXJzU2V0dGluZ3MsIGRyYWZ0S2V5OiBzdHJpbmcsIGlucHV0VGV4dDogc3RyaW5nLCB1cGRhdGVkQXQ6IHN0cmluZyk6IE1lbW9yaWFSZW1pbmRlcnNTZXR0aW5ncyB7XG4gIHJldHVybiB7XG4gICAgLi4uc2V0dGluZ3MsXG4gICAgZHJhZnRzOiB7XG4gICAgICAuLi5zZXR0aW5ncy5kcmFmdHMsXG4gICAgICBbZHJhZnRLZXldOiB7IGlucHV0VGV4dCwgdXBkYXRlZEF0IH1cbiAgICB9XG4gIH07XG59XG5cbmV4cG9ydCBmdW5jdGlvbiB3aXRob3V0RHJhZnQoc2V0dGluZ3M6IE1lbW9yaWFSZW1pbmRlcnNTZXR0aW5ncywgZHJhZnRLZXk6IHN0cmluZyk6IE1lbW9yaWFSZW1pbmRlcnNTZXR0aW5ncyB7XG4gIGNvbnN0IHsgW2RyYWZ0S2V5XTogX3JlbW92ZWQsIC4uLmRyYWZ0cyB9ID0gc2V0dGluZ3MuZHJhZnRzO1xuICByZXR1cm4geyAuLi5zZXR0aW5ncywgZHJhZnRzIH07XG59XG5cbmV4cG9ydCBmdW5jdGlvbiBpc1N5bmNlZFRvZG9SZWYodmFsdWU6IHVua25vd24pOiB2YWx1ZSBpcyBTeW5jZWRUb2RvUmVmIHtcbiAgaWYgKCFpc1JlY29yZCh2YWx1ZSkgfHwgdHlwZW9mIHZhbHVlLmlkICE9PSAnc3RyaW5nJyB8fCB0eXBlb2YgdmFsdWUuZmlsZVBhdGggIT09ICdzdHJpbmcnKSByZXR1cm4gZmFsc2U7XG4gIHJldHVybiB0eXBlb2YgdmFsdWUudGl0bGUgPT09ICdzdHJpbmcnXG4gICAgJiYgdHlwZW9mIHZhbHVlLmNvbXBsZXRlZCA9PT0gJ2Jvb2xlYW4nXG4gICAgJiYgdHlwZW9mIHZhbHVlLmxvY2FsVXBkYXRlZEF0ID09PSAnc3RyaW5nJ1xuICAgICYmIHR5cGVvZiB2YWx1ZS5yZW1vdGVVcGRhdGVkQXQgPT09ICdzdHJpbmcnO1xufVxuXG5leHBvcnQgZnVuY3Rpb24gaXNUb21ic3RvbmVSZWYodmFsdWU6IHVua25vd24pOiB2YWx1ZSBpcyBUb21ic3RvbmVSZWYge1xuICByZXR1cm4gaXNSZWNvcmQodmFsdWUpXG4gICAgJiYgdHlwZW9mIHZhbHVlLmlkID09PSAnc3RyaW5nJ1xuICAgICYmIHR5cGVvZiB2YWx1ZS5kZWxldGVkQXQgPT09ICdzdHJpbmcnXG4gICAgJiYgKHZhbHVlLnNvdXJjZSA9PT0gJ21hcmtkb3duJyB8fCB2YWx1ZS5zb3VyY2UgPT09ICdyZW1pbmRlcnMnKTtcbn1cblxuZnVuY3Rpb24gaXNTdHJpbmdBcnJheUl0ZW0odmFsdWU6IHVua25vd24pOiB2YWx1ZSBpcyBzdHJpbmcge1xuICByZXR1cm4gdHlwZW9mIHZhbHVlID09PSAnc3RyaW5nJztcbn1cblxuZnVuY3Rpb24gbm9ybWFsaXplRHJhZnRzKHZhbHVlOiBSZWNvcmQ8c3RyaW5nLCB1bmtub3duPik6IFJlY29yZDxzdHJpbmcsIE1lbW9yaWFEcmFmdFN0YXRlPiB7XG4gIGNvbnN0IGRyYWZ0czogUmVjb3JkPHN0cmluZywgTWVtb3JpYURyYWZ0U3RhdGU+ID0ge307XG4gIGZvciAoY29uc3QgW2tleSwgZHJhZnRdIG9mIE9iamVjdC5lbnRyaWVzKHZhbHVlKSkge1xuICAgIGlmIChpc0RyYWZ0U3RhdGUoZHJhZnQpKSBkcmFmdHNba2V5XSA9IGRyYWZ0O1xuICB9XG4gIHJldHVybiBkcmFmdHM7XG59XG5cbmZ1bmN0aW9uIGlzRHJhZnRTdGF0ZSh2YWx1ZTogdW5rbm93bik6IHZhbHVlIGlzIE1lbW9yaWFEcmFmdFN0YXRlIHtcbiAgcmV0dXJuIGlzUmVjb3JkKHZhbHVlKVxuICAgICYmIHR5cGVvZiB2YWx1ZS5pbnB1dFRleHQgPT09ICdzdHJpbmcnXG4gICAgJiYgdHlwZW9mIHZhbHVlLnVwZGF0ZWRBdCA9PT0gJ3N0cmluZyc7XG59XG5cbmV4cG9ydCBmdW5jdGlvbiBpc1JlY29yZCh2YWx1ZTogdW5rbm93bik6IHZhbHVlIGlzIFJlY29yZDxzdHJpbmcsIHVua25vd24+IHtcbiAgcmV0dXJuIHR5cGVvZiB2YWx1ZSA9PT0gJ29iamVjdCcgJiYgdmFsdWUgIT09IG51bGw7XG59XG4iLCAiaW1wb3J0IHsgaXNSZWNvcmQgfSBmcm9tICcuLi9zZXR0aW5ncy9zZXR0aW5ncyc7XG5pbXBvcnQgdHlwZSB7IENvbXBhbmlvbkhlYWx0aCwgQ29tcGFuaW9uVG9kb1N0YXRlIH0gZnJvbSAnLi90eXBlcyc7XG5cbmV4cG9ydCBmdW5jdGlvbiBpc0NvbXBhbmlvbkhlYWx0aCh2YWx1ZTogdW5rbm93bik6IHZhbHVlIGlzIENvbXBhbmlvbkhlYWx0aCB7XG4gIHJldHVybiBpc1JlY29yZCh2YWx1ZSlcbiAgICAmJiB0eXBlb2YgdmFsdWUub2sgPT09ICdib29sZWFuJ1xuICAgICYmIHR5cGVvZiB2YWx1ZS5saXN0TmFtZSA9PT0gJ3N0cmluZydcbiAgICAmJiB0eXBlb2YgdmFsdWUua25vd25Ub2RvcyA9PT0gJ251bWJlcidcbiAgICAmJiB0eXBlb2YgdmFsdWUudG9tYnN0b25lcyA9PT0gJ251bWJlcic7XG59XG5cbmV4cG9ydCBmdW5jdGlvbiBpc0NvbXBhbmlvblRvZG9TdGF0ZSh2YWx1ZTogdW5rbm93bik6IHZhbHVlIGlzIENvbXBhbmlvblRvZG9TdGF0ZSB7XG4gIHJldHVybiBpc1JlY29yZCh2YWx1ZSlcbiAgICAmJiB0eXBlb2YgdmFsdWUuaWQgPT09ICdzdHJpbmcnXG4gICAgJiYgdHlwZW9mIHZhbHVlLnRpdGxlID09PSAnc3RyaW5nJ1xuICAgICYmIHR5cGVvZiB2YWx1ZS5jb21wbGV0ZWQgPT09ICdib29sZWFuJ1xuICAgICYmIHR5cGVvZiB2YWx1ZS51cGRhdGVkQXQgPT09ICdzdHJpbmcnXG4gICAgJiYgdHlwZW9mIHZhbHVlLmRlbGV0ZWQgPT09ICdib29sZWFuJ1xuICAgICYmICh2YWx1ZS5kZWxldGVkQXQgPT09IHVuZGVmaW5lZCB8fCB0eXBlb2YgdmFsdWUuZGVsZXRlZEF0ID09PSAnc3RyaW5nJylcbiAgICAmJiAodmFsdWUuZHVlRGF0ZSA9PT0gdW5kZWZpbmVkIHx8IHR5cGVvZiB2YWx1ZS5kdWVEYXRlID09PSAnc3RyaW5nJylcbiAgICAmJiAodmFsdWUuY3JlYXRpb25EYXRlID09PSB1bmRlZmluZWQgfHwgdHlwZW9mIHZhbHVlLmNyZWF0aW9uRGF0ZSA9PT0gJ3N0cmluZycpO1xufVxuIiwgImV4cG9ydCBpbnRlcmZhY2UgTWFya2Rvd25TeW5jZWRUb2RvIHtcbiAgcmVhZG9ubHkgaWQ6IHN0cmluZztcbiAgcmVhZG9ubHkgZmlsZVBhdGg6IHN0cmluZztcbiAgcmVhZG9ubHkgZGF0ZTogc3RyaW5nO1xuICByZWFkb25seSB0aW1lOiBzdHJpbmc7XG4gIHJlYWRvbmx5IHRpdGxlOiBzdHJpbmc7XG4gIHJlYWRvbmx5IGNvbXBsZXRlZDogYm9vbGVhbjtcbiAgcmVhZG9ubHkgdXBkYXRlZEF0OiBzdHJpbmc7XG4gIHJlYWRvbmx5IGZ1bGxMaW5lOiBzdHJpbmc7XG59XG5cbmV4cG9ydCBpbnRlcmZhY2UgRW5yb2xsZWRUb2RvRHJhZnQge1xuICByZWFkb25seSBpZDogc3RyaW5nO1xuICByZWFkb25seSB0aXRsZTogc3RyaW5nO1xuICByZWFkb25seSBjb21wbGV0ZWQ6IGJvb2xlYW47XG4gIHJlYWRvbmx5IHVwZGF0ZWRBdDogc3RyaW5nO1xufVxuXG5leHBvcnQgaW50ZXJmYWNlIEVucm9sbENoZWNrYm94VG9kb3NSZXN1bHQge1xuICByZWFkb25seSBjb250ZW50OiBzdHJpbmc7XG4gIHJlYWRvbmx5IHRvZG9zOiByZWFkb25seSBFbnJvbGxlZFRvZG9EcmFmdFtdO1xufVxuXG5leHBvcnQgaW50ZXJmYWNlIEVucm9sbGVkVG9kb0xpbmUgZXh0ZW5kcyBFbnJvbGxlZFRvZG9EcmFmdCB7XG4gIHJlYWRvbmx5IGRhdGU6IHN0cmluZztcbiAgcmVhZG9ubHkgdGltZTogc3RyaW5nO1xuICByZWFkb25seSBmaWxlUGF0aDogc3RyaW5nO1xufVxuXG5jb25zdCBSRU1JTkRFUl9NRVRBREFUQV9QQVRURVJOID0gL1xccyo8IS0tXFxzKm1lbW9yaWEtcmVtaW5kZXI6aWQ9W14+XSstLT5cXHMqJC87XG5jb25zdCBDSEVDS0JPWF9MSU5FX1BBVFRFUk4gPSAvXihcXHMqKS1cXHMrXFxbKFsgeFhdKV1cXHMrKC4qPylcXHMqJC87XG5cbmV4cG9ydCBmdW5jdGlvbiBwYXJzZVN5bmNlZFRvZG9zKHRleHQ6IHN0cmluZywgZmlsZVBhdGg6IHN0cmluZyk6IHJlYWRvbmx5IE1hcmtkb3duU3luY2VkVG9kb1tdIHtcbiAgY29uc3QgdG9kb3M6IE1hcmtkb3duU3luY2VkVG9kb1tdID0gW107XG4gIGNvbnN0IGxpbmVzID0gdGV4dC5zcGxpdCgnXFxuJyk7XG4gIGxldCBjdXJyZW50RGF0ZSA9ICcnO1xuICBsZXQgY3VycmVudFRpbWUgPSAnMDA6MDAnO1xuXG4gIGZvciAoY29uc3QgbGluZSBvZiBsaW5lcykge1xuICAgIGNvbnN0IGRheU1hdGNoID0gbGluZS5tYXRjaCgvXiMjXFxzKyhcXGR7NH0tXFxkezJ9LVxcZHsyfSlcXGIvKTtcbiAgICBpZiAoZGF5TWF0Y2gpIGN1cnJlbnREYXRlID0gZGF5TWF0Y2hbMV07XG5cbiAgICBjb25zdCB0aW1lTWF0Y2ggPSBsaW5lLm1hdGNoKC9eLVxccysoXFxkezJ9OlxcZHsyfSlcXHMqJC8pO1xuICAgIGlmICh0aW1lTWF0Y2gpIGN1cnJlbnRUaW1lID0gdGltZU1hdGNoWzFdO1xuXG4gICAgY29uc3QgdG9kbyA9IHBhcnNlVG9kb0xpbmUobGluZSk7XG4gICAgaWYgKHRvZG8gJiYgY3VycmVudERhdGUpIHRvZG9zLnB1c2goeyAuLi50b2RvLCBmaWxlUGF0aCwgZGF0ZTogY3VycmVudERhdGUsIHRpbWU6IGN1cnJlbnRUaW1lLCBmdWxsTGluZTogbGluZSB9KTtcbiAgfVxuICByZXR1cm4gdG9kb3M7XG59XG5cbmV4cG9ydCBmdW5jdGlvbiBwYXJzZVRvZG9MaW5lKGxpbmU6IHN0cmluZyk6IE9taXQ8TWFya2Rvd25TeW5jZWRUb2RvLCAnZmlsZVBhdGgnIHwgJ2RhdGUnIHwgJ3RpbWUnIHwgJ2Z1bGxMaW5lJz4gfCBudWxsIHtcbiAgY29uc3QgbWF0Y2ggPSBsaW5lLm1hdGNoKC9eKFxccyopLVxccytcXFsoWyB4WF0pXVxccysoLio/KVxccyo8IS0tXFxzKm1lbW9yaWEtcmVtaW5kZXI6aWQ9KFteXFxzPl0rKSg/Olxccyt1cGRhdGVkQXQ9KFteXFxzPl0rKSk/XFxzKi0tPlxccyokLyk7XG4gIGlmICghbWF0Y2gpIHJldHVybiBudWxsO1xuICByZXR1cm4ge1xuICAgIGlkOiBtYXRjaFs0XSxcbiAgICB0aXRsZTogbWF0Y2hbM10udHJpbSgpLFxuICAgIGNvbXBsZXRlZDogbWF0Y2hbMl0udG9Mb3dlckNhc2UoKSA9PT0gJ3gnLFxuICAgIHVwZGF0ZWRBdDogbWF0Y2hbNV0gPz8gJydcbiAgfTtcbn1cblxuZXhwb3J0IGZ1bmN0aW9uIHJlcGxhY2VTeW5jZWRUb2RvTGluZSh0ZXh0OiBzdHJpbmcsIGlkOiBzdHJpbmcsIHBhdGNoOiB7IHJlYWRvbmx5IHRpdGxlOiBzdHJpbmc7IHJlYWRvbmx5IGNvbXBsZXRlZDogYm9vbGVhbjsgcmVhZG9ubHkgdXBkYXRlZEF0OiBzdHJpbmcgfSk6IHN0cmluZyB7XG4gIGNvbnN0IGxpbmVzID0gdGV4dC5zcGxpdCgnXFxuJyk7XG4gIGNvbnN0IHJlcGxhY2VkID0gbGluZXMubWFwKGxpbmUgPT4ge1xuICAgIGlmIChwYXJzZVRvZG9MaW5lKGxpbmUpPy5pZCAhPT0gaWQpIHJldHVybiBsaW5lO1xuICAgIGNvbnN0IGluZGVudCA9IGxpbmUubWF0Y2goL14oXFxzKiktLyk/LlsxXSA/PyAnICAnO1xuICAgIHJldHVybiBgJHtpbmRlbnR9JHtmb3JtYXRUb2RvTGluZShwYXRjaC50aXRsZSwgcGF0Y2guY29tcGxldGVkLCBpZCwgcGF0Y2gudXBkYXRlZEF0KX1gO1xuICB9KTtcbiAgcmV0dXJuIHJlcGxhY2VkLmpvaW4oJ1xcbicpO1xufVxuXG5leHBvcnQgZnVuY3Rpb24gcmVtb3ZlU3luY2VkVG9kb0xpbmUodGV4dDogc3RyaW5nLCBpZDogc3RyaW5nKTogc3RyaW5nIHtcbiAgY29uc3QgbGluZXMgPSB0ZXh0LnNwbGl0KCdcXG4nKTtcbiAgY29uc3QgZmlsdGVyZWQgPSBsaW5lcy5maWx0ZXIobGluZSA9PiBwYXJzZVRvZG9MaW5lKGxpbmUpPy5pZCAhPT0gaWQpO1xuICByZXR1cm4gZmlsdGVyZWQuam9pbignXFxuJyk7XG59XG5cbmV4cG9ydCBmdW5jdGlvbiBzdHJpcFN5bmNlZFRvZG9NZXRhZGF0YSh0ZXh0OiBzdHJpbmcpOiBzdHJpbmcge1xuICBjb25zdCBsaW5lcyA9IHRleHQuc3BsaXQoJ1xcbicpO1xuICByZXR1cm4gbGluZXMubWFwKGxpbmUgPT4gKHBhcnNlVG9kb0xpbmUobGluZSkgPyBsaW5lLnJlcGxhY2UoUkVNSU5ERVJfTUVUQURBVEFfUEFUVEVSTiwgJycpIDogbGluZSkpLmpvaW4oJ1xcbicpO1xufVxuXG5leHBvcnQgZnVuY3Rpb24gZm9ybWF0VG9kb0xpbmUodGl0bGU6IHN0cmluZywgY29tcGxldGVkOiBib29sZWFuLCBpZDogc3RyaW5nLCB1cGRhdGVkQXQ6IHN0cmluZyk6IHN0cmluZyB7XG4gIHJldHVybiBgLSBbJHtjb21wbGV0ZWQgPyAneCcgOiAnICd9XSAke3Nhbml0aXplVG9kb1RpdGxlKHRpdGxlKX0gPCEtLSBtZW1vcmlhLXJlbWluZGVyOmlkPSR7aWR9IHVwZGF0ZWRBdD0ke3VwZGF0ZWRBdH0gLS0+YDtcbn1cblxuZXhwb3J0IGZ1bmN0aW9uIGVucm9sbENoZWNrYm94VG9kb3MoY29udGVudDogc3RyaW5nLCBjcmVhdGVJZDogKCkgPT4gc3RyaW5nLCBjcmVhdGVVcGRhdGVkQXQ6ICgpID0+IHN0cmluZyk6IEVucm9sbENoZWNrYm94VG9kb3NSZXN1bHQge1xuICBjb25zdCB0b2RvczogRW5yb2xsZWRUb2RvRHJhZnRbXSA9IFtdO1xuICBjb25zdCBsaW5lcyA9IGNvbnRlbnQuc3BsaXQoL1xccj9cXG4vKTtcbiAgY29uc3QgdXBkYXRlZExpbmVzID0gbGluZXMubWFwKGxpbmUgPT4ge1xuICAgIGlmIChwYXJzZVRvZG9MaW5lKGxpbmUpKSByZXR1cm4gbGluZTtcblxuICAgIGNvbnN0IG1hdGNoID0gbGluZS5tYXRjaChDSEVDS0JPWF9MSU5FX1BBVFRFUk4pO1xuICAgIGlmICghbWF0Y2gpIHJldHVybiBsaW5lO1xuXG4gICAgY29uc3QgdGl0bGUgPSBzYW5pdGl6ZVRvZG9UaXRsZShtYXRjaFszXSk7XG4gICAgaWYgKCF0aXRsZSkgcmV0dXJuIGxpbmU7XG5cbiAgICBjb25zdCBpZCA9IGNyZWF0ZUlkKCk7XG4gICAgY29uc3QgdXBkYXRlZEF0ID0gY3JlYXRlVXBkYXRlZEF0KCk7XG4gICAgY29uc3QgY29tcGxldGVkID0gbWF0Y2hbMl0udG9Mb3dlckNhc2UoKSA9PT0gJ3gnO1xuICAgIHRvZG9zLnB1c2goeyBpZCwgdGl0bGUsIGNvbXBsZXRlZCwgdXBkYXRlZEF0IH0pO1xuICAgIHJldHVybiBgJHttYXRjaFsxXX0ke2Zvcm1hdFRvZG9MaW5lKHRpdGxlLCBjb21wbGV0ZWQsIGlkLCB1cGRhdGVkQXQpfWA7XG4gIH0pO1xuXG4gIHJldHVybiB7IGNvbnRlbnQ6IHVwZGF0ZWRMaW5lcy5qb2luKCdcXG4nKSwgdG9kb3MgfTtcbn1cblxuZXhwb3J0IGZ1bmN0aW9uIHNhbml0aXplVG9kb1RpdGxlKHRpdGxlOiBzdHJpbmcpOiBzdHJpbmcge1xuICByZXR1cm4gdGl0bGUucmVwbGFjZSgvW1xcclxcbl0rL2csICcgJykucmVwbGFjZSgvXFxzKy9nLCAnICcpLnRyaW0oKTtcbn1cblxuZXhwb3J0IGZ1bmN0aW9uIGFwcGVuZFRvRGF5KHRleHQ6IHN0cmluZywgZGF0ZTogc3RyaW5nLCBibG9jazogc3RyaW5nKTogc3RyaW5nIHtcbiAgY29uc3Qgbm9ybWFsaXplZCA9IHRleHQudHJpbUVuZCgpO1xuICBjb25zdCBkYXlQYXR0ZXJuID0gbmV3IFJlZ0V4cChgXiMjICR7ZXNjYXBlUmVnRXhwKGRhdGUpfSAuKiRgLCAnbScpO1xuICBjb25zdCBkYXlNYXRjaCA9IG5vcm1hbGl6ZWQubWF0Y2goZGF5UGF0dGVybik7XG5cbiAgaWYgKCFkYXlNYXRjaCB8fCBkYXlNYXRjaC5pbmRleCA9PT0gdW5kZWZpbmVkKSByZXR1cm4gYCR7bm9ybWFsaXplZH1cXG5cXG4jIyAke2RhdGV9ICR7d2Vla2RheVpoKGRhdGUpfVxcblxcbiR7YmxvY2t9XFxuYDtcblxuICBjb25zdCBuZXh0RGF5UGF0dGVybiA9IC9eIyMgXFxkezR9LVxcZHsyfS1cXGR7Mn0gLiokL2dtO1xuICBuZXh0RGF5UGF0dGVybi5sYXN0SW5kZXggPSBkYXlNYXRjaC5pbmRleCArIGRheU1hdGNoWzBdLmxlbmd0aDtcbiAgY29uc3QgbmV4dERheSA9IG5leHREYXlQYXR0ZXJuLmV4ZWMobm9ybWFsaXplZCk7XG4gIGNvbnN0IGluc2VydEF0ID0gbmV4dERheT8uaW5kZXggPz8gbm9ybWFsaXplZC5sZW5ndGg7XG4gIGNvbnN0IGJlZm9yZSA9IG5vcm1hbGl6ZWQuc2xpY2UoMCwgaW5zZXJ0QXQpLnRyaW1FbmQoKTtcbiAgY29uc3QgYWZ0ZXIgPSBub3JtYWxpemVkLnNsaWNlKGluc2VydEF0KS50cmltU3RhcnQoKTtcbiAgY29uc3Qgam9pbmVkID0gYCR7YmVmb3JlfVxcblxcbiR7YmxvY2t9XFxuYDtcbiAgcmV0dXJuIGFmdGVyID8gYCR7am9pbmVkfVxcbiR7YWZ0ZXJ9XFxuYCA6IGpvaW5lZDtcbn1cblxuZXhwb3J0IGZ1bmN0aW9uIGZvcm1hdERhdGUoZGF0ZTogRGF0ZSk6IHN0cmluZyB7XG4gIGNvbnN0IHllYXIgPSBkYXRlLmdldEZ1bGxZZWFyKCk7XG4gIGNvbnN0IG1vbnRoID0gU3RyaW5nKGRhdGUuZ2V0TW9udGgoKSArIDEpLnBhZFN0YXJ0KDIsICcwJyk7XG4gIGNvbnN0IGRheSA9IFN0cmluZyhkYXRlLmdldERhdGUoKSkucGFkU3RhcnQoMiwgJzAnKTtcbiAgcmV0dXJuIGAke3llYXJ9LSR7bW9udGh9LSR7ZGF5fWA7XG59XG5cbmV4cG9ydCBmdW5jdGlvbiBmb3JtYXRUaW1lKGRhdGU6IERhdGUpOiBzdHJpbmcge1xuICBjb25zdCBob3VycyA9IFN0cmluZyhkYXRlLmdldEhvdXJzKCkpLnBhZFN0YXJ0KDIsICcwJyk7XG4gIGNvbnN0IG1pbnV0ZXMgPSBTdHJpbmcoZGF0ZS5nZXRNaW51dGVzKCkpLnBhZFN0YXJ0KDIsICcwJyk7XG4gIHJldHVybiBgJHtob3Vyc306JHttaW51dGVzfWA7XG59XG5cbmV4cG9ydCBpbnRlcmZhY2UgSW5ib3VuZFBsYWNlbWVudCB7XG4gIHJlYWRvbmx5IGRhdGU6IHN0cmluZztcbiAgcmVhZG9ubHkgdGltZTogc3RyaW5nO1xufVxuXG4vKipcbiAqIFBpY2tzIHRoZSBZWVlZLU1NLUREIC8gSEg6TU0gYW4gaW5ib3VuZCAoUmVtaW5kZXJzIC0+IE1lbW9yaWEpIHRvZG8gbGFuZHMgb24uXG4gKiBQcmVjZWRlbmNlOiBkdWUgZGF0ZSAod2l0aCBpdHMgdGltZSkgLT4gcmVtaW5kZXIgY3JlYXRpb24gZGF0ZSAtPiBzeW5jLW5vdy5cbiAqIEludmFsaWQvdW5wYXJzZWFibGUgSVNPIHN0cmluZ3MgYXJlIHNraXBwZWQgc28gYSBtYWxmb3JtZWQgYm91bmRhcnkgdmFsdWVcbiAqIGZhbGxzIHRocm91Z2ggdG8gdGhlIG5leHQgc291cmNlIHJhdGhlciB0aGFuIHByb2R1Y2luZyBOYU4gcGxhY2VtZW50LlxuICovXG5leHBvcnQgZnVuY3Rpb24gcGlja0luYm91bmRQbGFjZW1lbnQoXG4gIGR1ZURhdGU6IHN0cmluZyB8IHVuZGVmaW5lZCxcbiAgY3JlYXRpb25EYXRlOiBzdHJpbmcgfCB1bmRlZmluZWQsXG4gIG5vdzogRGF0ZVxuKTogSW5ib3VuZFBsYWNlbWVudCB7XG4gIGNvbnN0IGR1ZSA9IHBhcnNlVmFsaWREYXRlKGR1ZURhdGUpO1xuICBpZiAoZHVlKSByZXR1cm4geyBkYXRlOiBmb3JtYXREYXRlKGR1ZSksIHRpbWU6IGZvcm1hdFRpbWUoZHVlKSB9O1xuXG4gIGNvbnN0IGNyZWF0ZWQgPSBwYXJzZVZhbGlkRGF0ZShjcmVhdGlvbkRhdGUpO1xuICBpZiAoY3JlYXRlZCkgcmV0dXJuIHsgZGF0ZTogZm9ybWF0RGF0ZShjcmVhdGVkKSwgdGltZTogZm9ybWF0VGltZShjcmVhdGVkKSB9O1xuXG4gIHJldHVybiB7IGRhdGU6IGZvcm1hdERhdGUobm93KSwgdGltZTogZm9ybWF0VGltZShub3cpIH07XG59XG5cbmZ1bmN0aW9uIHBhcnNlVmFsaWREYXRlKHZhbHVlOiBzdHJpbmcgfCB1bmRlZmluZWQpOiBEYXRlIHwgbnVsbCB7XG4gIGlmICghdmFsdWUpIHJldHVybiBudWxsO1xuICBjb25zdCBwYXJzZWQgPSBuZXcgRGF0ZSh2YWx1ZSk7XG4gIHJldHVybiBOdW1iZXIuaXNOYU4ocGFyc2VkLmdldFRpbWUoKSkgPyBudWxsIDogcGFyc2VkO1xufVxuXG5leHBvcnQgZnVuY3Rpb24gd2Vla2RheVpoKGRhdGU6IHN0cmluZyk6IHN0cmluZyB7XG4gIGNvbnN0IGxhYmVscyA9IFsnXHU1NDY4XHU2NUU1JywgJ1x1NTQ2OFx1NEUwMCcsICdcdTU0NjhcdTRFOEMnLCAnXHU1NDY4XHU0RTA5JywgJ1x1NTQ2OFx1NTZEQicsICdcdTU0NjhcdTRFOTQnLCAnXHU1NDY4XHU1MTZEJ107XG4gIGNvbnN0IHBhcnNlZCA9IG5ldyBEYXRlKGAke2RhdGV9VDAwOjAwOjAwYCk7XG4gIHJldHVybiBsYWJlbHNbcGFyc2VkLmdldERheSgpXTtcbn1cblxuZnVuY3Rpb24gZXNjYXBlUmVnRXhwKHZhbHVlOiBzdHJpbmcpOiBzdHJpbmcge1xuICByZXR1cm4gdmFsdWUucmVwbGFjZSgvWy4qKz9eJHt9KCl8W1xcXVxcXFxdL2csICdcXFxcJCYnKTtcbn1cbiIsICJpbXBvcnQgeyBJdGVtVmlldywgTWFya2Rvd25SZW5kZXJlciwgTW9kYWwsIE5vdGljZSwgUGxhdGZvcm0sIFRGaWxlLCBURm9sZGVyLCBXb3Jrc3BhY2VMZWFmLCBzZXRJY29uIH0gZnJvbSAnb2JzaWRpYW4nO1xuaW1wb3J0IHsgTUVNT1JJQV9SRUNPTlNUUlVDVElPTl9WSUVXX1RZUEUgfSBmcm9tICcuLi9hcHAvY29uc3RhbnRzJztcbmltcG9ydCB7XG4gIGFwcGVuZE1lbW9Ub1llYXIsXG4gIGFwcGVuZFRyYXNoQmxvY2ssXG4gIGNyZWF0ZVllYXJNYXJrZG93bixcbiAgZGVsZXRlTWVtb1RvVHJhc2gsXG4gIHBhcnNlWWVhck1hcmtkb3duLFxuICByZXBsYWNlTWVtb0NvbnRlbnQsXG4gIHRvZ2dsZU1lbW9DaGVja2JveFxufSBmcm9tICcuLi9kYXRhL21lbW9yaWFNYXJrZG93bic7XG5pbXBvcnQgdHlwZSB7IERheVJlY29yZCwgTWVtb1JlY29yZCB9IGZyb20gJy4uL2RhdGEvbWVtb3JpYU1hcmtkb3duJztcbmltcG9ydCB7IHdpdGhEcmFmdCwgd2l0aG91dERyYWZ0IH0gZnJvbSAnLi4vc2V0dGluZ3Mvc2V0dGluZ3MnO1xuaW1wb3J0IHR5cGUgTWVtb3JpYVJlbWluZGVyc1BsdWdpbiBmcm9tICcuLi9tYWluJztcblxuY29uc3QgRFJBRlRfS0VZID0gJ21haW4tdmlldyc7XG5jb25zdCBFTVBUWV9NRU1PX1RFWFQgPSAnXHU4RkQ4XHU2Q0ExXHU2NzA5XHU3QjE0XHU4QkIwXHUzMDAyJztcbmNvbnN0IExPTkdfUFJFU1NfTVMgPSA1NTA7XG5cbnR5cGUgUHJlc2V0RmlsdGVyID0gJ2FsbCcgfCAncGlubmVkJyB8ICdzdGFycmVkJyB8ICd0b2RheScgfCAnd2VlaycgfCAndG9kbycgfCAncmV2aWV3JyB8ICd1bnRhZ2dlZCcgfCAnaW1hZ2VzJyB8ICdsaW5rcyc7XG50eXBlIENhbGVuZGFyTW9kZSA9ICdoZWF0bWFwJyB8ICdtb250aCc7XG5cbnR5cGUgQWN0aXZlRmlsdGVyID1cbiAgfCB7IHJlYWRvbmx5IGtpbmQ6ICdwcmVzZXQnOyByZWFkb25seSB2YWx1ZTogUHJlc2V0RmlsdGVyIH1cbiAgfCB7IHJlYWRvbmx5IGtpbmQ6ICd5ZWFyJzsgcmVhZG9ubHkgdmFsdWU6IHN0cmluZyB9XG4gIHwgeyByZWFkb25seSBraW5kOiAnZGF0ZSc7IHJlYWRvbmx5IHZhbHVlOiBzdHJpbmcgfVxuICB8IHsgcmVhZG9ubHkga2luZDogJ3RhZyc7IHJlYWRvbmx5IHZhbHVlOiBzdHJpbmcgfTtcblxuaW50ZXJmYWNlIFJlbmRlcmVkTWVtbyBleHRlbmRzIE1lbW9SZWNvcmQge1xuICByZWFkb25seSBmaWxlUGF0aDogc3RyaW5nO1xuICByZWFkb25seSBpZGVudGl0eTogc3RyaW5nO1xuICByZWFkb25seSBwaW5uZWQ6IGJvb2xlYW47XG4gIHJlYWRvbmx5IHN0YXJyZWQ6IGJvb2xlYW47XG59XG5cbmludGVyZmFjZSBSZW5kZXJlZERheSBleHRlbmRzIERheVJlY29yZCB7XG4gIHJlYWRvbmx5IGZpbGVQYXRoOiBzdHJpbmc7XG4gIHJlYWRvbmx5IG1lbW9zOiByZWFkb25seSBSZW5kZXJlZE1lbW9bXTtcbn1cblxuaW50ZXJmYWNlIE1lbW9TdGF0cyB7XG4gIHJlYWRvbmx5IG1lbW9Db3VudDogbnVtYmVyO1xuICByZWFkb25seSBkYXlDb3VudDogbnVtYmVyO1xuICByZWFkb25seSB0YWdDb3VudDogbnVtYmVyO1xuICByZWFkb25seSB0b2RvQ291bnQ6IG51bWJlcjtcbiAgcmVhZG9ubHkgb3BlblRvZG9Db3VudDogbnVtYmVyO1xuICByZWFkb25seSBkb25lVG9kb0NvdW50OiBudW1iZXI7XG4gIHJlYWRvbmx5IHBpbm5lZENvdW50OiBudW1iZXI7XG4gIHJlYWRvbmx5IHN0YXJyZWRDb3VudDogbnVtYmVyO1xuICByZWFkb25seSB0b2RheUNvdW50OiBudW1iZXI7XG4gIHJlYWRvbmx5IHdlZWtDb3VudDogbnVtYmVyO1xuICByZWFkb25seSByZXZpZXdDb3VudDogbnVtYmVyO1xuICByZWFkb25seSB1bnRhZ2dlZENvdW50OiBudW1iZXI7XG4gIHJlYWRvbmx5IGltYWdlQ291bnQ6IG51bWJlcjtcbiAgcmVhZG9ubHkgbGlua0NvdW50OiBudW1iZXI7XG4gIHJlYWRvbmx5IHllYXJzOiByZWFkb25seSBzdHJpbmdbXTtcbiAgcmVhZG9ubHkgdGFnczogcmVhZG9ubHkgc3RyaW5nW107XG4gIHJlYWRvbmx5IGNvdW50c0J5WWVhcjogUmVhZG9ubHlNYXA8c3RyaW5nLCBudW1iZXI+O1xuICByZWFkb25seSBjb3VudHNCeURhdGU6IFJlYWRvbmx5TWFwPHN0cmluZywgbnVtYmVyPjtcbiAgcmVhZG9ubHkgY291bnRzQnlUYWc6IFJlYWRvbmx5TWFwPHN0cmluZywgbnVtYmVyPjtcbn1cblxuZXhwb3J0IGNsYXNzIE1lbW9yaWFSZWNvbnN0cnVjdGlvblZpZXcgZXh0ZW5kcyBJdGVtVmlldyB7XG4gIHByaXZhdGUgcm9vdEVsPzogSFRNTEVsZW1lbnQ7XG4gIHByaXZhdGUgc2lkZWJhckVsPzogSFRNTEVsZW1lbnQ7XG4gIHByaXZhdGUgbGlzdEVsPzogSFRNTEVsZW1lbnQ7XG4gIHByaXZhdGUgaW5wdXRDYXJkRWw/OiBIVE1MRWxlbWVudDtcbiAgcHJpdmF0ZSBpbnB1dEVsPzogSFRNTFRleHRBcmVhRWxlbWVudDtcbiAgcHJpdmF0ZSB0YWdTdWdnZXN0aW9uc0VsPzogSFRNTEVsZW1lbnQ7XG4gIHByaXZhdGUgZHJhZnRTYXZlVGltZXI6IG51bWJlciB8IG51bGwgPSBudWxsO1xuICBwcml2YXRlIHJlbmRlcmVkRGF5czogcmVhZG9ubHkgUmVuZGVyZWREYXlbXSA9IFtdO1xuICBwcml2YXRlIHNlYXJjaFF1ZXJ5ID0gJyc7XG4gIHByaXZhdGUgYWN0aXZlRmlsdGVyOiBBY3RpdmVGaWx0ZXIgPSB7IGtpbmQ6ICdwcmVzZXQnLCB2YWx1ZTogJ2FsbCcgfTtcbiAgcHJpdmF0ZSBjYWxlbmRhck1vZGU6IENhbGVuZGFyTW9kZSA9ICdoZWF0bWFwJztcbiAgcHJpdmF0ZSBlZGl0aW5nTWVtbzogUmVuZGVyZWRNZW1vIHwgbnVsbCA9IG51bGw7XG4gIHByaXZhdGUgcmVuZGVyVmVyc2lvbiA9IDA7XG4gIHByaXZhdGUgcmVhZG9ubHkgbG9uZ1ByZXNzVGltZXJzID0gbmV3IFNldDxudW1iZXI+KCk7XG5cbiAgY29uc3RydWN0b3IobGVhZjogV29ya3NwYWNlTGVhZiwgcHJpdmF0ZSByZWFkb25seSBwbHVnaW46IE1lbW9yaWFSZW1pbmRlcnNQbHVnaW4pIHtcbiAgICBzdXBlcihsZWFmKTtcbiAgICB0aGlzLnJlZ2lzdGVyKCgpID0+IHRoaXMuY2xlYXJEcmFmdFNhdmVUaW1lcigpKTtcbiAgICB0aGlzLnJlZ2lzdGVyKCgpID0+IHRoaXMuY2xlYXJMb25nUHJlc3NUaW1lcnMoKSk7XG4gIH1cblxuICBnZXRWaWV3VHlwZSgpOiBzdHJpbmcge1xuICAgIHJldHVybiBNRU1PUklBX1JFQ09OU1RSVUNUSU9OX1ZJRVdfVFlQRTtcbiAgfVxuXG4gIGdldERpc3BsYXlUZXh0KCk6IHN0cmluZyB7XG4gICAgcmV0dXJuICdNZW1vcmlhJztcbiAgfVxuXG4gIGdldEljb24oKTogc3RyaW5nIHtcbiAgICByZXR1cm4gJ2ZlYXRoZXInO1xuICB9XG5cbiAgYXN5bmMgb25PcGVuKCk6IFByb21pc2U8dm9pZD4ge1xuICAgIHRoaXMucmVuZGVyU2hlbGwoKTtcbiAgICBhd2FpdCB0aGlzLnJlbG9hZE1lbW9zKCk7XG4gIH1cblxuICBhc3luYyBvbkNsb3NlKCk6IFByb21pc2U8dm9pZD4ge1xuICAgIHRoaXMuZmx1c2hEcmFmdFNhdmUoKTtcbiAgICB0aGlzLmNsZWFyRHJhZnRTYXZlVGltZXIoKTtcbiAgICB0aGlzLmNsZWFyTG9uZ1ByZXNzVGltZXJzKCk7XG4gICAgdGhpcy5jb250ZW50RWwuZW1wdHkoKTtcbiAgfVxuXG4gIHByaXZhdGUgcmVuZGVyU2hlbGwoKTogdm9pZCB7XG4gICAgY29uc3QgeyBjb250ZW50RWwgfSA9IHRoaXM7XG4gICAgY29udGVudEVsLmVtcHR5KCk7XG4gICAgY29udGVudEVsLmFkZENsYXNzKCdtZW1vcmlhLXJvb3QnKTtcbiAgICBjb250ZW50RWwuYWRkQ2xhc3MoJ21lbW9yaWEtcmVtaW5kZXJzLXJlY29uc3RydWN0aW9uLXJvb3QnKTtcbiAgICBjb250ZW50RWwudG9nZ2xlQ2xhc3MoJ2lzLW1vYmlsZScsIFBsYXRmb3JtLmlzTW9iaWxlKTtcblxuICAgIGNvbnN0IGNvbnRhaW5lciA9IGNvbnRlbnRFbC5jcmVhdGVEaXYoeyBjbHM6ICdtZW1vcmlhLWNvbnRhaW5lcicgfSk7XG4gICAgY29uc3Qgc2hlbGwgPSBjb250YWluZXIuY3JlYXRlRGl2KHsgY2xzOiAnbWVtb3JpYS1zaGVsbCcgfSk7XG4gICAgY29uc3Qgb3ZlcmxheSA9IHNoZWxsLmNyZWF0ZURpdih7IGNsczogJ21lbW9yaWEtc2lkZWJhci1vdmVybGF5JyB9KTtcbiAgICBjb25zdCBzaWRlYmFyID0gc2hlbGwuY3JlYXRlRGl2KHsgY2xzOiAnbWVtb3JpYS1zaWRlYmFyJyB9KTtcbiAgICBjb25zdCBtYWluID0gc2hlbGwuY3JlYXRlRGl2KHsgY2xzOiAnbWVtb3JpYS1tYWluJyB9KTtcblxuICAgIHRoaXMucm9vdEVsID0gY29udGVudEVsO1xuICAgIHRoaXMuc2lkZWJhckVsID0gc2lkZWJhcjtcbiAgICB0aGlzLnJlZ2lzdGVyRG9tRXZlbnQob3ZlcmxheSwgJ2NsaWNrJywgKCkgPT4gY29udGVudEVsLnJlbW92ZUNsYXNzKCdtZW1vcmlhLXNpZGViYXItb3BlbicpKTtcblxuICAgIHRoaXMucmVuZGVyU2lkZWJhcihzaWRlYmFyKTtcbiAgICB0aGlzLnJlbmRlck1haW4obWFpbik7XG4gIH1cblxuICBwcml2YXRlIHJlbmRlclNpZGViYXIoc2lkZWJhcjogSFRNTEVsZW1lbnQpOiB2b2lkIHtcbiAgICBzaWRlYmFyLmVtcHR5KCk7XG4gICAgY29uc3Qgc3RhdHMgPSB0aGlzLmNhbGN1bGF0ZVN0YXRzKCk7XG4gICAgY29uc3Qgc3RhdFJvdyA9IHNpZGViYXIuY3JlYXRlRGl2KHsgY2xzOiAnbWVtb3JpYS1zdGF0cycgfSk7XG4gICAgdGhpcy5yZW5kZXJTdGF0KHN0YXRSb3csIFN0cmluZyhzdGF0cy5tZW1vQ291bnQpLCAnXHU3QjE0XHU4QkIwJyk7XG4gICAgdGhpcy5yZW5kZXJTdGF0KHN0YXRSb3csIFN0cmluZyhzdGF0cy50YWdDb3VudCksICdcdTY4MDdcdTdCN0UnKTtcbiAgICB0aGlzLnJlbmRlclN0YXQoc3RhdFJvdywgU3RyaW5nKHN0YXRzLmRheUNvdW50KSwgJ1x1NTkyOVx1NjU3MCcpO1xuXG4gICAgY29uc3Qgb3ZlcnZpZXcgPSBzaWRlYmFyLmNyZWF0ZURpdih7IGNsczogJ21lbW9yaWEtb3ZlcnZpZXcnIH0pO1xuICAgIGNvbnN0IHRpdGxlID0gb3ZlcnZpZXcuY3JlYXRlRGl2KHsgY2xzOiAnbWVtb3JpYS1vdmVydmlldy10aXRsZScgfSk7XG4gICAgdGl0bGUuY3JlYXRlU3Bhbih7IGNsczogJ21lbW9yaWEtb3ZlcnZpZXctbGFiZWwnLCB0ZXh0OiB0aGlzLmNhbGVuZGFyTW9kZSA9PT0gJ2hlYXRtYXAnID8gJ1x1NzBFRFx1NTI5Qlx1NTZGRScgOiAnXHU2NzA4XHU1Mzg2JyB9KTtcbiAgICBjb25zdCBzd2l0Y2hCdXR0b24gPSB0aXRsZS5jcmVhdGVFbCgnYnV0dG9uJywgeyBjbHM6ICdtZW1vcmlhLW92ZXJ2aWV3LWJ0bicsIHRleHQ6IHRoaXMuY2FsZW5kYXJNb2RlID09PSAnaGVhdG1hcCcgPyAnXHU2NzA4JyA6ICdcdTVFNzQnIH0pO1xuICAgIHRoaXMucmVnaXN0ZXJEb21FdmVudChzd2l0Y2hCdXR0b24sICdjbGljaycsICgpID0+IHtcbiAgICAgIHRoaXMuY2FsZW5kYXJNb2RlID0gdGhpcy5jYWxlbmRhck1vZGUgPT09ICdoZWF0bWFwJyA/ICdtb250aCcgOiAnaGVhdG1hcCc7XG4gICAgICBpZiAodGhpcy5zaWRlYmFyRWwpIHRoaXMucmVuZGVyU2lkZWJhcih0aGlzLnNpZGViYXJFbCk7XG4gICAgfSk7XG4gICAgaWYgKHRoaXMuY2FsZW5kYXJNb2RlID09PSAnaGVhdG1hcCcpIHRoaXMucmVuZGVySGVhdG1hcChvdmVydmlldywgc3RhdHMuY291bnRzQnlEYXRlKTtcbiAgICBlbHNlIHRoaXMucmVuZGVyTW9udGgob3ZlcnZpZXcsIHN0YXRzLmNvdW50c0J5RGF0ZSk7XG5cbiAgICBzaWRlYmFyLmNyZWF0ZURpdih7IGNsczogJ21lbW9yaWEtc2lkZWJhci1zZWN0aW9uJywgdGV4dDogJ1x1ODlDNlx1NTZGRScgfSk7XG4gICAgY29uc3Qgdmlld3MgPSBzaWRlYmFyLmNyZWF0ZURpdih7IGNsczogJ21lbW9yaWEtbmF2LWxpc3QnIH0pO1xuICAgIHRoaXMucmVuZGVyTmF2SXRlbSh2aWV3cywgJ2luYm94JywgJ1x1NTE2OFx1OTBFOFx1N0IxNFx1OEJCMCcsIHRoaXMuaXNQcmVzZXRBY3RpdmUoJ2FsbCcpLCBzdGF0cy5tZW1vQ291bnQsICgpID0+IHRoaXMuYXBwbHlGaWx0ZXIoeyBraW5kOiAncHJlc2V0JywgdmFsdWU6ICdhbGwnIH0pKTtcbiAgICB0aGlzLnJlbmRlck5hdkl0ZW0odmlld3MsICdwaW4nLCAnXHU3RjZFXHU5ODc2JywgdGhpcy5pc1ByZXNldEFjdGl2ZSgncGlubmVkJyksIHN0YXRzLnBpbm5lZENvdW50LCAoKSA9PiB0aGlzLmFwcGx5RmlsdGVyKHsga2luZDogJ3ByZXNldCcsIHZhbHVlOiAncGlubmVkJyB9KSk7XG4gICAgdGhpcy5yZW5kZXJOYXZJdGVtKHZpZXdzLCAnc3RhcicsICdcdTY1MzZcdTg1Q0YnLCB0aGlzLmlzUHJlc2V0QWN0aXZlKCdzdGFycmVkJyksIHN0YXRzLnN0YXJyZWRDb3VudCwgKCkgPT4gdGhpcy5hcHBseUZpbHRlcih7IGtpbmQ6ICdwcmVzZXQnLCB2YWx1ZTogJ3N0YXJyZWQnIH0pKTtcbiAgICB0aGlzLnJlbmRlck5hdkl0ZW0odmlld3MsICdjYWxlbmRhcicsICdcdTRFQ0FcdTU5MjknLCB0aGlzLmlzUHJlc2V0QWN0aXZlKCd0b2RheScpLCBzdGF0cy50b2RheUNvdW50LCAoKSA9PiB0aGlzLmFwcGx5RmlsdGVyKHsga2luZDogJ3ByZXNldCcsIHZhbHVlOiAndG9kYXknIH0pKTtcbiAgICB0aGlzLnJlbmRlck5hdkl0ZW0odmlld3MsICdjYWxlbmRhci1kYXlzJywgJ1x1NjcyQ1x1NTQ2OCcsIHRoaXMuaXNQcmVzZXRBY3RpdmUoJ3dlZWsnKSwgc3RhdHMud2Vla0NvdW50LCAoKSA9PiB0aGlzLmFwcGx5RmlsdGVyKHsga2luZDogJ3ByZXNldCcsIHZhbHVlOiAnd2VlaycgfSkpO1xuICAgIHRoaXMucmVuZGVyTmF2SXRlbSh2aWV3cywgJ2NoZWNrLXNxdWFyZScsICdcdTVGODVcdTUyOUUnLCB0aGlzLmlzUHJlc2V0QWN0aXZlKCd0b2RvJyksIHN0YXRzLnRvZG9Db3VudCwgKCkgPT4gdGhpcy5hcHBseUZpbHRlcih7IGtpbmQ6ICdwcmVzZXQnLCB2YWx1ZTogJ3RvZG8nIH0pKTtcbiAgICB0aGlzLnJlbmRlck5hdkl0ZW0odmlld3MsICdoaXN0b3J5JywgJ1x1NTZERVx1OTg3RScsIHRoaXMuaXNQcmVzZXRBY3RpdmUoJ3JldmlldycpLCBzdGF0cy5yZXZpZXdDb3VudCwgKCkgPT4gdGhpcy5hcHBseUZpbHRlcih7IGtpbmQ6ICdwcmVzZXQnLCB2YWx1ZTogJ3JldmlldycgfSkpO1xuXG4gICAgc2lkZWJhci5jcmVhdGVEaXYoeyBjbHM6ICdtZW1vcmlhLXNpZGViYXItc2VjdGlvbicsIHRleHQ6ICdcdTdCNUJcdTkwMDknIH0pO1xuICAgIGNvbnN0IGZpbHRlcnMgPSBzaWRlYmFyLmNyZWF0ZURpdih7IGNsczogJ21lbW9yaWEtbmF2LWxpc3QnIH0pO1xuICAgIHRoaXMucmVuZGVyTmF2SXRlbShmaWx0ZXJzLCAnaGFzaCcsICdcdTY1RTBcdTY4MDdcdTdCN0UnLCB0aGlzLmlzUHJlc2V0QWN0aXZlKCd1bnRhZ2dlZCcpLCBzdGF0cy51bnRhZ2dlZENvdW50LCAoKSA9PiB0aGlzLmFwcGx5RmlsdGVyKHsga2luZDogJ3ByZXNldCcsIHZhbHVlOiAndW50YWdnZWQnIH0pKTtcbiAgICB0aGlzLnJlbmRlck5hdkl0ZW0oZmlsdGVycywgJ2ltYWdlJywgJ1x1NjcwOVx1NTZGRVx1NzI0NycsIHRoaXMuaXNQcmVzZXRBY3RpdmUoJ2ltYWdlcycpLCBzdGF0cy5pbWFnZUNvdW50LCAoKSA9PiB0aGlzLmFwcGx5RmlsdGVyKHsga2luZDogJ3ByZXNldCcsIHZhbHVlOiAnaW1hZ2VzJyB9KSk7XG4gICAgdGhpcy5yZW5kZXJOYXZJdGVtKGZpbHRlcnMsICdsaW5rJywgJ1x1NjcwOVx1OTRGRVx1NjNBNScsIHRoaXMuaXNQcmVzZXRBY3RpdmUoJ2xpbmtzJyksIHN0YXRzLmxpbmtDb3VudCwgKCkgPT4gdGhpcy5hcHBseUZpbHRlcih7IGtpbmQ6ICdwcmVzZXQnLCB2YWx1ZTogJ2xpbmtzJyB9KSk7XG4gICAgZm9yIChjb25zdCB5ZWFyIG9mIHN0YXRzLnllYXJzKSB0aGlzLnJlbmRlck5hdkl0ZW0oZmlsdGVycywgJ2NhbGVuZGFyLXJhbmdlJywgeWVhciwgdGhpcy5hY3RpdmVGaWx0ZXIua2luZCA9PT0gJ3llYXInICYmIHRoaXMuYWN0aXZlRmlsdGVyLnZhbHVlID09PSB5ZWFyLCBzdGF0cy5jb3VudHNCeVllYXIuZ2V0KHllYXIpID8/IDAsICgpID0+IHRoaXMuYXBwbHlGaWx0ZXIoeyBraW5kOiAneWVhcicsIHZhbHVlOiB5ZWFyIH0pKTtcblxuICAgIGlmIChzdGF0cy50YWdzLmxlbmd0aCA+IDApIHtcbiAgICAgIHNpZGViYXIuY3JlYXRlRGl2KHsgY2xzOiAnbWVtb3JpYS1zaWRlYmFyLXNlY3Rpb24nLCB0ZXh0OiAnXHU2ODA3XHU3QjdFJyB9KTtcbiAgICAgIGNvbnN0IHRhZ0xpc3QgPSBzaWRlYmFyLmNyZWF0ZURpdih7IGNsczogJ21lbW9yaWEtdGFnLWxpc3QnIH0pO1xuICAgICAgZm9yIChjb25zdCB0YWcgb2Ygc3RhdHMudGFncy5zbGljZSgwLCAyNCkpIHtcbiAgICAgICAgY29uc3QgY2hpcCA9IHRhZ0xpc3QuY3JlYXRlRWwoJ2J1dHRvbicsIHsgY2xzOiB0aGlzLmFjdGl2ZUZpbHRlci5raW5kID09PSAndGFnJyAmJiB0aGlzLmFjdGl2ZUZpbHRlci52YWx1ZSA9PT0gdGFnID8gJ21lbW9yaWEtdGFnLWNoaXAgYWN0aXZlJyA6ICdtZW1vcmlhLXRhZy1jaGlwJywgdGV4dDogYCMke3RhZ31gIH0pO1xuICAgICAgICBjb25zdCBjb3VudCA9IHN0YXRzLmNvdW50c0J5VGFnLmdldCh0YWcpID8/IDA7XG4gICAgICAgIGNoaXAuY3JlYXRlU3Bhbih7IGNsczogJ21lbW9yaWEtdGFnLWNoaXAtY291bnQnLCB0ZXh0OiBTdHJpbmcoY291bnQpIH0pO1xuICAgICAgICB0aGlzLnJlZ2lzdGVyRG9tRXZlbnQoY2hpcCwgJ2NsaWNrJywgKCkgPT4gdGhpcy5hcHBseUZpbHRlcih7IGtpbmQ6ICd0YWcnLCB2YWx1ZTogdGFnIH0pKTtcbiAgICAgIH1cbiAgICB9XG4gIH1cblxuICBwcml2YXRlIHJlbmRlck1haW4obWFpbjogSFRNTEVsZW1lbnQpOiB2b2lkIHtcbiAgICBtYWluLmVtcHR5KCk7XG4gICAgY29uc3QgdG9wYmFyID0gbWFpbi5jcmVhdGVEaXYoeyBjbHM6ICdtZW1vcmlhLXRvcGJhcicgfSk7XG4gICAgY29uc3Qgc2lkZWJhclRvZ2dsZSA9IHRvcGJhci5jcmVhdGVFbCgnYnV0dG9uJywgeyBjbHM6ICdtZW1vcmlhLWljb24tYnRuIG1lbW9yaWEtc2lkZWJhci10b2dnbGUnLCBhdHRyOiB7ICdhcmlhLWxhYmVsJzogJ1x1ODNEQ1x1NTM1NScgfSB9KTtcbiAgICBzZXRJY29uKHNpZGViYXJUb2dnbGUsICdtZW51Jyk7XG4gICAgdGhpcy5yZWdpc3RlckRvbUV2ZW50KHNpZGViYXJUb2dnbGUsICdjbGljaycsICgpID0+IHRoaXMucm9vdEVsPy50b2dnbGVDbGFzcygnbWVtb3JpYS1zaWRlYmFyLW9wZW4nLCB0cnVlKSk7XG5cbiAgICBjb25zdCB0aXRsZSA9IHRvcGJhci5jcmVhdGVEaXYoeyBjbHM6ICdtZW1vcmlhLXRvcGJhci10aXRsZScgfSk7XG4gICAgY29uc3QgbG9nbyA9IHRpdGxlLmNyZWF0ZVNwYW4oeyBjbHM6ICdtZW1vcmlhLWxvZ28nIH0pO1xuICAgIHNldEljb24obG9nbywgJ2ZlYXRoZXInKTtcbiAgICB0aXRsZS5jcmVhdGVTcGFuKHsgY2xzOiAnbWVtb3JpYS1icmFuZCcsIHRleHQ6ICdNZW1vcmlhJyB9KTtcblxuICAgIGNvbnN0IHNlYXJjaFdyYXAgPSB0b3BiYXIuY3JlYXRlRGl2KHsgY2xzOiAnbWVtb3JpYS1zZWFyY2gtd3JhcCcgfSk7XG4gICAgY29uc3Qgc2VhcmNoSWNvbiA9IHNlYXJjaFdyYXAuY3JlYXRlU3Bhbih7IGNsczogJ21lbW9yaWEtc2VhcmNoLWljb24nIH0pO1xuICAgIHNldEljb24oc2VhcmNoSWNvbiwgJ3NlYXJjaCcpO1xuICAgIGNvbnN0IHNlYXJjaCA9IHNlYXJjaFdyYXAuY3JlYXRlRWwoJ2lucHV0JywgeyBjbHM6ICdtZW1vcmlhLXNlYXJjaCcsIHR5cGU6ICdzZWFyY2gnLCBhdHRyOiB7IHBsYWNlaG9sZGVyOiAnXHU2NDFDXHU3RDIyJyB9IH0pO1xuICAgIHRoaXMucmVnaXN0ZXJEb21FdmVudChzZWFyY2gsICdpbnB1dCcsICgpID0+IHtcbiAgICAgIHRoaXMuc2VhcmNoUXVlcnkgPSBzZWFyY2gudmFsdWUudHJpbSgpLnRvTG93ZXJDYXNlKCk7XG4gICAgICB2b2lkIHRoaXMucmVuZGVyTGlzdCgpO1xuICAgIH0pO1xuXG4gICAgbGV0IHJlZnJlc2hCdXR0b246IEhUTUxFbGVtZW50O1xuICAgIHJlZnJlc2hCdXR0b24gPSB0aGlzLnJlbmRlclRvcGJhckJ1dHRvbih0b3BiYXIsICdyZWZyZXNoLWN3JywgJ1x1NTIzN1x1NjVCMCcsIGFzeW5jICgpID0+IHtcbiAgICAgIHJlZnJlc2hCdXR0b24uYWRkQ2xhc3MoJ2lzLXNwaW5uaW5nJyk7XG4gICAgICBhd2FpdCB0aGlzLnJlbG9hZE1lbW9zKCk7XG4gICAgICByZWZyZXNoQnV0dG9uLnJlbW92ZUNsYXNzKCdpcy1zcGlubmluZycpO1xuICAgICAgbmV3IE5vdGljZShgXHU1REYyXHU1MjM3XHU2NUIwXHVGRjBDXHU1RjUzXHU1MjREXHU2NjNFXHU3OTNBICR7dGhpcy5maWx0ZXJlZE1lbW9Db3VudCgpfSBcdTY3NjFcdTdCMTRcdThCQjBgKTtcbiAgICB9KTtcbiAgICB0aGlzLnJlbmRlclRvcGJhckJ1dHRvbih0b3BiYXIsICdiZWxsJywgJ1x1NTQwQ1x1NkI2NVx1NjNEMFx1OTE5MicsIGFzeW5jICgpID0+IHtcbiAgICAgIGF3YWl0IHRoaXMucGx1Z2luLnN5bmNSZW1pbmRlclN0YXRlKHsgbm90aWZ5OiB0cnVlIH0pO1xuICAgICAgYXdhaXQgdGhpcy5yZWxvYWRNZW1vcygpO1xuICAgIH0pO1xuICAgIHRoaXMucmVuZGVyVG9wYmFyQnV0dG9uKHRvcGJhciwgJ3dyZW5jaCcsICdcdTRGRUVcdTU5MERcdTYzRDBcdTkxOTJcdTU0MENcdTZCNjUnLCBhc3luYyAoKSA9PiB7XG4gICAgICBhd2FpdCB0aGlzLnBsdWdpbi5yZXBhaXJSZW1pbmRlclN5bmMoKTtcbiAgICAgIGF3YWl0IHRoaXMucmVsb2FkTWVtb3MoKTtcbiAgICB9KTtcbiAgICB0aGlzLnJlbmRlclRvcGJhckJ1dHRvbih0b3BiYXIsICdjYWxlbmRhci1kYXlzJywgJ1x1NUU3NFx1ODlDNlx1NTZGRScsICgpID0+IG5ldyBZZWFyUGFub3JhbWFNb2RhbCh0aGlzLmFwcCwgdGhpcy5jYWxjdWxhdGVTdGF0cygpLCBkYXRlID0+IHRoaXMuYXBwbHlGaWx0ZXIoeyBraW5kOiAnZGF0ZScsIHZhbHVlOiBkYXRlIH0pKS5vcGVuKCkpO1xuICAgIHRoaXMucmVuZGVyVG9wYmFyQnV0dG9uKHRvcGJhciwgJ2Jhci1jaGFydC0zJywgJ1x1N0VERlx1OEJBMScsICgpID0+IG5ldyBTdGF0c01vZGFsKHRoaXMuYXBwLCB0aGlzLmNhbGN1bGF0ZVN0YXRzKCkpLm9wZW4oKSk7XG4gICAgdGhpcy5yZW5kZXJUb3BiYXJCdXR0b24odG9wYmFyLCAnc2V0dGluZ3MnLCAnXHU4QkJFXHU3RjZFJywgKCkgPT4ge1xuICAgICAgbmV3IE5vdGljZSgnXHU4QkY3XHU1NzI4IE9ic2lkaWFuIFx1OEJCRVx1N0Y2RVx1NEUyRFx1NjI1M1x1NUYwMCBNZW1vcmlhIFJlbWluZGVycycpO1xuICAgIH0pO1xuXG4gICAgdGhpcy5yZW5kZXJJbnB1dENhcmQobWFpbik7XG4gICAgdGhpcy5saXN0RWwgPSBtYWluLmNyZWF0ZURpdih7IGNsczogJ21lbW9yaWEtbGlzdCcgfSk7XG4gIH1cblxuICBwcml2YXRlIHJlbmRlcklucHV0Q2FyZChtYWluOiBIVE1MRWxlbWVudCk6IHZvaWQge1xuICAgIGNvbnN0IGlucHV0Q2FyZCA9IG1haW4uY3JlYXRlRGl2KHsgY2xzOiAnbWVtb3JpYS1pbnB1dC1jYXJkJyB9KTtcbiAgICBjb25zdCBpbnB1dCA9IGlucHV0Q2FyZC5jcmVhdGVFbCgndGV4dGFyZWEnLCB7XG4gICAgICBjbHM6ICdtZW1vcmlhLWlucHV0JyxcbiAgICAgIGF0dHI6IHsgcGxhY2Vob2xkZXI6ICdcdTZCNjRcdTUyM0JcdUZGMENcdTRGNjBcdTU3MjhcdTYwRjNcdTRFQzBcdTRFNDhcdUZGMUYnLCByb3dzOiBQbGF0Zm9ybS5pc01vYmlsZSA/ICczJyA6ICc0JyB9XG4gICAgfSk7XG4gICAgaW5wdXQudmFsdWUgPSB0aGlzLnBsdWdpbi5zZXR0aW5ncy5kcmFmdHNbRFJBRlRfS0VZXT8uaW5wdXRUZXh0ID8/ICcnO1xuICAgIGlucHV0Q2FyZC50b2dnbGVDbGFzcygnaGFzLWNvbnRlbnQnLCBpbnB1dC52YWx1ZS50cmltKCkubGVuZ3RoID4gMCk7XG4gICAgdGhpcy5pbnB1dENhcmRFbCA9IGlucHV0Q2FyZDtcbiAgICB0aGlzLmlucHV0RWwgPSBpbnB1dDtcbiAgICB0aGlzLnJlZ2lzdGVyRG9tRXZlbnQoaW5wdXQsICdmb2N1cycsICgpID0+IGlucHV0Q2FyZC5hZGRDbGFzcygnaXMtZm9jdXNlZCcpKTtcbiAgICB0aGlzLnJlZ2lzdGVyRG9tRXZlbnQoaW5wdXQsICdibHVyJywgKCkgPT4gaW5wdXRDYXJkLnJlbW92ZUNsYXNzKCdpcy1mb2N1c2VkJykpO1xuICAgIHRoaXMucmVnaXN0ZXJEb21FdmVudChpbnB1dCwgJ2lucHV0JywgKCkgPT4ge1xuICAgICAgaW5wdXRDYXJkLnRvZ2dsZUNsYXNzKCdoYXMtY29udGVudCcsIGlucHV0LnZhbHVlLnRyaW0oKS5sZW5ndGggPiAwKTtcbiAgICAgIHRoaXMuYXV0b1Jlc2l6ZUlucHV0KCk7XG4gICAgICB0aGlzLnJlbmRlclRhZ1N1Z2dlc3Rpb25zKCk7XG4gICAgICB0aGlzLnNjaGVkdWxlRHJhZnRTYXZlKCk7XG4gICAgfSk7XG4gICAgdGhpcy5yZWdpc3RlckRvbUV2ZW50KGlucHV0LCAna2V5ZG93bicsIGV2ZW50ID0+IHRoaXMuaGFuZGxlSW5wdXRLZXlkb3duKGV2ZW50KSk7XG5cbiAgICB0aGlzLnRhZ1N1Z2dlc3Rpb25zRWwgPSBpbnB1dENhcmQuY3JlYXRlRGl2KHsgY2xzOiAnbWVtb3JpYS10YWctc3VnZ2VzdGlvbnMnIH0pO1xuICAgIGNvbnN0IHRvb2xiYXIgPSBpbnB1dENhcmQuY3JlYXRlRGl2KHsgY2xzOiAnbWVtb3JpYS1pbnB1dC10b29sYmFyJyB9KTtcbiAgICBjb25zdCB0b29scyA9IHRvb2xiYXIuY3JlYXRlRGl2KHsgY2xzOiAnbWVtb3JpYS1pbnB1dC10b29scycgfSk7XG4gICAgdGhpcy5yZW5kZXJUb29sQnV0dG9uKHRvb2xzLCAnaGFzaCcsICcjJywgKCkgPT4gdGhpcy5pbnNlcnRBdEN1cnNvcignIycpKTtcbiAgICB0aGlzLnJlbmRlclRvb2xCdXR0b24odG9vbHMsICdpbWFnZScsICdcdTU2RkVcdTcyNDcnLCAoKSA9PiB0aGlzLmluc2VydEF0Q3Vyc29yKCchW1tpbWFnZS5wbmddXScpKTtcbiAgICB0aGlzLnJlbmRlclRvb2xCdXR0b24odG9vbHMsICdsaXN0JywgJ1x1NTIxN1x1ODg2OCcsICgpID0+IHRoaXMuaW5zZXJ0QXRDdXJzb3IoJy0gJykpO1xuICAgIHRoaXMucmVuZGVyVG9vbEJ1dHRvbih0b29scywgJ2xpc3Qtb3JkZXJlZCcsICdcdTdGMTZcdTUzRjcnLCAoKSA9PiB0aGlzLmluc2VydEF0Q3Vyc29yKCcxLiAnKSk7XG4gICAgdGhpcy5yZW5kZXJUb29sQnV0dG9uKHRvb2xzLCAnY2hlY2stc3F1YXJlJywgJ1x1NUY4NVx1NTI5RScsICgpID0+IHRoaXMuaW5zZXJ0QXRDdXJzb3IoJy0gWyBdICcpKTtcbiAgICB0aGlzLnJlbmRlclRvb2xCdXR0b24odG9vbHMsICd0YWJsZS0yJywgJ1x1ODg2OFx1NjgzQycsICgpID0+IHRoaXMuaW5zZXJ0QXRDdXJzb3IoJ3wgIHwgIHxcXG58IC0tLSB8IC0tLSB8XFxufCAgfCAgfCcpKTtcbiAgICB0b29scy5jcmVhdGVTcGFuKHsgY2xzOiAnbWVtb3JpYS1pbnB1dC1oaW50JywgdGV4dDogUGxhdGZvcm0uaXNNb2JpbGUgPyAnXHU5NTdGXHU2MzA5XHU1MzYxXHU3MjQ3XHU2NENEXHU0RjVDJyA6ICdcdTIzMTgvQ3RybCArIEVudGVyJyB9KTtcblxuICAgIGNvbnN0IHN1Ym1pdFdyYXAgPSB0b29sYmFyLmNyZWF0ZURpdih7IGNsczogJ21lbW9yaWEtc3VibWl0LXdyYXAnIH0pO1xuICAgIGNvbnN0IGNhbmNlbCA9IHN1Ym1pdFdyYXAuY3JlYXRlRWwoJ2J1dHRvbicsIHsgY2xzOiAnbWVtb3JpYS1jYW5jZWwtYnRuIG1lbW9yaWEtaGlkZGVuJywgdGV4dDogJ1x1NTNENlx1NkQ4OCcgfSk7XG4gICAgY29uc3Qgc3VibWl0ID0gc3VibWl0V3JhcC5jcmVhdGVFbCgnYnV0dG9uJywgeyBjbHM6ICdtZW1vcmlhLXN1Ym1pdC1idG4nLCB0ZXh0OiAnXHU1M0QxXHU5MDAxJyB9KTtcbiAgICB0aGlzLnJlZ2lzdGVyRG9tRXZlbnQoc3VibWl0LCAnY2xpY2snLCAoKSA9PiB2b2lkIHRoaXMuc3VibWl0SW5wdXQoKSk7XG4gICAgdGhpcy5yZWdpc3RlckRvbUV2ZW50KGNhbmNlbCwgJ2NsaWNrJywgKCkgPT4gdGhpcy5jYW5jZWxFZGl0aW5nKGNhbmNlbCkpO1xuICAgIHRoaXMuYXV0b1Jlc2l6ZUlucHV0KCk7XG4gICAgdGhpcy5yZW5kZXJUYWdTdWdnZXN0aW9ucygpO1xuICB9XG5cbiAgcHJpdmF0ZSBhc3luYyByZWxvYWRNZW1vcygpOiBQcm9taXNlPHZvaWQ+IHtcbiAgICBjb25zdCB2ZXJzaW9uID0gKyt0aGlzLnJlbmRlclZlcnNpb247XG4gICAgY29uc3QgZGF5cyA9IGF3YWl0IHRoaXMucmVhZEFsbERheXMoKTtcbiAgICBpZiAodmVyc2lvbiAhPT0gdGhpcy5yZW5kZXJWZXJzaW9uKSByZXR1cm47XG4gICAgdGhpcy5yZW5kZXJlZERheXMgPSBkYXlzO1xuICAgIGlmICh0aGlzLnNpZGViYXJFbCkgdGhpcy5yZW5kZXJTaWRlYmFyKHRoaXMuc2lkZWJhckVsKTtcbiAgICB0aGlzLnJlbmRlclRhZ1N1Z2dlc3Rpb25zKCk7XG4gICAgYXdhaXQgdGhpcy5yZW5kZXJMaXN0KCk7XG4gIH1cblxuICBwcml2YXRlIGFzeW5jIHJlYWRBbGxEYXlzKCk6IFByb21pc2U8cmVhZG9ubHkgUmVuZGVyZWREYXlbXT4ge1xuICAgIGNvbnN0IGZvbGRlciA9IHRoaXMucGx1Z2luLmFwcC52YXVsdC5nZXRBYnN0cmFjdEZpbGVCeVBhdGgodGhpcy5wbHVnaW4uc2V0dGluZ3MuZm9sZGVyKTtcbiAgICBpZiAoIShmb2xkZXIgaW5zdGFuY2VvZiBURm9sZGVyKSkgcmV0dXJuIFtdO1xuXG4gICAgY29uc3QgcGlubmVkID0gbmV3IFNldCh0aGlzLnBsdWdpbi5zZXR0aW5ncy5waW5uZWRNZW1vcyk7XG4gICAgY29uc3Qgc3RhcnJlZCA9IG5ldyBTZXQodGhpcy5wbHVnaW4uc2V0dGluZ3Muc3RhcnJlZE1lbW9zKTtcbiAgICBjb25zdCBmaWxlcyA9IHRoaXMucGx1Z2luLmFwcC52YXVsdC5nZXRNYXJrZG93bkZpbGVzKClcbiAgICAgIC5maWx0ZXIoZmlsZSA9PiBmaWxlLnBhdGguc3RhcnRzV2l0aChgJHtmb2xkZXIucGF0aH0vYCkgJiYgL15cXGR7NH1cXC5tZCQvLnRlc3QoZmlsZS5uYW1lKSlcbiAgICAgIC5zb3J0KChsZWZ0LCByaWdodCkgPT4gcmlnaHQubmFtZS5sb2NhbGVDb21wYXJlKGxlZnQubmFtZSkpO1xuICAgIGNvbnN0IGJ5RGF0ZSA9IG5ldyBNYXA8c3RyaW5nLCBSZW5kZXJlZERheT4oKTtcbiAgICBmb3IgKGNvbnN0IGZpbGUgb2YgZmlsZXMpIHtcbiAgICAgIGNvbnN0IHRleHQgPSBhd2FpdCB0aGlzLnBsdWdpbi5hcHAudmF1bHQucmVhZChmaWxlKTtcbiAgICAgIGNvbnN0IHBhcnNlZCA9IHBhcnNlWWVhck1hcmtkb3duKHRleHQpO1xuICAgICAgZm9yIChjb25zdCBkYXkgb2YgcGFyc2VkLmRheXMpIHtcbiAgICAgICAgY29uc3QgbWVtb3MgPSBkYXkubWVtb3MubWFwKG1lbW8gPT4ge1xuICAgICAgICAgIGNvbnN0IGlkZW50aXR5ID0gbWVtb0lkZW50aXR5KGZpbGUucGF0aCwgbWVtbyk7XG4gICAgICAgICAgcmV0dXJuIHsgLi4ubWVtbywgZmlsZVBhdGg6IGZpbGUucGF0aCwgaWRlbnRpdHksIHBpbm5lZDogcGlubmVkLmhhcyhpZGVudGl0eSksIHN0YXJyZWQ6IHN0YXJyZWQuaGFzKGlkZW50aXR5KSB9O1xuICAgICAgICB9KS5zb3J0KGNvbXBhcmVNZW1vc0Rlc2MpO1xuICAgICAgICBieURhdGUuc2V0KGRheS5kYXRlLCB7IC4uLmRheSwgZmlsZVBhdGg6IGZpbGUucGF0aCwgbWVtb3MgfSk7XG4gICAgICB9XG4gICAgfVxuICAgIHJldHVybiBbLi4uYnlEYXRlLnZhbHVlcygpXS5zb3J0KChsZWZ0LCByaWdodCkgPT4gcmlnaHQuZGF0ZS5sb2NhbGVDb21wYXJlKGxlZnQuZGF0ZSkpO1xuICB9XG5cbiAgcHJpdmF0ZSBhc3luYyByZW5kZXJMaXN0KCk6IFByb21pc2U8dm9pZD4ge1xuICAgIGNvbnN0IGxpc3QgPSB0aGlzLmxpc3RFbDtcbiAgICBpZiAoIWxpc3QpIHJldHVybjtcbiAgICBsaXN0LmVtcHR5KCk7XG4gICAgY29uc3QgZGF5cyA9IHRoaXMuZmlsdGVyZWREYXlzKCk7XG4gICAgY29uc3QgY291bnQgPSBkYXlzLnJlZHVjZSgoc3VtLCBkYXkpID0+IHN1bSArIGRheS5tZW1vcy5sZW5ndGgsIDApO1xuICAgIGNvbnN0IG1ldGEgPSBsaXN0LmNyZWF0ZURpdih7IGNsczogJ21lbW9yaWEtbGlzdC1tZXRhJyB9KTtcbiAgICBjb25zdCBzdGF0dXMgPSBtZXRhLmNyZWF0ZURpdih7IGNsczogJ21lbW9yaWEtbGlzdC1zdGF0dXMnIH0pO1xuICAgIHN0YXR1cy5jcmVhdGVTcGFuKHsgdGV4dDogYCR7Y291bnR9IFx1Njc2MVx1N0IxNFx1OEJCMGAgfSk7XG4gICAgY29uc3QgbGFiZWwgPSB0aGlzLmZpbHRlckxhYmVsKCkgfHwgJ1x1NTE2OFx1OTBFOFx1N0IxNFx1OEJCMCc7XG4gICAgc3RhdHVzLmNyZWF0ZVNwYW4oeyBjbHM6ICdtZW1vcmlhLWFjdGl2ZS1maWx0ZXItbGFiZWwnLCB0ZXh0OiBsYWJlbCB9KTtcbiAgICBpZiAodGhpcy5zZWFyY2hRdWVyeSkgc3RhdHVzLmNyZWF0ZVNwYW4oeyBjbHM6ICdtZW1vcmlhLWFjdGl2ZS1maWx0ZXItbGFiZWwnLCB0ZXh0OiBgXHU2NDFDXHU3RDIyXHVGRjFBJHt0aGlzLnNlYXJjaFF1ZXJ5fWAgfSk7XG4gICAgaWYgKHRoaXMuYWN0aXZlRmlsdGVyLmtpbmQgIT09ICdwcmVzZXQnIHx8IHRoaXMuYWN0aXZlRmlsdGVyLnZhbHVlICE9PSAnYWxsJyB8fCB0aGlzLnNlYXJjaFF1ZXJ5KSB7XG4gICAgICBjb25zdCBjbGVhciA9IG1ldGEuY3JlYXRlRWwoJ2J1dHRvbicsIHsgY2xzOiAnbWVtb3JpYS1tZXRhLWJ0bicsIHRleHQ6ICdcdTZFMDVcdTk2NjRcdTdCNUJcdTkwMDknIH0pO1xuICAgICAgdGhpcy5yZWdpc3RlckRvbUV2ZW50KGNsZWFyLCAnY2xpY2snLCAoKSA9PiB0aGlzLmNsZWFyRmlsdGVycygpKTtcbiAgICB9XG4gICAgaWYgKGRheXMubGVuZ3RoID09PSAwKSB7XG4gICAgICBjb25zdCBlbXB0eSA9IGxpc3QuY3JlYXRlRGl2KHsgY2xzOiAnbWVtb3JpYS1lbXB0eScgfSk7XG4gICAgICBlbXB0eS5jcmVhdGVEaXYoeyBjbHM6ICdtZW1vcmlhLWVtcHR5LXRleHQnLCB0ZXh0OiBFTVBUWV9NRU1PX1RFWFQgfSk7XG4gICAgICBlbXB0eS5jcmVhdGVEaXYoeyBjbHM6ICdtZW1vcmlhLWVtcHR5LXN1YicsIHRleHQ6IGBcdTVGNTNcdTUyNERcdTdCNUJcdTkwMDlcdUZGMUEke3RoaXMuZmlsdGVyTGFiZWwoKSB8fCAnXHU1MTY4XHU5MEU4XHU3QjE0XHU4QkIwJ30ke3RoaXMuc2VhcmNoUXVlcnkgPyBgIFx1MDBCNyBcdTY0MUNcdTdEMjJcdUZGMUEke3RoaXMuc2VhcmNoUXVlcnl9YCA6ICcnfWAgfSk7XG4gICAgICByZXR1cm47XG4gICAgfVxuXG4gICAgZm9yIChjb25zdCBkYXkgb2YgZGF5cykge1xuICAgICAgY29uc3QgZ3JvdXAgPSBsaXN0LmNyZWF0ZURpdih7IGNsczogJ21lbW9yaWEtZGF5LWdyb3VwJywgYXR0cjogeyAnZGF0YS1kYXRlJzogZGF5LmRhdGUgfSB9KTtcbiAgICAgIGdyb3VwLmNyZWF0ZURpdih7IGNsczogJ21lbW9yaWEtZGF5LWhlYWQnLCB0ZXh0OiBgJHtkYXkuZGF0ZX0gJHtkYXkud2Vla2RheX1gIH0pO1xuICAgICAgZm9yIChjb25zdCBtZW1vIG9mIGRheS5tZW1vcykgYXdhaXQgdGhpcy5yZW5kZXJNZW1vQ2FyZChncm91cCwgbWVtbyk7XG4gICAgfVxuICB9XG5cbiAgcHJpdmF0ZSBhc3luYyByZW5kZXJNZW1vQ2FyZChwYXJlbnQ6IEhUTUxFbGVtZW50LCBtZW1vOiBSZW5kZXJlZE1lbW8pOiBQcm9taXNlPHZvaWQ+IHtcbiAgICBjb25zdCBjYXJkID0gcGFyZW50LmNyZWF0ZURpdih7IGNsczogdGhpcy5lZGl0aW5nTWVtbz8uaWRlbnRpdHkgPT09IG1lbW8uaWRlbnRpdHkgPyAnbWVtb3JpYS1jYXJkIGlzLWVkaXRpbmcnIDogJ21lbW9yaWEtY2FyZCcgfSk7XG4gICAgY2FyZC50b2dnbGVDbGFzcygnaXMtcGlubmVkJywgbWVtby5waW5uZWQpO1xuICAgIGNhcmQudG9nZ2xlQ2xhc3MoJ2lzLXN0YXJyZWQnLCBtZW1vLnN0YXJyZWQpO1xuICAgIHRoaXMucmVnaXN0ZXJMb25nUHJlc3MoY2FyZCwgbWVtbyk7XG5cbiAgICBjb25zdCBoZWFkID0gY2FyZC5jcmVhdGVEaXYoeyBjbHM6ICdtZW1vcmlhLWNhcmQtaGVhZCcgfSk7XG4gICAgY29uc3QgdGltZVdyYXAgPSBoZWFkLmNyZWF0ZURpdih7IGNsczogJ21lbW9yaWEtY2FyZC10aW1lLXdyYXAnIH0pO1xuICAgIHRpbWVXcmFwLmNyZWF0ZVNwYW4oeyBjbHM6ICdtZW1vcmlhLWNhcmQtdGltZScsIHRleHQ6IG1lbW8udGltZSB9KTtcbiAgICBpZiAobWVtby5waW5uZWQpIHRpbWVXcmFwLmNyZWF0ZVNwYW4oeyBjbHM6ICdtZW1vcmlhLWNhcmQtYmFkZ2UnLCB0ZXh0OiAnXHU3RjZFXHU5ODc2JyB9KTtcbiAgICBpZiAobWVtby5zdGFycmVkKSB0aW1lV3JhcC5jcmVhdGVTcGFuKHsgY2xzOiAnbWVtb3JpYS1jYXJkLWJhZGdlJywgdGV4dDogJ1x1NjUzNlx1ODVDRicgfSk7XG5cbiAgICBjb25zdCBhY3Rpb25zID0gaGVhZC5jcmVhdGVEaXYoeyBjbHM6ICdtZW1vcmlhLWNhcmQtYWN0aW9ucycgfSk7XG4gICAgdGhpcy5yZW5kZXJDYXJkQWN0aW9uKGFjdGlvbnMsIG1lbW8ucGlubmVkID8gJ3Bpbi1vZmYnIDogJ3BpbicsIG1lbW8ucGlubmVkID8gJ1x1NTNENlx1NkQ4OFx1N0Y2RVx1OTg3NicgOiAnXHU3RjZFXHU5ODc2JywgYXN5bmMgKCkgPT4gdGhpcy50b2dnbGVNZW1vRmxhZyhtZW1vLCAncGluJykpO1xuICAgIHRoaXMucmVuZGVyQ2FyZEFjdGlvbihhY3Rpb25zLCBtZW1vLnN0YXJyZWQgPyAnc3Rhci1vZmYnIDogJ3N0YXInLCBtZW1vLnN0YXJyZWQgPyAnXHU1M0Q2XHU2RDg4XHU2NTM2XHU4NUNGJyA6ICdcdTY1MzZcdTg1Q0YnLCBhc3luYyAoKSA9PiB0aGlzLnRvZ2dsZU1lbW9GbGFnKG1lbW8sICdzdGFyJykpO1xuICAgIHRoaXMucmVuZGVyQ2FyZEFjdGlvbihhY3Rpb25zLCAnY29weScsICdcdTU5MERcdTUyMzYnLCBhc3luYyAoKSA9PiB7XG4gICAgICBhd2FpdCBuYXZpZ2F0b3IuY2xpcGJvYXJkLndyaXRlVGV4dChtZW1vLmNvbnRlbnQpO1xuICAgICAgbmV3IE5vdGljZSgnXHU1REYyXHU1OTBEXHU1MjM2Jyk7XG4gICAgfSk7XG4gICAgdGhpcy5yZW5kZXJDYXJkQWN0aW9uKGFjdGlvbnMsICdwZW5jaWwnLCAnXHU3RjE2XHU4RjkxJywgKCkgPT4gdGhpcy5zdGFydEVkaXRpbmcobWVtbykpO1xuICAgIHRoaXMucmVuZGVyQ2FyZEFjdGlvbihhY3Rpb25zLCAnZmlsZS10ZXh0JywgJ1x1NkU5MFx1NjU4N1x1NEVGNicsIGFzeW5jICgpID0+IHRoaXMub3BlblNvdXJjZShtZW1vLmZpbGVQYXRoKSk7XG4gICAgdGhpcy5yZW5kZXJDYXJkQWN0aW9uKGFjdGlvbnMsICd0cmFzaC0yJywgJ1x1NTIyMFx1OTY2NCcsIGFzeW5jICgpID0+IHRoaXMuZGVsZXRlTWVtbyhtZW1vKSk7XG5cbiAgICBjb25zdCBib2R5ID0gY2FyZC5jcmVhdGVEaXYoeyBjbHM6ICdtZW1vcmlhLWNhcmQtYm9keScgfSk7XG4gICAgY29uc3QgZm9sZGVkID0gbWVtby5jb250ZW50TGluZXMubGVuZ3RoID4gMTI7XG4gICAgY29uc3QgbWFya2Rvd24gPSBmb2xkZWQgPyBtZW1vLmNvbnRlbnRMaW5lcy5zbGljZSgwLCAxMikuam9pbignXFxuJykgOiBtZW1vLmNvbnRlbnQ7XG4gICAgYXdhaXQgTWFya2Rvd25SZW5kZXJlci5yZW5kZXIodGhpcy5hcHAsIG1hcmtkb3duIHx8ICcgJywgYm9keSwgbWVtby5maWxlUGF0aCwgdGhpcyk7XG4gICAgdGhpcy5yZWdpc3RlckNoZWNrYm94SGFuZGxlcnMoYm9keSwgbWVtbyk7XG5cbiAgICBpZiAoZm9sZGVkKSB7XG4gICAgICBjb25zdCByb3cgPSBjYXJkLmNyZWF0ZURpdih7IGNsczogJ21lbW9yaWEtY2FyZC10YWdzJyB9KTtcbiAgICAgIGNvbnN0IGV4cGFuZCA9IHJvdy5jcmVhdGVFbCgnYnV0dG9uJywgeyBjbHM6ICdtZW1vcmlhLW1ldGEtYnRuJywgdGV4dDogJ1x1NTE2OFx1NjU4NycgfSk7XG4gICAgICB0aGlzLnJlZ2lzdGVyRG9tRXZlbnQoZXhwYW5kLCAnY2xpY2snLCBhc3luYyAoKSA9PiB7XG4gICAgICAgIGJvZHkuZW1wdHkoKTtcbiAgICAgICAgYXdhaXQgTWFya2Rvd25SZW5kZXJlci5yZW5kZXIodGhpcy5hcHAsIG1lbW8uY29udGVudCwgYm9keSwgbWVtby5maWxlUGF0aCwgdGhpcyk7XG4gICAgICAgIHRoaXMucmVnaXN0ZXJDaGVja2JveEhhbmRsZXJzKGJvZHksIG1lbW8pO1xuICAgICAgICBleHBhbmQucmVtb3ZlKCk7XG4gICAgICB9KTtcbiAgICB9XG5cbiAgICBpZiAobWVtby50YWdzLmxlbmd0aCA+IDApIHtcbiAgICAgIGNvbnN0IHRhZ1JvdyA9IGNhcmQuY3JlYXRlRGl2KHsgY2xzOiAnbWVtb3JpYS1jYXJkLXRhZ3MnIH0pO1xuICAgICAgZm9yIChjb25zdCB0YWcgb2YgbWVtby50YWdzKSB7XG4gICAgICAgIGNvbnN0IGNoaXAgPSB0YWdSb3cuY3JlYXRlRWwoJ2J1dHRvbicsIHsgY2xzOiAnbWVtb3JpYS10YWctcGlsbCcsIHRleHQ6IGAjJHt0YWd9YCB9KTtcbiAgICAgICAgdGhpcy5yZWdpc3RlckRvbUV2ZW50KGNoaXAsICdjbGljaycsICgpID0+IHRoaXMuYXBwbHlGaWx0ZXIoeyBraW5kOiAndGFnJywgdmFsdWU6IHRhZyB9KSk7XG4gICAgICB9XG4gICAgfVxuICB9XG5cbiAgcHJpdmF0ZSByZWdpc3RlckNoZWNrYm94SGFuZGxlcnMoYm9keTogSFRNTEVsZW1lbnQsIG1lbW86IFJlbmRlcmVkTWVtbyk6IHZvaWQge1xuICAgIGNvbnN0IGNoZWNrYm94ZXMgPSBBcnJheS5mcm9tKGJvZHkucXVlcnlTZWxlY3RvckFsbCgnaW5wdXRbdHlwZT1cImNoZWNrYm94XCJdJykpIGFzIEhUTUxJbnB1dEVsZW1lbnRbXTtcbiAgICBjaGVja2JveGVzLmZvckVhY2goKGNoZWNrYm94LCBpbmRleCkgPT4ge1xuICAgICAgdGhpcy5yZWdpc3RlckRvbUV2ZW50KGNoZWNrYm94LCAnY2hhbmdlJywgKCkgPT4gdm9pZCB0aGlzLnRvZ2dsZUNoZWNrYm94KG1lbW8sIGluZGV4LCBjaGVja2JveC5jaGVja2VkKSk7XG4gICAgfSk7XG4gIH1cblxuICBwcml2YXRlIGFzeW5jIHN1Ym1pdElucHV0KCk6IFByb21pc2U8dm9pZD4ge1xuICAgIGNvbnN0IGlucHV0ID0gdGhpcy5pbnB1dEVsO1xuICAgIGlmICghaW5wdXQpIHJldHVybjtcbiAgICBjb25zdCBjb250ZW50ID0gaW5wdXQudmFsdWUudHJpbUVuZCgpO1xuICAgIGlmICghY29udGVudC50cmltKCkpIHJldHVybjtcblxuICAgIHRyeSB7XG4gICAgICBpZiAodGhpcy5lZGl0aW5nTWVtbykge1xuICAgICAgICBjb25zdCBvbGRJZGVudGl0eSA9IHRoaXMuZWRpdGluZ01lbW8uaWRlbnRpdHk7XG4gICAgICAgIGF3YWl0IHRoaXMudXBkYXRlTWVtbyh0aGlzLmVkaXRpbmdNZW1vLCBjb250ZW50KTtcbiAgICAgICAgYXdhaXQgdGhpcy5yZW1hcEVkaXRlZE1lbW9GbGFncyhvbGRJZGVudGl0eSwgdGhpcy5lZGl0aW5nTWVtbywgY29udGVudCk7XG4gICAgICAgIGF3YWl0IHRoaXMucGx1Z2luLnN5bmNSZW1pbmRlclN0YXRlKCk7XG4gICAgICAgIHRoaXMuZWRpdGluZ01lbW8gPSBudWxsO1xuICAgICAgICB0aGlzLmlucHV0Q2FyZEVsPy5yZW1vdmVDbGFzcygnaXMtZWRpdGluZycpO1xuICAgICAgICB0aGlzLnNob3dDYW5jZWxCdXR0b24oZmFsc2UpO1xuICAgICAgfSBlbHNlIHtcbiAgICAgICAgYXdhaXQgdGhpcy5hcHBlbmRNZW1vKGNvbnRlbnQpO1xuICAgICAgfVxuICAgICAgaW5wdXQudmFsdWUgPSAnJztcbiAgICAgIHRoaXMucGx1Z2luLnNldHRpbmdzID0gd2l0aG91dERyYWZ0KHRoaXMucGx1Z2luLnNldHRpbmdzLCBEUkFGVF9LRVkpO1xuICAgICAgYXdhaXQgdGhpcy5wbHVnaW4uc2F2ZVNldHRpbmdzKCk7XG4gICAgICB0aGlzLmF1dG9SZXNpemVJbnB1dCgpO1xuICAgICAgdGhpcy5yZW5kZXJUYWdTdWdnZXN0aW9ucygpO1xuICAgICAgdGhpcy5pbnB1dENhcmRFbD8ucmVtb3ZlQ2xhc3MoJ2hhcy1jb250ZW50Jyk7XG4gICAgICBhd2FpdCB0aGlzLnJlbG9hZE1lbW9zKCk7XG4gICAgfSBjYXRjaCAoZXJyb3IpIHtcbiAgICAgIGNvbnNvbGUuZXJyb3IoJ01lbW9yaWEgc2F2ZSBmYWlsZWQnLCBlcnJvcik7XG4gICAgICBuZXcgTm90aWNlKGVycm9yIGluc3RhbmNlb2YgRXJyb3IgPyBlcnJvci5tZXNzYWdlIDogJ1x1NEZERFx1NUI1OFx1NTkzMVx1OEQyNScpO1xuICAgIH1cbiAgfVxuXG4gIHByaXZhdGUgYXN5bmMgYXBwZW5kTWVtbyhjb250ZW50OiBzdHJpbmcpOiBQcm9taXNlPHZvaWQ+IHtcbiAgICBjb25zdCBub3cgPSBuZXcgRGF0ZSgpO1xuICAgIGNvbnN0IGRhdGUgPSBmb3JtYXREYXRlKG5vdyk7XG4gICAgY29uc3QgdGltZSA9IGZvcm1hdFRpbWUobm93KTtcbiAgICBjb25zdCB5ZWFyID0gZGF0ZS5zbGljZSgwLCA0KTtcbiAgICBjb25zdCBmb2xkZXIgPSB0aGlzLnBsdWdpbi5zZXR0aW5ncy5mb2xkZXI7XG4gICAgYXdhaXQgdGhpcy5lbnN1cmVGb2xkZXIoZm9sZGVyKTtcbiAgICBjb25zdCBmaWxlUGF0aCA9IGAke2ZvbGRlcn0vJHt5ZWFyfS5tZGA7XG4gICAgY29uc3Qgc3luY0Vucm9sbG1lbnQgPSB0aGlzLnBsdWdpbi5wcmVwYXJlVG9kb0xpbmVzRm9yTmV3TWVtbyhjb250ZW50LCBkYXRlLCB0aW1lLCBmaWxlUGF0aCk7XG4gICAgY29uc3QgZmlsZSA9IHRoaXMucGx1Z2luLmFwcC52YXVsdC5nZXRBYnN0cmFjdEZpbGVCeVBhdGgoZmlsZVBhdGgpO1xuICAgIGlmIChmaWxlIGluc3RhbmNlb2YgVEZpbGUpIHtcbiAgICAgIGF3YWl0IHRoaXMucGx1Z2luLmFwcC52YXVsdC5wcm9jZXNzKGZpbGUsIHRleHQgPT4gYXBwZW5kTWVtb1RvWWVhcih0ZXh0LCBkYXRlLCB0aW1lLCBzeW5jRW5yb2xsbWVudC5jb250ZW50KSk7XG4gICAgfSBlbHNlIHtcbiAgICAgIGF3YWl0IHRoaXMucGx1Z2luLmFwcC52YXVsdC5jcmVhdGUoZmlsZVBhdGgsIGNyZWF0ZVllYXJNYXJrZG93bihkYXRlLCB0aW1lLCBzeW5jRW5yb2xsbWVudC5jb250ZW50KSk7XG4gICAgfVxuICAgIGF3YWl0IHRoaXMucGx1Z2luLnVwc2VydEVucm9sbGVkVG9kb0xpbmVzKHN5bmNFbnJvbGxtZW50LnRvZG9zKTtcbiAgfVxuXG4gIHByaXZhdGUgYXN5bmMgdXBkYXRlTWVtbyhtZW1vOiBSZW5kZXJlZE1lbW8sIGNvbnRlbnQ6IHN0cmluZyk6IFByb21pc2U8dm9pZD4ge1xuICAgIGNvbnN0IGZpbGUgPSB0aGlzLnBsdWdpbi5hcHAudmF1bHQuZ2V0QWJzdHJhY3RGaWxlQnlQYXRoKG1lbW8uZmlsZVBhdGgpO1xuICAgIGlmICghKGZpbGUgaW5zdGFuY2VvZiBURmlsZSkpIHRocm93IG5ldyBFcnJvcignXHU2MjdFXHU0RTBEXHU1MjMwXHU2RTkwXHU2NTg3XHU0RUY2Jyk7XG4gICAgYXdhaXQgdGhpcy5wbHVnaW4uYXBwLnZhdWx0LnByb2Nlc3MoZmlsZSwgdGV4dCA9PiByZXBsYWNlTWVtb0NvbnRlbnQodGV4dCwgbWVtbywgY29udGVudCkpO1xuICB9XG5cbiAgcHJpdmF0ZSBhc3luYyByZW1hcEVkaXRlZE1lbW9GbGFncyhvbGRJZGVudGl0eTogc3RyaW5nLCBtZW1vOiBSZW5kZXJlZE1lbW8sIGNvbnRlbnQ6IHN0cmluZyk6IFByb21pc2U8dm9pZD4ge1xuICAgIGNvbnN0IHBhdGNoZWRNZW1vID0geyAuLi5tZW1vLCBjb250ZW50LCBjb250ZW50TGluZXM6IGNvbnRlbnQuc3BsaXQoL1xccj9cXG4vKSB9O1xuICAgIGNvbnN0IG5leHRJZGVudGl0eSA9IG1lbW9JZGVudGl0eShtZW1vLmZpbGVQYXRoLCBwYXRjaGVkTWVtbyk7XG4gICAgaWYgKG5leHRJZGVudGl0eSA9PT0gb2xkSWRlbnRpdHkpIHJldHVybjtcbiAgICBjb25zdCBwaW5uZWQgPSByZXBsYWNlSWRlbnRpdHkodGhpcy5wbHVnaW4uc2V0dGluZ3MucGlubmVkTWVtb3MsIG9sZElkZW50aXR5LCBuZXh0SWRlbnRpdHkpO1xuICAgIGNvbnN0IHN0YXJyZWQgPSByZXBsYWNlSWRlbnRpdHkodGhpcy5wbHVnaW4uc2V0dGluZ3Muc3RhcnJlZE1lbW9zLCBvbGRJZGVudGl0eSwgbmV4dElkZW50aXR5KTtcbiAgICB0aGlzLnBsdWdpbi5zZXR0aW5ncyA9IHsgLi4udGhpcy5wbHVnaW4uc2V0dGluZ3MsIHBpbm5lZE1lbW9zOiBwaW5uZWQsIHN0YXJyZWRNZW1vczogc3RhcnJlZCB9O1xuICAgIGF3YWl0IHRoaXMucGx1Z2luLnNhdmVTZXR0aW5ncygpO1xuICB9XG5cbiAgcHJpdmF0ZSBhc3luYyBkZWxldGVNZW1vKG1lbW86IFJlbmRlcmVkTWVtbyk6IFByb21pc2U8dm9pZD4ge1xuICAgIGNvbnN0IGZpbGUgPSB0aGlzLnBsdWdpbi5hcHAudmF1bHQuZ2V0QWJzdHJhY3RGaWxlQnlQYXRoKG1lbW8uZmlsZVBhdGgpO1xuICAgIGlmICghKGZpbGUgaW5zdGFuY2VvZiBURmlsZSkpIHJldHVybjtcbiAgICBpZiAoIXRoaXMucGx1Z2luLnNldHRpbmdzLnNvZnREZWxldGUpIHtcbiAgICAgIGF3YWl0IHRoaXMucGx1Z2luLmFwcC52YXVsdC5wcm9jZXNzKGZpbGUsIHRleHQgPT4gZGVsZXRlTWVtb1RvVHJhc2godGV4dCwgbWVtbyk/LnllYXJUZXh0ID8/IHRleHQpO1xuICAgICAgYXdhaXQgdGhpcy5yZW1vdmVNZW1vRmxhZ3MobWVtby5pZGVudGl0eSk7XG4gICAgICBhd2FpdCB0aGlzLnBsdWdpbi5zeW5jUmVtaW5kZXJTdGF0ZSgpO1xuICAgICAgYXdhaXQgdGhpcy5yZWxvYWRNZW1vcygpO1xuICAgICAgcmV0dXJuO1xuICAgIH1cblxuICAgIGNvbnN0IHJlc3VsdCA9IGRlbGV0ZU1lbW9Ub1RyYXNoKGF3YWl0IHRoaXMucGx1Z2luLmFwcC52YXVsdC5yZWFkKGZpbGUpLCBtZW1vKTtcbiAgICBpZiAoIXJlc3VsdCkgcmV0dXJuO1xuICAgIGF3YWl0IHRoaXMucGx1Z2luLmFwcC52YXVsdC5tb2RpZnkoZmlsZSwgcmVzdWx0LnllYXJUZXh0KTtcbiAgICBjb25zdCB0cmFzaFBhdGggPSBgJHt0aGlzLnBsdWdpbi5zZXR0aW5ncy5mb2xkZXJ9L190cmFzaC5tZGA7XG4gICAgY29uc3QgdHJhc2hGaWxlID0gdGhpcy5wbHVnaW4uYXBwLnZhdWx0LmdldEFic3RyYWN0RmlsZUJ5UGF0aCh0cmFzaFBhdGgpO1xuICAgIGlmICh0cmFzaEZpbGUgaW5zdGFuY2VvZiBURmlsZSkge1xuICAgICAgYXdhaXQgdGhpcy5wbHVnaW4uYXBwLnZhdWx0LnByb2Nlc3ModHJhc2hGaWxlLCB0ZXh0ID0+IGFwcGVuZFRyYXNoQmxvY2sodGV4dCwgbWVtby5kYXRlLCByZXN1bHQudHJhc2hCbG9jaywgdGhpcy5wbHVnaW4uc2V0dGluZ3MubWF4VHJhc2hNZW1vcykpO1xuICAgIH0gZWxzZSB7XG4gICAgICBhd2FpdCB0aGlzLnBsdWdpbi5hcHAudmF1bHQuY3JlYXRlKHRyYXNoUGF0aCwgYXBwZW5kVHJhc2hCbG9jaygnJywgbWVtby5kYXRlLCByZXN1bHQudHJhc2hCbG9jaywgdGhpcy5wbHVnaW4uc2V0dGluZ3MubWF4VHJhc2hNZW1vcykpO1xuICAgIH1cbiAgICBhd2FpdCB0aGlzLnJlbW92ZU1lbW9GbGFncyhtZW1vLmlkZW50aXR5KTtcbiAgICBhd2FpdCB0aGlzLnBsdWdpbi5zeW5jUmVtaW5kZXJTdGF0ZSgpO1xuICAgIGF3YWl0IHRoaXMucmVsb2FkTWVtb3MoKTtcbiAgfVxuXG4gIHByaXZhdGUgYXN5bmMgdG9nZ2xlQ2hlY2tib3gobWVtbzogUmVuZGVyZWRNZW1vLCBjaGVja2JveEluZGV4OiBudW1iZXIsIGNoZWNrZWQ6IGJvb2xlYW4pOiBQcm9taXNlPHZvaWQ+IHtcbiAgICBjb25zdCBmaWxlID0gdGhpcy5wbHVnaW4uYXBwLnZhdWx0LmdldEFic3RyYWN0RmlsZUJ5UGF0aChtZW1vLmZpbGVQYXRoKTtcbiAgICBpZiAoIShmaWxlIGluc3RhbmNlb2YgVEZpbGUpKSByZXR1cm47XG4gICAgYXdhaXQgdGhpcy5wbHVnaW4uYXBwLnZhdWx0LnByb2Nlc3MoZmlsZSwgdGV4dCA9PiB0b2dnbGVNZW1vQ2hlY2tib3godGV4dCwgbWVtbywgY2hlY2tib3hJbmRleCwgY2hlY2tlZCkpO1xuICAgIGlmIChtZW1vLmNoZWNrYm94ZXNbY2hlY2tib3hJbmRleF0/LnJlbWluZGVySWQpIGF3YWl0IHRoaXMucGx1Z2luLnN5bmNSZW1pbmRlclN0YXRlKCk7XG4gICAgYXdhaXQgdGhpcy5yZWxvYWRNZW1vcygpO1xuICB9XG5cbiAgcHJpdmF0ZSBzdGFydEVkaXRpbmcobWVtbzogUmVuZGVyZWRNZW1vKTogdm9pZCB7XG4gICAgaWYgKCF0aGlzLmlucHV0RWwpIHJldHVybjtcbiAgICB0aGlzLmVkaXRpbmdNZW1vID0gbWVtbztcbiAgICB0aGlzLmlucHV0RWwudmFsdWUgPSBtZW1vLmNvbnRlbnQ7XG4gICAgdGhpcy5pbnB1dEVsLmZvY3VzKCk7XG4gICAgdGhpcy5pbnB1dENhcmRFbD8uYWRkQ2xhc3MoJ2lzLWVkaXRpbmcnKTtcbiAgICB0aGlzLmlucHV0Q2FyZEVsPy5hZGRDbGFzcygnaGFzLWNvbnRlbnQnKTtcbiAgICB0aGlzLnNob3dDYW5jZWxCdXR0b24odHJ1ZSk7XG4gICAgdGhpcy5hdXRvUmVzaXplSW5wdXQoKTtcbiAgICB0aGlzLnJlbmRlclRhZ1N1Z2dlc3Rpb25zKCk7XG4gIH1cblxuICBwcml2YXRlIGNhbmNlbEVkaXRpbmcoY2FuY2VsPzogSFRNTEVsZW1lbnQpOiB2b2lkIHtcbiAgICB0aGlzLmVkaXRpbmdNZW1vID0gbnVsbDtcbiAgICB0aGlzLmlucHV0Q2FyZEVsPy5yZW1vdmVDbGFzcygnaXMtZWRpdGluZycpO1xuICAgIHRoaXMuc2hvd0NhbmNlbEJ1dHRvbihmYWxzZSwgY2FuY2VsKTtcbiAgICBpZiAodGhpcy5pbnB1dEVsKSB7XG4gICAgICB0aGlzLmlucHV0RWwudmFsdWUgPSB0aGlzLnBsdWdpbi5zZXR0aW5ncy5kcmFmdHNbRFJBRlRfS0VZXT8uaW5wdXRUZXh0ID8/ICcnO1xuICAgICAgdGhpcy5hdXRvUmVzaXplSW5wdXQoKTtcbiAgICAgIHRoaXMucmVuZGVyVGFnU3VnZ2VzdGlvbnMoKTtcbiAgICAgIHRoaXMuaW5wdXRDYXJkRWw/LnRvZ2dsZUNsYXNzKCdoYXMtY29udGVudCcsIHRoaXMuaW5wdXRFbC52YWx1ZS50cmltKCkubGVuZ3RoID4gMCk7XG4gICAgfVxuICB9XG5cbiAgcHJpdmF0ZSBzaG93Q2FuY2VsQnV0dG9uKHNob3c6IGJvb2xlYW4sIGJ1dHRvbj86IEhUTUxFbGVtZW50KTogdm9pZCB7XG4gICAgY29uc3QgY2FuY2VsID0gYnV0dG9uID8/IHRoaXMuaW5wdXRDYXJkRWw/LnF1ZXJ5U2VsZWN0b3IoJy5tZW1vcmlhLWNhbmNlbC1idG4nKTtcbiAgICBpZiAoY2FuY2VsIGluc3RhbmNlb2YgSFRNTEVsZW1lbnQpIGNhbmNlbC50b2dnbGVDbGFzcygnbWVtb3JpYS1oaWRkZW4nLCAhc2hvdyk7XG4gIH1cblxuICBwcml2YXRlIGFzeW5jIG9wZW5Tb3VyY2UoZmlsZVBhdGg6IHN0cmluZyk6IFByb21pc2U8dm9pZD4ge1xuICAgIGNvbnN0IGZpbGUgPSB0aGlzLnBsdWdpbi5hcHAudmF1bHQuZ2V0QWJzdHJhY3RGaWxlQnlQYXRoKGZpbGVQYXRoKTtcbiAgICBpZiAoZmlsZSBpbnN0YW5jZW9mIFRGaWxlKSBhd2FpdCB0aGlzLnBsdWdpbi5hcHAud29ya3NwYWNlLmdldExlYWYoJ3RhYicpLm9wZW5GaWxlKGZpbGUpO1xuICB9XG5cbiAgcHJpdmF0ZSBhc3luYyB0b2dnbGVNZW1vRmxhZyhtZW1vOiBSZW5kZXJlZE1lbW8sIGZsYWc6ICdwaW4nIHwgJ3N0YXInKTogUHJvbWlzZTx2b2lkPiB7XG4gICAgY29uc3Qga2V5ID0gZmxhZyA9PT0gJ3BpbicgPyAncGlubmVkTWVtb3MnIDogJ3N0YXJyZWRNZW1vcyc7XG4gICAgY29uc3QgY3VycmVudCA9IG5ldyBTZXQodGhpcy5wbHVnaW4uc2V0dGluZ3Nba2V5XSk7XG4gICAgY29uc3Qgd2lsbEVuYWJsZSA9ICFjdXJyZW50LmhhcyhtZW1vLmlkZW50aXR5KTtcbiAgICBpZiAod2lsbEVuYWJsZSkgY3VycmVudC5hZGQobWVtby5pZGVudGl0eSk7XG4gICAgZWxzZSBjdXJyZW50LmRlbGV0ZShtZW1vLmlkZW50aXR5KTtcbiAgICB0aGlzLnBsdWdpbi5zZXR0aW5ncyA9IHsgLi4udGhpcy5wbHVnaW4uc2V0dGluZ3MsIFtrZXldOiBbLi4uY3VycmVudF0gfTtcbiAgICBhd2FpdCB0aGlzLnBsdWdpbi5zYXZlU2V0dGluZ3MoKTtcbiAgICBhd2FpdCB0aGlzLnJlbG9hZE1lbW9zKCk7XG4gICAgbmV3IE5vdGljZSh3aWxsRW5hYmxlID8gKGZsYWcgPT09ICdwaW4nID8gJ1x1NURGMlx1N0Y2RVx1OTg3NicgOiAnXHU1REYyXHU2NTM2XHU4NUNGJykgOiAoZmxhZyA9PT0gJ3BpbicgPyAnXHU1REYyXHU1M0Q2XHU2RDg4XHU3RjZFXHU5ODc2JyA6ICdcdTVERjJcdTUzRDZcdTZEODhcdTY1MzZcdTg1Q0YnKSk7XG4gIH1cblxuICBwcml2YXRlIGFzeW5jIHJlbW92ZU1lbW9GbGFncyhpZGVudGl0eTogc3RyaW5nKTogUHJvbWlzZTx2b2lkPiB7XG4gICAgY29uc3QgcGlubmVkTWVtb3MgPSB0aGlzLnBsdWdpbi5zZXR0aW5ncy5waW5uZWRNZW1vcy5maWx0ZXIoaXRlbSA9PiBpdGVtICE9PSBpZGVudGl0eSk7XG4gICAgY29uc3Qgc3RhcnJlZE1lbW9zID0gdGhpcy5wbHVnaW4uc2V0dGluZ3Muc3RhcnJlZE1lbW9zLmZpbHRlcihpdGVtID0+IGl0ZW0gIT09IGlkZW50aXR5KTtcbiAgICBpZiAocGlubmVkTWVtb3MubGVuZ3RoID09PSB0aGlzLnBsdWdpbi5zZXR0aW5ncy5waW5uZWRNZW1vcy5sZW5ndGggJiYgc3RhcnJlZE1lbW9zLmxlbmd0aCA9PT0gdGhpcy5wbHVnaW4uc2V0dGluZ3Muc3RhcnJlZE1lbW9zLmxlbmd0aCkgcmV0dXJuO1xuICAgIHRoaXMucGx1Z2luLnNldHRpbmdzID0geyAuLi50aGlzLnBsdWdpbi5zZXR0aW5ncywgcGlubmVkTWVtb3MsIHN0YXJyZWRNZW1vcyB9O1xuICAgIGF3YWl0IHRoaXMucGx1Z2luLnNhdmVTZXR0aW5ncygpO1xuICB9XG5cbiAgcHJpdmF0ZSBzY2hlZHVsZURyYWZ0U2F2ZSgpOiB2b2lkIHtcbiAgICBpZiAodGhpcy5lZGl0aW5nTWVtbykgcmV0dXJuO1xuICAgIGlmICh0aGlzLmRyYWZ0U2F2ZVRpbWVyICE9PSBudWxsKSB3aW5kb3cuY2xlYXJUaW1lb3V0KHRoaXMuZHJhZnRTYXZlVGltZXIpO1xuICAgIHRoaXMuZHJhZnRTYXZlVGltZXIgPSB3aW5kb3cuc2V0VGltZW91dCgoKSA9PiB7XG4gICAgICB0aGlzLmRyYWZ0U2F2ZVRpbWVyID0gbnVsbDtcbiAgICAgIHRoaXMuZmx1c2hEcmFmdFNhdmUoKTtcbiAgICB9LCA0MDApO1xuICB9XG5cbiAgcHJpdmF0ZSBmbHVzaERyYWZ0U2F2ZSgpOiB2b2lkIHtcbiAgICBpZiAodGhpcy5lZGl0aW5nTWVtbyB8fCAhdGhpcy5pbnB1dEVsKSByZXR1cm47XG4gICAgY29uc3QgdGV4dCA9IHRoaXMuaW5wdXRFbC52YWx1ZTtcbiAgICB0aGlzLnBsdWdpbi5zZXR0aW5ncyA9IHRleHQudHJpbSgpLmxlbmd0aCA+IDBcbiAgICAgID8gd2l0aERyYWZ0KHRoaXMucGx1Z2luLnNldHRpbmdzLCBEUkFGVF9LRVksIHRleHQsIG5ldyBEYXRlKCkudG9JU09TdHJpbmcoKSlcbiAgICAgIDogd2l0aG91dERyYWZ0KHRoaXMucGx1Z2luLnNldHRpbmdzLCBEUkFGVF9LRVkpO1xuICAgIHZvaWQgdGhpcy5wbHVnaW4uc2F2ZVNldHRpbmdzKCk7XG4gIH1cblxuICBwcml2YXRlIGNsZWFyRHJhZnRTYXZlVGltZXIoKTogdm9pZCB7XG4gICAgaWYgKHRoaXMuZHJhZnRTYXZlVGltZXIgIT09IG51bGwpIHdpbmRvdy5jbGVhclRpbWVvdXQodGhpcy5kcmFmdFNhdmVUaW1lcik7XG4gICAgdGhpcy5kcmFmdFNhdmVUaW1lciA9IG51bGw7XG4gIH1cblxuICBwcml2YXRlIGhhbmRsZUlucHV0S2V5ZG93bihldmVudDogS2V5Ym9hcmRFdmVudCk6IHZvaWQge1xuICAgIGlmICgoZXZlbnQubWV0YUtleSB8fCBldmVudC5jdHJsS2V5KSAmJiBldmVudC5rZXkgPT09ICdFbnRlcicpIHtcbiAgICAgIGV2ZW50LnByZXZlbnREZWZhdWx0KCk7XG4gICAgICB2b2lkIHRoaXMuc3VibWl0SW5wdXQoKTtcbiAgICAgIHJldHVybjtcbiAgICB9XG4gICAgaWYgKGV2ZW50LmtleSA9PT0gJ1RhYicpIHtcbiAgICAgIGNvbnN0IGNvbXBsZXRlZCA9IHRoaXMuYXBwbHlGaXJzdFRhZ1N1Z2dlc3Rpb24oKTtcbiAgICAgIGV2ZW50LnByZXZlbnREZWZhdWx0KCk7XG4gICAgICBpZiAoIWNvbXBsZXRlZCkgdGhpcy5pbnNlcnRBdEN1cnNvcignICAnKTtcbiAgICAgIHJldHVybjtcbiAgICB9XG4gICAgaWYgKGV2ZW50LmtleSA9PT0gJ0VudGVyJyAmJiB0aGlzLmlucHV0RWwpIHtcbiAgICAgIGNvbnN0IGNvbnRpbnVhdGlvbiA9IGdldExpc3RDb250aW51YXRpb24odGhpcy5pbnB1dEVsLnZhbHVlLCB0aGlzLmlucHV0RWwuc2VsZWN0aW9uU3RhcnQpO1xuICAgICAgaWYgKGNvbnRpbnVhdGlvbikge1xuICAgICAgICBldmVudC5wcmV2ZW50RGVmYXVsdCgpO1xuICAgICAgICB0aGlzLmluc2VydEF0Q3Vyc29yKGBcXG4ke2NvbnRpbnVhdGlvbn1gKTtcbiAgICAgIH1cbiAgICB9XG4gIH1cblxuICBwcml2YXRlIGluc2VydEF0Q3Vyc29yKHRleHQ6IHN0cmluZyk6IHZvaWQge1xuICAgIGNvbnN0IGlucHV0ID0gdGhpcy5pbnB1dEVsO1xuICAgIGlmICghaW5wdXQpIHJldHVybjtcbiAgICBjb25zdCBzdGFydCA9IGlucHV0LnNlbGVjdGlvblN0YXJ0O1xuICAgIGNvbnN0IGVuZCA9IGlucHV0LnNlbGVjdGlvbkVuZDtcbiAgICBpbnB1dC52YWx1ZSA9IGAke2lucHV0LnZhbHVlLnNsaWNlKDAsIHN0YXJ0KX0ke3RleHR9JHtpbnB1dC52YWx1ZS5zbGljZShlbmQpfWA7XG4gICAgaW5wdXQuc2VsZWN0aW9uU3RhcnQgPSBzdGFydCArIHRleHQubGVuZ3RoO1xuICAgIGlucHV0LnNlbGVjdGlvbkVuZCA9IHN0YXJ0ICsgdGV4dC5sZW5ndGg7XG4gICAgaW5wdXQuZGlzcGF0Y2hFdmVudChuZXcgRXZlbnQoJ2lucHV0JykpO1xuICAgIGlucHV0LmZvY3VzKCk7XG4gIH1cblxuICBwcml2YXRlIGFwcGx5Rmlyc3RUYWdTdWdnZXN0aW9uKCk6IGJvb2xlYW4ge1xuICAgIGNvbnN0IHRhZyA9IHRoaXMuY3VycmVudFRhZ1N1Z2dlc3Rpb25zKClbMF07XG4gICAgaWYgKCF0YWcgfHwgIXRoaXMuaW5wdXRFbCkgcmV0dXJuIGZhbHNlO1xuICAgIHRoaXMuY29tcGxldGVDdXJyZW50VGFnKHRhZyk7XG4gICAgcmV0dXJuIHRydWU7XG4gIH1cblxuICBwcml2YXRlIGNvbXBsZXRlQ3VycmVudFRhZyh0YWc6IHN0cmluZyk6IHZvaWQge1xuICAgIGNvbnN0IGlucHV0ID0gdGhpcy5pbnB1dEVsO1xuICAgIGlmICghaW5wdXQpIHJldHVybjtcbiAgICBjb25zdCBiZWZvcmUgPSBpbnB1dC52YWx1ZS5zbGljZSgwLCBpbnB1dC5zZWxlY3Rpb25TdGFydCk7XG4gICAgY29uc3QgYWZ0ZXIgPSBpbnB1dC52YWx1ZS5zbGljZShpbnB1dC5zZWxlY3Rpb25FbmQpO1xuICAgIGNvbnN0IG1hdGNoID0gYmVmb3JlLm1hdGNoKC8oXnxcXHMpIyhbXFxwe0x9XFxwe059Xy8tXSopJC91KTtcbiAgICBpZiAoIW1hdGNoKSB7XG4gICAgICB0aGlzLmluc2VydEF0Q3Vyc29yKGAjJHt0YWd9YCk7XG4gICAgICByZXR1cm47XG4gICAgfVxuICAgIGNvbnN0IHByZWZpeFN0YXJ0ID0gYmVmb3JlLmxlbmd0aCAtIG1hdGNoWzJdLmxlbmd0aDtcbiAgICBpbnB1dC52YWx1ZSA9IGAke2JlZm9yZS5zbGljZSgwLCBwcmVmaXhTdGFydCl9JHt0YWd9JHthZnRlcn1gO1xuICAgIGNvbnN0IGN1cnNvciA9IHByZWZpeFN0YXJ0ICsgdGFnLmxlbmd0aDtcbiAgICBpbnB1dC5zZWxlY3Rpb25TdGFydCA9IGN1cnNvcjtcbiAgICBpbnB1dC5zZWxlY3Rpb25FbmQgPSBjdXJzb3I7XG4gICAgaW5wdXQuZGlzcGF0Y2hFdmVudChuZXcgRXZlbnQoJ2lucHV0JykpO1xuICAgIGlucHV0LmZvY3VzKCk7XG4gIH1cblxuICBwcml2YXRlIGF1dG9SZXNpemVJbnB1dCgpOiB2b2lkIHtcbiAgICBjb25zdCBpbnB1dCA9IHRoaXMuaW5wdXRFbDtcbiAgICBpZiAoIWlucHV0KSByZXR1cm47XG4gICAgaW5wdXQuc3R5bGUuaGVpZ2h0ID0gJ2F1dG8nO1xuICAgIGlucHV0LnN0eWxlLmhlaWdodCA9IGAke01hdGgubWluKGlucHV0LnNjcm9sbEhlaWdodCwgd2luZG93LmlubmVySGVpZ2h0ICogMC40KX1weGA7XG4gIH1cblxuICBwcml2YXRlIGZpbHRlcmVkRGF5cygpOiByZWFkb25seSBSZW5kZXJlZERheVtdIHtcbiAgICBjb25zdCBzZWFyY2ggPSB0aGlzLnNlYXJjaFF1ZXJ5O1xuICAgIHJldHVybiB0aGlzLnJlbmRlcmVkRGF5c1xuICAgICAgLm1hcChkYXkgPT4gKHsgLi4uZGF5LCBtZW1vczogZGF5Lm1lbW9zLmZpbHRlcihtZW1vID0+IHRoaXMubWF0Y2hlc0FjdGl2ZUZpbHRlcihtZW1vKSAmJiB0aGlzLm1hdGNoZXNTZWFyY2gobWVtbywgc2VhcmNoKSkgfSkpXG4gICAgICAuZmlsdGVyKGRheSA9PiBkYXkubWVtb3MubGVuZ3RoID4gMCk7XG4gIH1cblxuICBwcml2YXRlIGZpbHRlcmVkTWVtb0NvdW50KCk6IG51bWJlciB7XG4gICAgcmV0dXJuIHRoaXMuZmlsdGVyZWREYXlzKCkucmVkdWNlKChzdW0sIGRheSkgPT4gc3VtICsgZGF5Lm1lbW9zLmxlbmd0aCwgMCk7XG4gIH1cblxuICBwcml2YXRlIG1hdGNoZXNTZWFyY2gobWVtbzogUmVuZGVyZWRNZW1vLCBzZWFyY2g6IHN0cmluZyk6IGJvb2xlYW4ge1xuICAgIGlmICghc2VhcmNoKSByZXR1cm4gdHJ1ZTtcbiAgICBjb25zdCBoYXlzdGFjayA9IGAke21lbW8uZGF0ZX0gJHttZW1vLnRpbWV9ICR7bWVtby5jb250ZW50fSAke21lbW8udGFncy5tYXAodGFnID0+IGAjJHt0YWd9YCkuam9pbignICcpfWAudG9Mb3dlckNhc2UoKTtcbiAgICByZXR1cm4gaGF5c3RhY2suaW5jbHVkZXMoc2VhcmNoKTtcbiAgfVxuXG4gIHByaXZhdGUgbWF0Y2hlc0FjdGl2ZUZpbHRlcihtZW1vOiBSZW5kZXJlZE1lbW8pOiBib29sZWFuIHtcbiAgICBpZiAodGhpcy5hY3RpdmVGaWx0ZXIua2luZCA9PT0gJ3llYXInKSByZXR1cm4gbWVtby5kYXRlLnN0YXJ0c1dpdGgodGhpcy5hY3RpdmVGaWx0ZXIudmFsdWUpO1xuICAgIGlmICh0aGlzLmFjdGl2ZUZpbHRlci5raW5kID09PSAnZGF0ZScpIHJldHVybiBtZW1vLmRhdGUgPT09IHRoaXMuYWN0aXZlRmlsdGVyLnZhbHVlO1xuICAgIGlmICh0aGlzLmFjdGl2ZUZpbHRlci5raW5kID09PSAndGFnJykgcmV0dXJuIG1lbW8udGFncy5pbmNsdWRlcyh0aGlzLmFjdGl2ZUZpbHRlci52YWx1ZSk7XG4gICAgY29uc3QgdG9kYXkgPSBmb3JtYXREYXRlKG5ldyBEYXRlKCkpO1xuICAgIGNvbnN0IHdlZWtTdGFydCA9IHN0YXJ0T2ZXZWVrKG5ldyBEYXRlKCkpO1xuICAgIHN3aXRjaCAodGhpcy5hY3RpdmVGaWx0ZXIudmFsdWUpIHtcbiAgICAgIGNhc2UgJ2FsbCc6IHJldHVybiB0cnVlO1xuICAgICAgY2FzZSAncGlubmVkJzogcmV0dXJuIG1lbW8ucGlubmVkO1xuICAgICAgY2FzZSAnc3RhcnJlZCc6IHJldHVybiBtZW1vLnN0YXJyZWQ7XG4gICAgICBjYXNlICd0b2RheSc6IHJldHVybiBtZW1vLmRhdGUgPT09IHRvZGF5O1xuICAgICAgY2FzZSAnd2Vlayc6IHJldHVybiBuZXcgRGF0ZShgJHttZW1vLmRhdGV9VDAwOjAwOjAwYCkgPj0gd2Vla1N0YXJ0O1xuICAgICAgY2FzZSAndG9kbyc6IHJldHVybiBtZW1vLmNoZWNrYm94ZXMubGVuZ3RoID4gMDtcbiAgICAgIGNhc2UgJ3Jldmlldyc6IHJldHVybiBpc1Jldmlld01lbW8obWVtbyk7XG4gICAgICBjYXNlICd1bnRhZ2dlZCc6IHJldHVybiBtZW1vLnRhZ3MubGVuZ3RoID09PSAwO1xuICAgICAgY2FzZSAnaW1hZ2VzJzogcmV0dXJuIGhhc0ltYWdlKG1lbW8uY29udGVudCk7XG4gICAgICBjYXNlICdsaW5rcyc6IHJldHVybiBoYXNMaW5rKG1lbW8uY29udGVudCk7XG4gICAgfVxuICB9XG5cbiAgcHJpdmF0ZSBjYWxjdWxhdGVTdGF0cygpOiBNZW1vU3RhdHMge1xuICAgIGNvbnN0IGFsbE1lbW9zID0gdGhpcy5yZW5kZXJlZERheXMuZmxhdE1hcChkYXkgPT4gZGF5Lm1lbW9zKTtcbiAgICBjb25zdCB0YWdzID0gbmV3IFNldChhbGxNZW1vcy5mbGF0TWFwKG1lbW8gPT4gbWVtby50YWdzKSk7XG4gICAgY29uc3QgY291bnRzQnlEYXRlID0gbmV3IE1hcDxzdHJpbmcsIG51bWJlcj4oKTtcbiAgICBjb25zdCBjb3VudHNCeVllYXIgPSBuZXcgTWFwPHN0cmluZywgbnVtYmVyPigpO1xuICAgIGNvbnN0IGNvdW50c0J5VGFnID0gbmV3IE1hcDxzdHJpbmcsIG51bWJlcj4oKTtcbiAgICBjb25zdCB0b2RheSA9IGZvcm1hdERhdGUobmV3IERhdGUoKSk7XG4gICAgY29uc3Qgd2Vla1N0YXJ0ID0gc3RhcnRPZldlZWsobmV3IERhdGUoKSk7XG4gICAgZm9yIChjb25zdCBkYXkgb2YgdGhpcy5yZW5kZXJlZERheXMpIHtcbiAgICAgIGNvdW50c0J5RGF0ZS5zZXQoZGF5LmRhdGUsIGRheS5tZW1vcy5sZW5ndGgpO1xuICAgICAgY29uc3QgeWVhciA9IGRheS5kYXRlLnNsaWNlKDAsIDQpO1xuICAgICAgY291bnRzQnlZZWFyLnNldCh5ZWFyLCAoY291bnRzQnlZZWFyLmdldCh5ZWFyKSA/PyAwKSArIGRheS5tZW1vcy5sZW5ndGgpO1xuICAgICAgZm9yIChjb25zdCBtZW1vIG9mIGRheS5tZW1vcykge1xuICAgICAgICBmb3IgKGNvbnN0IHRhZyBvZiBtZW1vLnRhZ3MpIGNvdW50c0J5VGFnLnNldCh0YWcsIChjb3VudHNCeVRhZy5nZXQodGFnKSA/PyAwKSArIDEpO1xuICAgICAgfVxuICAgIH1cbiAgICBjb25zdCB0b2RvQ291bnQgPSBhbGxNZW1vcy5yZWR1Y2UoKHN1bSwgbWVtbykgPT4gc3VtICsgbWVtby5jaGVja2JveGVzLmxlbmd0aCwgMCk7XG4gICAgcmV0dXJuIHtcbiAgICAgIG1lbW9Db3VudDogYWxsTWVtb3MubGVuZ3RoLFxuICAgICAgZGF5Q291bnQ6IHRoaXMucmVuZGVyZWREYXlzLmxlbmd0aCxcbiAgICAgIHRhZ0NvdW50OiB0YWdzLnNpemUsXG4gICAgICB0b2RvQ291bnQsXG4gICAgICBvcGVuVG9kb0NvdW50OiBhbGxNZW1vcy5yZWR1Y2UoKHN1bSwgbWVtbykgPT4gc3VtICsgbWVtby5jaGVja2JveGVzLmZpbHRlcihpdGVtID0+ICFpdGVtLmNoZWNrZWQpLmxlbmd0aCwgMCksXG4gICAgICBkb25lVG9kb0NvdW50OiBhbGxNZW1vcy5yZWR1Y2UoKHN1bSwgbWVtbykgPT4gc3VtICsgbWVtby5jaGVja2JveGVzLmZpbHRlcihpdGVtID0+IGl0ZW0uY2hlY2tlZCkubGVuZ3RoLCAwKSxcbiAgICAgIHBpbm5lZENvdW50OiBhbGxNZW1vcy5maWx0ZXIobWVtbyA9PiBtZW1vLnBpbm5lZCkubGVuZ3RoLFxuICAgICAgc3RhcnJlZENvdW50OiBhbGxNZW1vcy5maWx0ZXIobWVtbyA9PiBtZW1vLnN0YXJyZWQpLmxlbmd0aCxcbiAgICAgIHRvZGF5Q291bnQ6IGNvdW50c0J5RGF0ZS5nZXQodG9kYXkpID8/IDAsXG4gICAgICB3ZWVrQ291bnQ6IGFsbE1lbW9zLmZpbHRlcihtZW1vID0+IG5ldyBEYXRlKGAke21lbW8uZGF0ZX1UMDA6MDA6MDBgKSA+PSB3ZWVrU3RhcnQpLmxlbmd0aCxcbiAgICAgIHJldmlld0NvdW50OiBhbGxNZW1vcy5maWx0ZXIoaXNSZXZpZXdNZW1vKS5sZW5ndGgsXG4gICAgICB1bnRhZ2dlZENvdW50OiBhbGxNZW1vcy5maWx0ZXIobWVtbyA9PiBtZW1vLnRhZ3MubGVuZ3RoID09PSAwKS5sZW5ndGgsXG4gICAgICBpbWFnZUNvdW50OiBhbGxNZW1vcy5maWx0ZXIobWVtbyA9PiBoYXNJbWFnZShtZW1vLmNvbnRlbnQpKS5sZW5ndGgsXG4gICAgICBsaW5rQ291bnQ6IGFsbE1lbW9zLmZpbHRlcihtZW1vID0+IGhhc0xpbmsobWVtby5jb250ZW50KSkubGVuZ3RoLFxuICAgICAgeWVhcnM6IFsuLi5jb3VudHNCeVllYXIua2V5cygpXS5zb3J0KChsZWZ0LCByaWdodCkgPT4gcmlnaHQubG9jYWxlQ29tcGFyZShsZWZ0KSksXG4gICAgICB0YWdzOiBbLi4udGFnc10uc29ydCgobGVmdCwgcmlnaHQpID0+IChjb3VudHNCeVRhZy5nZXQocmlnaHQpID8/IDApIC0gKGNvdW50c0J5VGFnLmdldChsZWZ0KSA/PyAwKSB8fCBsZWZ0LmxvY2FsZUNvbXBhcmUocmlnaHQpKSxcbiAgICAgIGNvdW50c0J5WWVhcixcbiAgICAgIGNvdW50c0J5RGF0ZSxcbiAgICAgIGNvdW50c0J5VGFnXG4gICAgfTtcbiAgfVxuXG4gIHByaXZhdGUgYXN5bmMgZW5zdXJlRm9sZGVyKGZvbGRlcjogc3RyaW5nKTogUHJvbWlzZTx2b2lkPiB7XG4gICAgY29uc3QgcGFydHMgPSBmb2xkZXIuc3BsaXQoJy8nKS5maWx0ZXIoQm9vbGVhbik7XG4gICAgbGV0IGN1cnJlbnQgPSAnJztcbiAgICBmb3IgKGNvbnN0IHBhcnQgb2YgcGFydHMpIHtcbiAgICAgIGN1cnJlbnQgPSBjdXJyZW50ID8gYCR7Y3VycmVudH0vJHtwYXJ0fWAgOiBwYXJ0O1xuICAgICAgaWYgKCF0aGlzLnBsdWdpbi5hcHAudmF1bHQuZ2V0QWJzdHJhY3RGaWxlQnlQYXRoKGN1cnJlbnQpKSBhd2FpdCB0aGlzLnBsdWdpbi5hcHAudmF1bHQuY3JlYXRlRm9sZGVyKGN1cnJlbnQpO1xuICAgIH1cbiAgfVxuXG4gIHByaXZhdGUgcmVuZGVySGVhdG1hcChwYXJlbnQ6IEhUTUxFbGVtZW50LCBjb3VudHNCeURhdGU6IFJlYWRvbmx5TWFwPHN0cmluZywgbnVtYmVyPik6IHZvaWQge1xuICAgIGNvbnN0IGhlYXRtYXAgPSBwYXJlbnQuY3JlYXRlRGl2KHsgY2xzOiAnbWVtb3JpYS1oZWF0bWFwJyB9KTtcbiAgICBjb25zdCB0b2RheSA9IG5ldyBEYXRlKCk7XG4gICAgZm9yIChsZXQgY29sID0gMDsgY29sIDwgMTI7IGNvbCArPSAxKSB7XG4gICAgICBjb25zdCBjb2x1bW4gPSBoZWF0bWFwLmNyZWF0ZURpdih7IGNsczogJ21lbW9yaWEtaGVhdG1hcC1jb2wnIH0pO1xuICAgICAgZm9yIChsZXQgcm93ID0gMDsgcm93IDwgNzsgcm93ICs9IDEpIHtcbiAgICAgICAgY29uc3QgZGF0ZSA9IG5ldyBEYXRlKHRvZGF5KTtcbiAgICAgICAgZGF0ZS5zZXREYXRlKHRvZGF5LmdldERhdGUoKSAtICgxMSAtIGNvbCkgKiA3IC0gKDYgLSByb3cpKTtcbiAgICAgICAgY29uc3QgZGF0ZVRleHQgPSBmb3JtYXREYXRlKGRhdGUpO1xuICAgICAgICBjb25zdCBjb3VudCA9IGNvdW50c0J5RGF0ZS5nZXQoZGF0ZVRleHQpID8/IDA7XG4gICAgICAgIGNvbnN0IGFjdGl2ZSA9IHRoaXMuYWN0aXZlRmlsdGVyLmtpbmQgPT09ICdkYXRlJyAmJiB0aGlzLmFjdGl2ZUZpbHRlci52YWx1ZSA9PT0gZGF0ZVRleHQ7XG4gICAgICAgIGNvbnN0IGNlbGwgPSBjb2x1bW4uY3JlYXRlRWwoJ2J1dHRvbicsIHtcbiAgICAgICAgICBjbHM6IGBtZW1vcmlhLWhlYXRtYXAtY2VsbCBsZXZlbC0ke01hdGgubWluKGNvdW50LCA0KX0ke2FjdGl2ZSA/ICcgaXMtYWN0aXZlJyA6ICcnfWAsXG4gICAgICAgICAgYXR0cjogeyAnYXJpYS1sYWJlbCc6IGAke2RhdGVUZXh0fSAke2NvdW50fWAsICdhcmlhLXByZXNzZWQnOiBhY3RpdmUgPyAndHJ1ZScgOiAnZmFsc2UnIH1cbiAgICAgICAgfSk7XG4gICAgICAgIHRoaXMucmVnaXN0ZXJEb21FdmVudChjZWxsLCAnY2xpY2snLCAoKSA9PiB0aGlzLmFwcGx5RmlsdGVyKHsga2luZDogJ2RhdGUnLCB2YWx1ZTogZGF0ZVRleHQgfSkpO1xuICAgICAgfVxuICAgIH1cbiAgfVxuXG4gIHByaXZhdGUgcmVuZGVyTW9udGgocGFyZW50OiBIVE1MRWxlbWVudCwgY291bnRzQnlEYXRlOiBSZWFkb25seU1hcDxzdHJpbmcsIG51bWJlcj4pOiB2b2lkIHtcbiAgICBjb25zdCBub3cgPSBuZXcgRGF0ZSgpO1xuICAgIGNvbnN0IGNhbGVuZGFyID0gcGFyZW50LmNyZWF0ZURpdih7IGNsczogJ21lbW9yaWEtY2FsZW5kYXInIH0pO1xuICAgIGNvbnN0IGhlYWQgPSBjYWxlbmRhci5jcmVhdGVEaXYoeyBjbHM6ICdtZW1vcmlhLWNhbC1oZWFkJyB9KTtcbiAgICBoZWFkLmNyZWF0ZURpdih7IGNsczogJ21lbW9yaWEtY2FsLXRpdGxlJywgdGV4dDogYCR7bm93LmdldEZ1bGxZZWFyKCl9LSR7U3RyaW5nKG5vdy5nZXRNb250aCgpICsgMSkucGFkU3RhcnQoMiwgJzAnKX1gIH0pO1xuICAgIGNvbnN0IHdlZWsgPSBjYWxlbmRhci5jcmVhdGVEaXYoeyBjbHM6ICdtZW1vcmlhLWNhbC13ZWVrLWhlYWQnIH0pO1xuICAgIGZvciAoY29uc3QgbGFiZWwgb2YgWydcdTY1RTUnLCAnXHU0RTAwJywgJ1x1NEU4QycsICdcdTRFMDknLCAnXHU1NkRCJywgJ1x1NEU5NCcsICdcdTUxNkQnXSkgd2Vlay5jcmVhdGVTcGFuKHsgdGV4dDogbGFiZWwgfSk7XG4gICAgY29uc3QgZ3JpZCA9IGNhbGVuZGFyLmNyZWF0ZURpdih7IGNsczogJ21lbW9yaWEtY2FsLWdyaWQnIH0pO1xuICAgIGNvbnN0IGZpcnN0ID0gbmV3IERhdGUobm93LmdldEZ1bGxZZWFyKCksIG5vdy5nZXRNb250aCgpLCAxKTtcbiAgICBmb3IgKGxldCBpbmRleCA9IDA7IGluZGV4IDwgZmlyc3QuZ2V0RGF5KCk7IGluZGV4ICs9IDEpIGdyaWQuY3JlYXRlRGl2KHsgY2xzOiAnbWVtb3JpYS1jYWwtY2VsbCBlbXB0eScgfSk7XG4gICAgY29uc3QgZGF5c0luTW9udGggPSBuZXcgRGF0ZShub3cuZ2V0RnVsbFllYXIoKSwgbm93LmdldE1vbnRoKCkgKyAxLCAwKS5nZXREYXRlKCk7XG4gICAgY29uc3QgdG9kYXkgPSBmb3JtYXREYXRlKG5vdyk7XG4gICAgZm9yIChsZXQgZGF5ID0gMTsgZGF5IDw9IGRheXNJbk1vbnRoOyBkYXkgKz0gMSkge1xuICAgICAgY29uc3QgZGF0ZSA9IGAke25vdy5nZXRGdWxsWWVhcigpfS0ke1N0cmluZyhub3cuZ2V0TW9udGgoKSArIDEpLnBhZFN0YXJ0KDIsICcwJyl9LSR7U3RyaW5nKGRheSkucGFkU3RhcnQoMiwgJzAnKX1gO1xuICAgICAgY29uc3QgY291bnQgPSBjb3VudHNCeURhdGUuZ2V0KGRhdGUpID8/IDA7XG4gICAgICBjb25zdCBhY3RpdmUgPSB0aGlzLmFjdGl2ZUZpbHRlci5raW5kID09PSAnZGF0ZScgJiYgdGhpcy5hY3RpdmVGaWx0ZXIudmFsdWUgPT09IGRhdGU7XG4gICAgICBjb25zdCBjZWxsID0gZ3JpZC5jcmVhdGVFbCgnYnV0dG9uJywge1xuICAgICAgICBjbHM6IGBtZW1vcmlhLWNhbC1jZWxsJHtjb3VudCA+IDAgPyAnIGhhcy1tZW1vJyA6ICcnfSR7ZGF0ZSA9PT0gdG9kYXkgPyAnIGlzLXRvZGF5JyA6ICcnfSR7YWN0aXZlID8gJyBpcy1hY3RpdmUnIDogJyd9YCxcbiAgICAgICAgYXR0cjogeyAnYXJpYS1sYWJlbCc6IGAke2RhdGV9ICR7Y291bnR9IFx1Njc2MVx1N0IxNFx1OEJCMGAsICdhcmlhLXByZXNzZWQnOiBhY3RpdmUgPyAndHJ1ZScgOiAnZmFsc2UnIH1cbiAgICAgIH0pO1xuICAgICAgY2VsbC5jcmVhdGVTcGFuKHsgY2xzOiAnbWVtb3JpYS1jYWwtbnVtJywgdGV4dDogU3RyaW5nKGRheSkgfSk7XG4gICAgICBpZiAoY291bnQgPiAwKSBjZWxsLmNyZWF0ZVNwYW4oeyBjbHM6IGBtZW1vcmlhLWNhbC1kb3QgbGV2ZWwtJHtNYXRoLm1pbihjb3VudCwgNCl9YCB9KTtcbiAgICAgIHRoaXMucmVnaXN0ZXJEb21FdmVudChjZWxsLCAnY2xpY2snLCAoKSA9PiB0aGlzLmFwcGx5RmlsdGVyKHsga2luZDogJ2RhdGUnLCB2YWx1ZTogZGF0ZSB9KSk7XG4gICAgfVxuICB9XG5cbiAgcHJpdmF0ZSByZW5kZXJTdGF0KHBhcmVudDogSFRNTEVsZW1lbnQsIHZhbHVlOiBzdHJpbmcsIGxhYmVsOiBzdHJpbmcpOiB2b2lkIHtcbiAgICBjb25zdCBzdGF0ID0gcGFyZW50LmNyZWF0ZURpdih7IGNsczogJ21lbW9yaWEtc3RhdCcgfSk7XG4gICAgc3RhdC5jcmVhdGVEaXYoeyBjbHM6ICdtZW1vcmlhLXN0YXQtbnVtJywgdGV4dDogdmFsdWUgfSk7XG4gICAgc3RhdC5jcmVhdGVEaXYoeyBjbHM6ICdtZW1vcmlhLXN0YXQtbGFiZWwnLCB0ZXh0OiBsYWJlbCB9KTtcbiAgfVxuXG4gIHByaXZhdGUgcmVuZGVyTmF2SXRlbShwYXJlbnQ6IEhUTUxFbGVtZW50LCBpY29uOiBzdHJpbmcsIGxhYmVsOiBzdHJpbmcsIGFjdGl2ZTogYm9vbGVhbiwgY291bnQ6IG51bWJlciB8IHVuZGVmaW5lZCwgb25DbGljazogKCkgPT4gdm9pZCk6IHZvaWQge1xuICAgIGNvbnN0IGl0ZW0gPSBwYXJlbnQuY3JlYXRlRWwoJ2J1dHRvbicsIHtcbiAgICAgIGNsczogYWN0aXZlID8gJ21lbW9yaWEtbmF2LWl0ZW0gYWN0aXZlJyA6ICdtZW1vcmlhLW5hdi1pdGVtJyxcbiAgICAgIGF0dHI6IHsgJ2FyaWEtcHJlc3NlZCc6IGFjdGl2ZSA/ICd0cnVlJyA6ICdmYWxzZScgfVxuICAgIH0pO1xuICAgIGNvbnN0IGljb25FbCA9IGl0ZW0uY3JlYXRlU3Bhbih7IGNsczogJ21lbW9yaWEtbmF2LWljb24nIH0pO1xuICAgIHNldEljb24oaWNvbkVsLCBpY29uKTtcbiAgICBpdGVtLmNyZWF0ZVNwYW4oeyBjbHM6ICdtZW1vcmlhLW5hdi10ZXh0JywgdGV4dDogbGFiZWwgfSk7XG4gICAgaWYgKGNvdW50ICE9PSB1bmRlZmluZWQpIGl0ZW0uY3JlYXRlU3Bhbih7IGNsczogJ21lbW9yaWEtbmF2LWNvdW50JywgdGV4dDogU3RyaW5nKGNvdW50KSB9KTtcbiAgICB0aGlzLnJlZ2lzdGVyRG9tRXZlbnQoaXRlbSwgJ2NsaWNrJywgb25DbGljayk7XG4gIH1cblxuICBwcml2YXRlIHJlbmRlclRvb2xCdXR0b24ocGFyZW50OiBIVE1MRWxlbWVudCwgaWNvbjogc3RyaW5nLCBsYWJlbDogc3RyaW5nLCBvbkNsaWNrOiAoKSA9PiB2b2lkKTogdm9pZCB7XG4gICAgY29uc3QgYnV0dG9uID0gcGFyZW50LmNyZWF0ZUVsKCdidXR0b24nLCB7IGNsczogJ21lbW9yaWEtdG9vbC1idG4nLCBhdHRyOiB7ICdhcmlhLWxhYmVsJzogbGFiZWwgfSB9KTtcbiAgICBzZXRJY29uKGJ1dHRvbiwgaWNvbik7XG4gICAgdGhpcy5yZWdpc3RlckRvbUV2ZW50KGJ1dHRvbiwgJ2NsaWNrJywgb25DbGljayk7XG4gIH1cblxuICBwcml2YXRlIHJlbmRlclRvcGJhckJ1dHRvbihwYXJlbnQ6IEhUTUxFbGVtZW50LCBpY29uOiBzdHJpbmcsIGxhYmVsOiBzdHJpbmcsIG9uQ2xpY2s6ICgpID0+IHZvaWQgfCBQcm9taXNlPHZvaWQ+KTogSFRNTEVsZW1lbnQge1xuICAgIGNvbnN0IGJ1dHRvbiA9IHBhcmVudC5jcmVhdGVFbCgnYnV0dG9uJywgeyBjbHM6ICdtZW1vcmlhLWljb24tYnRuJywgYXR0cjogeyAnYXJpYS1sYWJlbCc6IGxhYmVsLCB0aXRsZTogbGFiZWwgfSB9KTtcbiAgICBzZXRJY29uKGJ1dHRvbiwgaWNvbik7XG4gICAgdGhpcy5yZWdpc3RlckRvbUV2ZW50KGJ1dHRvbiwgJ2NsaWNrJywgKCkgPT4gdm9pZCBvbkNsaWNrKCkpO1xuICAgIHJldHVybiBidXR0b247XG4gIH1cblxuICBwcml2YXRlIHJlbmRlckNhcmRBY3Rpb24ocGFyZW50OiBIVE1MRWxlbWVudCwgaWNvbjogc3RyaW5nLCBsYWJlbDogc3RyaW5nLCBvbkNsaWNrOiAoKSA9PiB2b2lkIHwgUHJvbWlzZTx2b2lkPik6IHZvaWQge1xuICAgIGNvbnN0IGJ1dHRvbiA9IHBhcmVudC5jcmVhdGVFbCgnYnV0dG9uJywgeyBjbHM6ICdtZW1vcmlhLWljb24tYnRuJywgYXR0cjogeyAnYXJpYS1sYWJlbCc6IGxhYmVsLCB0aXRsZTogbGFiZWwgfSB9KTtcbiAgICBzZXRJY29uKGJ1dHRvbiwgaWNvbik7XG4gICAgdGhpcy5yZWdpc3RlckRvbUV2ZW50KGJ1dHRvbiwgJ2NsaWNrJywgKCkgPT4gdm9pZCBvbkNsaWNrKCkpO1xuICB9XG5cbiAgcHJpdmF0ZSBhcHBseUZpbHRlcihmaWx0ZXI6IEFjdGl2ZUZpbHRlcik6IHZvaWQge1xuICAgIHRoaXMuYWN0aXZlRmlsdGVyID0gZmlsdGVyO1xuICAgIHRoaXMucm9vdEVsPy5yZW1vdmVDbGFzcygnbWVtb3JpYS1zaWRlYmFyLW9wZW4nKTtcbiAgICBpZiAodGhpcy5zaWRlYmFyRWwpIHRoaXMucmVuZGVyU2lkZWJhcih0aGlzLnNpZGViYXJFbCk7XG4gICAgdm9pZCB0aGlzLnJlbmRlckxpc3QoKTtcbiAgICBuZXcgTm90aWNlKGAke3RoaXMuZmlsdGVyTGFiZWwoKSB8fCAnXHU1MTY4XHU5MEU4XHU3QjE0XHU4QkIwJ31cdUZGMUEke3RoaXMuZmlsdGVyZWRNZW1vQ291bnQoKX0gXHU2NzYxXHU3QjE0XHU4QkIwYCk7XG4gIH1cblxuICBwcml2YXRlIGNsZWFyRmlsdGVycygpOiB2b2lkIHtcbiAgICB0aGlzLmFjdGl2ZUZpbHRlciA9IHsga2luZDogJ3ByZXNldCcsIHZhbHVlOiAnYWxsJyB9O1xuICAgIHRoaXMuc2VhcmNoUXVlcnkgPSAnJztcbiAgICBjb25zdCBzZWFyY2ggPSB0aGlzLnJvb3RFbD8ucXVlcnlTZWxlY3RvcignLm1lbW9yaWEtc2VhcmNoJyk7XG4gICAgaWYgKHNlYXJjaCBpbnN0YW5jZW9mIEhUTUxJbnB1dEVsZW1lbnQpIHNlYXJjaC52YWx1ZSA9ICcnO1xuICAgIGlmICh0aGlzLnNpZGViYXJFbCkgdGhpcy5yZW5kZXJTaWRlYmFyKHRoaXMuc2lkZWJhckVsKTtcbiAgICB2b2lkIHRoaXMucmVuZGVyTGlzdCgpO1xuICB9XG5cbiAgcHJpdmF0ZSBpc1ByZXNldEFjdGl2ZSh2YWx1ZTogUHJlc2V0RmlsdGVyKTogYm9vbGVhbiB7XG4gICAgcmV0dXJuIHRoaXMuYWN0aXZlRmlsdGVyLmtpbmQgPT09ICdwcmVzZXQnICYmIHRoaXMuYWN0aXZlRmlsdGVyLnZhbHVlID09PSB2YWx1ZTtcbiAgfVxuXG4gIHByaXZhdGUgZmlsdGVyTGFiZWwoKTogc3RyaW5nIHtcbiAgICBpZiAodGhpcy5hY3RpdmVGaWx0ZXIua2luZCA9PT0gJ3llYXInKSByZXR1cm4gdGhpcy5hY3RpdmVGaWx0ZXIudmFsdWU7XG4gICAgaWYgKHRoaXMuYWN0aXZlRmlsdGVyLmtpbmQgPT09ICdkYXRlJykgcmV0dXJuIHRoaXMuYWN0aXZlRmlsdGVyLnZhbHVlO1xuICAgIGlmICh0aGlzLmFjdGl2ZUZpbHRlci5raW5kID09PSAndGFnJykgcmV0dXJuIGAjJHt0aGlzLmFjdGl2ZUZpbHRlci52YWx1ZX1gO1xuICAgIGNvbnN0IGxhYmVsczogUmVjb3JkPFByZXNldEZpbHRlciwgc3RyaW5nPiA9IHtcbiAgICAgIGFsbDogJycsXG4gICAgICBwaW5uZWQ6ICdcdTdGNkVcdTk4NzYnLFxuICAgICAgc3RhcnJlZDogJ1x1NjUzNlx1ODVDRicsXG4gICAgICB0b2RheTogJ1x1NEVDQVx1NTkyOScsXG4gICAgICB3ZWVrOiAnXHU2NzJDXHU1NDY4JyxcbiAgICAgIHRvZG86ICdcdTVGODVcdTUyOUUnLFxuICAgICAgcmV2aWV3OiAnXHU1NkRFXHU5ODdFJyxcbiAgICAgIHVudGFnZ2VkOiAnXHU2NUUwXHU2ODA3XHU3QjdFJyxcbiAgICAgIGltYWdlczogJ1x1NjcwOVx1NTZGRVx1NzI0NycsXG4gICAgICBsaW5rczogJ1x1NjcwOVx1OTRGRVx1NjNBNSdcbiAgICB9O1xuICAgIHJldHVybiBsYWJlbHNbdGhpcy5hY3RpdmVGaWx0ZXIudmFsdWVdO1xuICB9XG5cbiAgcHJpdmF0ZSByZW5kZXJUYWdTdWdnZXN0aW9ucygpOiB2b2lkIHtcbiAgICBjb25zdCB0YXJnZXQgPSB0aGlzLnRhZ1N1Z2dlc3Rpb25zRWw7XG4gICAgaWYgKCF0YXJnZXQpIHJldHVybjtcbiAgICB0YXJnZXQuZW1wdHkoKTtcbiAgICBjb25zdCBzdWdnZXN0aW9ucyA9IHRoaXMuY3VycmVudFRhZ1N1Z2dlc3Rpb25zKCk7XG4gICAgdGFyZ2V0LnRvZ2dsZUNsYXNzKCdpcy1lbXB0eScsIHN1Z2dlc3Rpb25zLmxlbmd0aCA9PT0gMCk7XG4gICAgZm9yIChjb25zdCB0YWcgb2Ygc3VnZ2VzdGlvbnMuc2xpY2UoMCwgOCkpIHtcbiAgICAgIGNvbnN0IGJ1dHRvbiA9IHRhcmdldC5jcmVhdGVFbCgnYnV0dG9uJywgeyBjbHM6ICdtZW1vcmlhLXRhZy1zdWdnZXN0aW9uJywgdGV4dDogYCMke3RhZ31gIH0pO1xuICAgICAgdGhpcy5yZWdpc3RlckRvbUV2ZW50KGJ1dHRvbiwgJ2NsaWNrJywgKCkgPT4gdGhpcy5jb21wbGV0ZUN1cnJlbnRUYWcodGFnKSk7XG4gICAgfVxuICB9XG5cbiAgcHJpdmF0ZSBjdXJyZW50VGFnU3VnZ2VzdGlvbnMoKTogcmVhZG9ubHkgc3RyaW5nW10ge1xuICAgIGNvbnN0IHN0YXRzID0gdGhpcy5jYWxjdWxhdGVTdGF0cygpO1xuICAgIGNvbnN0IGlucHV0ID0gdGhpcy5pbnB1dEVsO1xuICAgIGlmICghaW5wdXQpIHJldHVybiBzdGF0cy50YWdzLnNsaWNlKDAsIDgpO1xuICAgIGNvbnN0IGJlZm9yZSA9IGlucHV0LnZhbHVlLnNsaWNlKDAsIGlucHV0LnNlbGVjdGlvblN0YXJ0KTtcbiAgICBjb25zdCBtYXRjaCA9IGJlZm9yZS5tYXRjaCgvKF58XFxzKSMoW1xccHtMfVxccHtOfV8vLV0qKSQvdSk7XG4gICAgaWYgKCFtYXRjaCkgcmV0dXJuIHN0YXRzLnRhZ3Muc2xpY2UoMCwgOCk7XG4gICAgY29uc3QgcXVlcnkgPSBtYXRjaFsyXS50b0xvd2VyQ2FzZSgpO1xuICAgIHJldHVybiBzdGF0cy50YWdzLmZpbHRlcih0YWcgPT4gdGFnLnRvTG93ZXJDYXNlKCkuc3RhcnRzV2l0aChxdWVyeSkpO1xuICB9XG5cbiAgcHJpdmF0ZSByZWdpc3RlckxvbmdQcmVzcyhjYXJkOiBIVE1MRWxlbWVudCwgbWVtbzogUmVuZGVyZWRNZW1vKTogdm9pZCB7XG4gICAgbGV0IHRpbWVyOiBudW1iZXIgfCBudWxsID0gbnVsbDtcbiAgICBjb25zdCBjbGVhciA9ICgpID0+IHtcbiAgICAgIGlmICh0aW1lciAhPT0gbnVsbCkge1xuICAgICAgICB3aW5kb3cuY2xlYXJUaW1lb3V0KHRpbWVyKTtcbiAgICAgICAgdGhpcy5sb25nUHJlc3NUaW1lcnMuZGVsZXRlKHRpbWVyKTtcbiAgICAgICAgdGltZXIgPSBudWxsO1xuICAgICAgfVxuICAgIH07XG4gICAgY29uc3Qgc3RhcnQgPSAoKSA9PiB7XG4gICAgICBjbGVhcigpO1xuICAgICAgdGltZXIgPSB3aW5kb3cuc2V0VGltZW91dCgoKSA9PiB7XG4gICAgICAgIGlmICh0aW1lciAhPT0gbnVsbCkgdGhpcy5sb25nUHJlc3NUaW1lcnMuZGVsZXRlKHRpbWVyKTtcbiAgICAgICAgdGltZXIgPSBudWxsO1xuICAgICAgICB0aGlzLnN0YXJ0RWRpdGluZyhtZW1vKTtcbiAgICAgIH0sIExPTkdfUFJFU1NfTVMpO1xuICAgICAgdGhpcy5sb25nUHJlc3NUaW1lcnMuYWRkKHRpbWVyKTtcbiAgICB9O1xuICAgIHRoaXMucmVnaXN0ZXJEb21FdmVudChjYXJkLCAndG91Y2hzdGFydCcsIHN0YXJ0KTtcbiAgICB0aGlzLnJlZ2lzdGVyRG9tRXZlbnQoY2FyZCwgJ3RvdWNoZW5kJywgY2xlYXIpO1xuICAgIHRoaXMucmVnaXN0ZXJEb21FdmVudChjYXJkLCAndG91Y2htb3ZlJywgY2xlYXIpO1xuICAgIHRoaXMucmVnaXN0ZXJEb21FdmVudChjYXJkLCAndG91Y2hjYW5jZWwnLCBjbGVhcik7XG4gICAgdGhpcy5yZWdpc3RlckRvbUV2ZW50KGNhcmQsICdkYmxjbGljaycsICgpID0+IHRoaXMuc3RhcnRFZGl0aW5nKG1lbW8pKTtcbiAgfVxuXG4gIHByaXZhdGUgY2xlYXJMb25nUHJlc3NUaW1lcnMoKTogdm9pZCB7XG4gICAgZm9yIChjb25zdCB0aW1lciBvZiB0aGlzLmxvbmdQcmVzc1RpbWVycykgd2luZG93LmNsZWFyVGltZW91dCh0aW1lcik7XG4gICAgdGhpcy5sb25nUHJlc3NUaW1lcnMuY2xlYXIoKTtcbiAgfVxufVxuXG5jbGFzcyBTdGF0c01vZGFsIGV4dGVuZHMgTW9kYWwge1xuICBjb25zdHJ1Y3RvcihhcHA6IENvbnN0cnVjdG9yUGFyYW1ldGVyczx0eXBlb2YgTW9kYWw+WzBdLCBwcml2YXRlIHJlYWRvbmx5IHN0YXRzOiBNZW1vU3RhdHMpIHtcbiAgICBzdXBlcihhcHApO1xuICB9XG5cbiAgb25PcGVuKCk6IHZvaWQge1xuICAgIHRoaXMudGl0bGVFbC5zZXRUZXh0KCdcdTdFREZcdThCQTEnKTtcbiAgICBjb25zdCByb290ID0gdGhpcy5jb250ZW50RWwuY3JlYXRlRGl2KHsgY2xzOiAnbWVtb3JpYS1zdGF0cy1tb2RhbCcgfSk7XG4gICAgY29uc3QgZ3JpZCA9IHJvb3QuY3JlYXRlRGl2KHsgY2xzOiAnbWVtb3JpYS1tb2RhbC1zdGF0LWdyaWQnIH0pO1xuICAgIHJlbmRlck1vZGFsU3RhdChncmlkLCAnXHU3QjE0XHU4QkIwJywgdGhpcy5zdGF0cy5tZW1vQ291bnQpO1xuICAgIHJlbmRlck1vZGFsU3RhdChncmlkLCAnXHU4QkIwXHU1RjU1XHU1OTI5XHU2NTcwJywgdGhpcy5zdGF0cy5kYXlDb3VudCk7XG4gICAgcmVuZGVyTW9kYWxTdGF0KGdyaWQsICdcdTY4MDdcdTdCN0UnLCB0aGlzLnN0YXRzLnRhZ0NvdW50KTtcbiAgICByZW5kZXJNb2RhbFN0YXQoZ3JpZCwgJ1x1NUY4NVx1NTI5RScsIHRoaXMuc3RhdHMudG9kb0NvdW50KTtcbiAgICByZW5kZXJNb2RhbFN0YXQoZ3JpZCwgJ1x1NjcyQVx1NUI4Q1x1NjIxMCcsIHRoaXMuc3RhdHMub3BlblRvZG9Db3VudCk7XG4gICAgcmVuZGVyTW9kYWxTdGF0KGdyaWQsICdcdTVERjJcdTVCOENcdTYyMTAnLCB0aGlzLnN0YXRzLmRvbmVUb2RvQ291bnQpO1xuICAgIHJlbmRlck1vZGFsU3RhdChncmlkLCAnXHU3RjZFXHU5ODc2JywgdGhpcy5zdGF0cy5waW5uZWRDb3VudCk7XG4gICAgcmVuZGVyTW9kYWxTdGF0KGdyaWQsICdcdTY1MzZcdTg1Q0YnLCB0aGlzLnN0YXRzLnN0YXJyZWRDb3VudCk7XG5cbiAgICByb290LmNyZWF0ZUVsKCdoMycsIHsgdGV4dDogJ1x1NjgwN1x1N0I3RScgfSk7XG4gICAgY29uc3QgdGFnTGlzdCA9IHJvb3QuY3JlYXRlRGl2KHsgY2xzOiAnbWVtb3JpYS1tb2RhbC1saXN0JyB9KTtcbiAgICBmb3IgKGNvbnN0IHRhZyBvZiB0aGlzLnN0YXRzLnRhZ3Muc2xpY2UoMCwgMTYpKSB0YWdMaXN0LmNyZWF0ZURpdih7IHRleHQ6IGAjJHt0YWd9IFx1MDBCNyAke3RoaXMuc3RhdHMuY291bnRzQnlUYWcuZ2V0KHRhZykgPz8gMH1gIH0pO1xuXG4gICAgcm9vdC5jcmVhdGVFbCgnaDMnLCB7IHRleHQ6ICdcdTVFNzRcdTRFRkQnIH0pO1xuICAgIGNvbnN0IHllYXJMaXN0ID0gcm9vdC5jcmVhdGVEaXYoeyBjbHM6ICdtZW1vcmlhLW1vZGFsLWxpc3QnIH0pO1xuICAgIGZvciAoY29uc3QgeWVhciBvZiB0aGlzLnN0YXRzLnllYXJzKSB5ZWFyTGlzdC5jcmVhdGVEaXYoeyB0ZXh0OiBgJHt5ZWFyfSBcdTAwQjcgJHt0aGlzLnN0YXRzLmNvdW50c0J5WWVhci5nZXQoeWVhcikgPz8gMH1gIH0pO1xuICB9XG5cbiAgb25DbG9zZSgpOiB2b2lkIHtcbiAgICB0aGlzLmNvbnRlbnRFbC5lbXB0eSgpO1xuICB9XG59XG5cbmNsYXNzIFllYXJQYW5vcmFtYU1vZGFsIGV4dGVuZHMgTW9kYWwge1xuICBwcml2YXRlIHJlYWRvbmx5IGNsZWFudXBDYWxsYmFja3M6IEFycmF5PCgpID0+IHZvaWQ+ID0gW107XG5cbiAgY29uc3RydWN0b3IoYXBwOiBDb25zdHJ1Y3RvclBhcmFtZXRlcnM8dHlwZW9mIE1vZGFsPlswXSwgcHJpdmF0ZSByZWFkb25seSBzdGF0czogTWVtb1N0YXRzLCBwcml2YXRlIHJlYWRvbmx5IG9uUGlja0RhdGU6IChkYXRlOiBzdHJpbmcpID0+IHZvaWQpIHtcbiAgICBzdXBlcihhcHApO1xuICB9XG5cbiAgb25PcGVuKCk6IHZvaWQge1xuICAgIHRoaXMudGl0bGVFbC5zZXRUZXh0KCdcdTVFNzRcdTg5QzZcdTU2RkUnKTtcbiAgICBjb25zdCByb290ID0gdGhpcy5jb250ZW50RWwuY3JlYXRlRGl2KHsgY2xzOiAnbWVtb3JpYS15ZWFyLW1vZGFsJyB9KTtcbiAgICBmb3IgKGNvbnN0IHllYXIgb2YgdGhpcy5zdGF0cy55ZWFycykge1xuICAgICAgY29uc3Qgc2VjdGlvbiA9IHJvb3QuY3JlYXRlRGl2KHsgY2xzOiAnbWVtb3JpYS15ZWFyLXNlY3Rpb24nIH0pO1xuICAgICAgc2VjdGlvbi5jcmVhdGVFbCgnaDMnLCB7IHRleHQ6IGAke3llYXJ9IFx1MDBCNyAke3RoaXMuc3RhdHMuY291bnRzQnlZZWFyLmdldCh5ZWFyKSA/PyAwfWAgfSk7XG4gICAgICBjb25zdCBtb250aHMgPSBzZWN0aW9uLmNyZWF0ZURpdih7IGNsczogJ21lbW9yaWEteWVhci1tb250aHMnIH0pO1xuICAgICAgZm9yIChsZXQgbW9udGggPSAxOyBtb250aCA8PSAxMjsgbW9udGggKz0gMSkge1xuICAgICAgICBjb25zdCBib3ggPSBtb250aHMuY3JlYXRlRGl2KHsgY2xzOiAnbWVtb3JpYS15ZWFyLW1vbnRoJyB9KTtcbiAgICAgICAgYm94LmNyZWF0ZURpdih7IGNsczogJ21lbW9yaWEteWVhci1tb250aC10aXRsZScsIHRleHQ6IGAke21vbnRofVx1NjcwOGAgfSk7XG4gICAgICAgIGNvbnN0IGRheXMgPSBib3guY3JlYXRlRGl2KHsgY2xzOiAnbWVtb3JpYS15ZWFyLWRheXMnIH0pO1xuICAgICAgICBjb25zdCBkYXlzSW5Nb250aCA9IG5ldyBEYXRlKE51bWJlcih5ZWFyKSwgbW9udGgsIDApLmdldERhdGUoKTtcbiAgICAgICAgZm9yIChsZXQgZGF5ID0gMTsgZGF5IDw9IGRheXNJbk1vbnRoOyBkYXkgKz0gMSkge1xuICAgICAgICAgIGNvbnN0IGRhdGUgPSBgJHt5ZWFyfS0ke1N0cmluZyhtb250aCkucGFkU3RhcnQoMiwgJzAnKX0tJHtTdHJpbmcoZGF5KS5wYWRTdGFydCgyLCAnMCcpfWA7XG4gICAgICAgICAgY29uc3QgY291bnQgPSB0aGlzLnN0YXRzLmNvdW50c0J5RGF0ZS5nZXQoZGF0ZSkgPz8gMDtcbiAgICAgICAgICBjb25zdCBjZWxsID0gZGF5cy5jcmVhdGVFbCgnYnV0dG9uJywgeyBjbHM6IGBtZW1vcmlhLXllYXItZGF5IGxldmVsLSR7TWF0aC5taW4oY291bnQsIDQpfWAsIGF0dHI6IHsgJ2FyaWEtbGFiZWwnOiBgJHtkYXRlfSAke2NvdW50fWAgfSB9KTtcbiAgICAgICAgICB0aGlzLmxpc3RlbihjZWxsLCAnY2xpY2snLCAoKSA9PiB7XG4gICAgICAgICAgICB0aGlzLm9uUGlja0RhdGUoZGF0ZSk7XG4gICAgICAgICAgICB0aGlzLmNsb3NlKCk7XG4gICAgICAgICAgfSk7XG4gICAgICAgIH1cbiAgICAgIH1cbiAgICB9XG4gIH1cblxuICBvbkNsb3NlKCk6IHZvaWQge1xuICAgIHdoaWxlICh0aGlzLmNsZWFudXBDYWxsYmFja3MubGVuZ3RoID4gMCkgdGhpcy5jbGVhbnVwQ2FsbGJhY2tzLnBvcCgpPy4oKTtcbiAgICB0aGlzLmNvbnRlbnRFbC5lbXB0eSgpO1xuICB9XG5cbiAgcHJpdmF0ZSBsaXN0ZW48SyBleHRlbmRzIGtleW9mIEhUTUxFbGVtZW50RXZlbnRNYXA+KGVsZW1lbnQ6IEhUTUxFbGVtZW50LCB0eXBlOiBLLCBsaXN0ZW5lcjogKGV2ZW50OiBIVE1MRWxlbWVudEV2ZW50TWFwW0tdKSA9PiB2b2lkKTogdm9pZCB7XG4gICAgZWxlbWVudC5hZGRFdmVudExpc3RlbmVyKHR5cGUsIGxpc3RlbmVyIGFzIEV2ZW50TGlzdGVuZXIpO1xuICAgIHRoaXMuY2xlYW51cENhbGxiYWNrcy5wdXNoKCgpID0+IGVsZW1lbnQucmVtb3ZlRXZlbnRMaXN0ZW5lcih0eXBlLCBsaXN0ZW5lciBhcyBFdmVudExpc3RlbmVyKSk7XG4gIH1cbn1cblxuZnVuY3Rpb24gcmVuZGVyTW9kYWxTdGF0KHBhcmVudDogSFRNTEVsZW1lbnQsIGxhYmVsOiBzdHJpbmcsIHZhbHVlOiBudW1iZXIpOiB2b2lkIHtcbiAgY29uc3QgaXRlbSA9IHBhcmVudC5jcmVhdGVEaXYoeyBjbHM6ICdtZW1vcmlhLW1vZGFsLXN0YXQnIH0pO1xuICBpdGVtLmNyZWF0ZURpdih7IGNsczogJ21lbW9yaWEtbW9kYWwtc3RhdC12YWx1ZScsIHRleHQ6IFN0cmluZyh2YWx1ZSkgfSk7XG4gIGl0ZW0uY3JlYXRlRGl2KHsgY2xzOiAnbWVtb3JpYS1tb2RhbC1zdGF0LWxhYmVsJywgdGV4dDogbGFiZWwgfSk7XG59XG5cbmZ1bmN0aW9uIGNvbXBhcmVNZW1vc0Rlc2MobGVmdDogTWVtb1JlY29yZCwgcmlnaHQ6IE1lbW9SZWNvcmQpOiBudW1iZXIge1xuICBjb25zdCB0aW1lID0gcmlnaHQudGltZS5sb2NhbGVDb21wYXJlKGxlZnQudGltZSk7XG4gIHJldHVybiB0aW1lICE9PSAwID8gdGltZSA6IHJpZ2h0Lm9yZGluYWxJbkRheSAtIGxlZnQub3JkaW5hbEluRGF5O1xufVxuXG5mdW5jdGlvbiBmb3JtYXREYXRlKGRhdGU6IERhdGUpOiBzdHJpbmcge1xuICByZXR1cm4gYCR7ZGF0ZS5nZXRGdWxsWWVhcigpfS0ke1N0cmluZyhkYXRlLmdldE1vbnRoKCkgKyAxKS5wYWRTdGFydCgyLCAnMCcpfS0ke1N0cmluZyhkYXRlLmdldERhdGUoKSkucGFkU3RhcnQoMiwgJzAnKX1gO1xufVxuXG5mdW5jdGlvbiBmb3JtYXRUaW1lKGRhdGU6IERhdGUpOiBzdHJpbmcge1xuICByZXR1cm4gYCR7U3RyaW5nKGRhdGUuZ2V0SG91cnMoKSkucGFkU3RhcnQoMiwgJzAnKX06JHtTdHJpbmcoZGF0ZS5nZXRNaW51dGVzKCkpLnBhZFN0YXJ0KDIsICcwJyl9YDtcbn1cblxuZnVuY3Rpb24gc3RhcnRPZldlZWsoZGF0ZTogRGF0ZSk6IERhdGUge1xuICBjb25zdCBzdGFydCA9IG5ldyBEYXRlKGRhdGUuZ2V0RnVsbFllYXIoKSwgZGF0ZS5nZXRNb250aCgpLCBkYXRlLmdldERhdGUoKSk7XG4gIHN0YXJ0LnNldERhdGUoc3RhcnQuZ2V0RGF0ZSgpIC0gc3RhcnQuZ2V0RGF5KCkpO1xuICByZXR1cm4gc3RhcnQ7XG59XG5cbmZ1bmN0aW9uIGdldExpc3RDb250aW51YXRpb24odmFsdWU6IHN0cmluZywgY3Vyc29yOiBudW1iZXIpOiBzdHJpbmcgfCBudWxsIHtcbiAgY29uc3QgYmVmb3JlID0gdmFsdWUuc2xpY2UoMCwgY3Vyc29yKTtcbiAgY29uc3QgbGluZSA9IGJlZm9yZS5zbGljZShiZWZvcmUubGFzdEluZGV4T2YoJ1xcbicpICsgMSk7XG4gIGNvbnN0IGNoZWNrYm94ID0gbGluZS5tYXRjaCgvXihcXHMqKS0gXFxbWyB4WF1dXFxzKy4rLyk7XG4gIGlmIChjaGVja2JveCkgcmV0dXJuIGAke2NoZWNrYm94WzFdfS0gWyBdIGA7XG4gIGNvbnN0IGJ1bGxldCA9IGxpbmUubWF0Y2goL14oXFxzKilbLSorXVxccysuKy8pO1xuICBpZiAoYnVsbGV0KSByZXR1cm4gYCR7YnVsbGV0WzFdfS0gYDtcbiAgY29uc3Qgb3JkZXJlZCA9IGxpbmUubWF0Y2goL14oXFxzKikoXFxkKylcXC5cXHMrLisvKTtcbiAgaWYgKG9yZGVyZWQpIHJldHVybiBgJHtvcmRlcmVkWzFdfSR7TnVtYmVyKG9yZGVyZWRbMl0pICsgMX0uIGA7XG4gIHJldHVybiBudWxsO1xufVxuXG5mdW5jdGlvbiBtZW1vSWRlbnRpdHkoZmlsZVBhdGg6IHN0cmluZywgbWVtbzogUGljazxNZW1vUmVjb3JkLCAnZGF0ZScgfCAndGltZScgfCAnb3JkaW5hbEluRGF5Jz4pOiBzdHJpbmcge1xuICByZXR1cm4gYCR7ZmlsZVBhdGh9XHUwMDFGJHttZW1vLmRhdGV9XHUwMDFGJHttZW1vLnRpbWV9XHUwMDFGJHttZW1vLm9yZGluYWxJbkRheX1gO1xufVxuXG5mdW5jdGlvbiByZXBsYWNlSWRlbnRpdHkodmFsdWVzOiByZWFkb25seSBzdHJpbmdbXSwgb2xkSWRlbnRpdHk6IHN0cmluZywgbmV4dElkZW50aXR5OiBzdHJpbmcpOiByZWFkb25seSBzdHJpbmdbXSB7XG4gIHJldHVybiB2YWx1ZXMubWFwKHZhbHVlID0+ICh2YWx1ZSA9PT0gb2xkSWRlbnRpdHkgPyBuZXh0SWRlbnRpdHkgOiB2YWx1ZSkpO1xufVxuXG5mdW5jdGlvbiBoYXNJbWFnZShjb250ZW50OiBzdHJpbmcpOiBib29sZWFuIHtcbiAgcmV0dXJuIC8hXFxbXFxbfCFcXFsuKj9dXFwoLy50ZXN0KGNvbnRlbnQpO1xufVxuXG5mdW5jdGlvbiBoYXNMaW5rKGNvbnRlbnQ6IHN0cmluZyk6IGJvb2xlYW4ge1xuICByZXR1cm4gL1xcW1xcW3xodHRwcz86XFwvXFwvfFxcW1teXFxdXStdXFwoW14pXStcXCkvLnRlc3QoY29udGVudCk7XG59XG5cbmZ1bmN0aW9uIGlzUmV2aWV3TWVtbyhtZW1vOiBNZW1vUmVjb3JkKTogYm9vbGVhbiB7XG4gIHJldHVybiBtZW1vLnRhZ3Muc29tZSh0YWcgPT4gWydcdTU2REVcdTk4N0UnLCAncmV2aWV3JywgJ1x1NTkwRFx1NzZEOCddLmluY2x1ZGVzKHRhZy50b0xvd2VyQ2FzZSgpKSkgfHwgLyhefFxccykjPyhcdTU2REVcdTk4N0V8cmV2aWV3fFx1NTkwRFx1NzZEOCkoXFxzfCQpL2kudGVzdChtZW1vLmNvbnRlbnQpO1xufVxuIl0sCiAgIm1hcHBpbmdzIjogIjs7Ozs7Ozs7Ozs7Ozs7Ozs7Ozs7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUEsSUFBQUEsbUJBQXFHOzs7QUNHOUYsSUFBTSxtQ0FBbUM7OztBQzhDekMsSUFBTSwwQkFBMEI7QUFFdkMsSUFBTSx1QkFBdUI7QUFDN0IsSUFBTSxzQkFBc0I7QUFDNUIsSUFBTSxvQkFBb0I7QUFDMUIsSUFBTSxtQkFBbUI7QUFDekIsSUFBTSw0QkFBNEI7QUFDbEMsSUFBTSxjQUFjO0FBRWIsU0FBUyxrQkFBa0IsTUFBdUM7QUFDdkUsUUFBTSxRQUFRLG1CQUFtQixJQUFJO0FBQ3JDLFFBQU0sT0FBTyxNQUFNLEtBQUssVUFBUSxxQkFBcUIsS0FBSyxJQUFJLENBQUMsR0FBRyxNQUFNLG9CQUFvQixJQUFJLENBQUM7QUFDakcsUUFBTSxZQUFZLGlCQUFpQixLQUFLO0FBQ3hDLFFBQU0sT0FBTyxVQUFVLElBQUksV0FBUyxTQUFTLE9BQU8sS0FBSyxDQUFDO0FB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QU8sU0FBUyxZQUFZLEVBQUUsU0FBUyxPQUFNLFVBQVM7QUFDeEYsV0FBSyxPQUFPLFdBQVcsRUFBRSxHQUFHLEtBQUssT0FBTyxVQUFVLGNBQWMsTUFBTSxLQUFLLEVBQUU7QUFDN0UsWUFBTSxLQUFLLE9BQU8sYUFBYTtBQUFBLElBQ2pDLENBQUMsQ0FBQztBQUVKLFFBQUkseUJBQVEsV0FBVyxFQUNwQixRQUFRLHdCQUF3QixFQUNoQyxRQUFRLDJFQUEyRSxFQUNuRixVQUFVLFlBQVUsT0FBTyxjQUFjLE9BQU8sRUFBRSxRQUFRLE1BQU0sS0FBSyxLQUFLLE9BQU8scUJBQXFCLENBQUMsQ0FBQztBQUUzRyxRQUFJLHlCQUFRLFdBQVcsRUFDcEIsUUFBUSxhQUFhLEVBQ3JCLFFBQVEsNkVBQTZFLEVBQ3JGLFVBQVUsWUFBVSxPQUFPLGNBQWMsUUFBUSxFQUFFLFFBQVEsTUFBTSxLQUFLLEtBQUssT0FBTyxtQkFBbUIsQ0FBQyxDQUFDO0FBRTFHLFFBQUkseUJBQVEsV0FBVyxFQUNwQixRQUFRLDRCQUE0QixFQUNwQyxRQUFRLDBIQUEwSCxFQUNsSSxVQUFVLFlBQVUsT0FBTyxjQUFjLGFBQWEsRUFBRSxRQUFRLE1BQU0sS0FBSyxLQUFLLE9BQU8sNEJBQTRCLEVBQUUsaUJBQWlCLE1BQU0sQ0FBQyxDQUFDLENBQUM7QUFFbEosUUFBSSx5QkFBUSxXQUFXLEVBQ3BCLFFBQVEsNENBQTRDLEVBQ3BELFFBQVEsd0hBQXdILEVBQ2hJLFVBQVUsWUFBVSxPQUFPLGNBQWMsMkJBQTJCLEVBQUUsV0FBVyxFQUFFLFFBQVEsTUFBTSxLQUFLLEtBQUssT0FBTyw0QkFBNEIsRUFBRSxpQkFBaUIsS0FBSyxDQUFDLENBQUMsQ0FBQztBQUFBLEVBQzlLO0FBQ0Y7QUFFQSxTQUFTLFdBQVcsTUFBYyxPQUF1QjtBQUN2RCxNQUFJLFNBQVMsTUFBTyxRQUFPO0FBQzNCLFNBQU8sT0FBTyxRQUFRLElBQUk7QUFDNUI7QUFFQSxTQUFTLGlCQUFpQixLQUEyQztBQUNuRSxRQUFNLE9BQU8sb0JBQUksSUFBWTtBQUM3QixRQUFNLGFBQWEsb0JBQUksSUFBWTtBQUNuQyxhQUFXLE1BQU0sS0FBSztBQUNwQixRQUFJLEtBQUssSUFBSSxFQUFFLEVBQUcsWUFBVyxJQUFJLEVBQUU7QUFBQSxRQUM5QixNQUFLLElBQUksRUFBRTtBQUFBLEVBQ2xCO0FBQ0EsU0FBTyxDQUFDLEdBQUcsVUFBVTtBQUN2QjsiLAogICJuYW1lcyI6IFsiaW1wb3J0X29ic2lkaWFuIiwgIlJFTUlOREVSX01FVEFEQVRBX1BBVFRFUk4iLCAiZm9ybWF0RGF0ZSIsICJmb3JtYXRUaW1lIiwgImxlYWYiLCAidGV4dCJdCn0K
