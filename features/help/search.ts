import type { HelpTopic } from "./content";

/** Lower case without umlaut trouble: "prüfung", "pruefung" and "prufung" all find the same topic. */
export function normalizeQuery(value: string) {
  return value
    .toLocaleLowerCase("de")
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/ß/g, "ss")
    .replace(/ae/g, "a")
    .replace(/oe/g, "o")
    .replace(/ue/g, "u")
    .trim();
}

function textOf(topic: HelpTopic) {
  return normalizeQuery([
    topic.title,
    topic.summary,
    topic.keywords,
    ...topic.body,
    ...(topic.steps ?? []),
    ...(topic.qa ?? []).flatMap((item) => [item.question, item.answer]),
    ...(topic.lists ?? []).flatMap((list) => [list.title ?? "", ...list.items.flatMap((item) => [item.term, item.meaning])]),
  ].join(" "));
}

/** Topics in which every word of the query appears. Title matches come first, then the original order. */
export function searchTopics(topics: readonly HelpTopic[], query: string): HelpTopic[] {
  const tokens = normalizeQuery(query).split(/\s+/).filter(Boolean);
  if (!tokens.length) return [...topics];
  const found: Array<{ topic: HelpTopic; score: number; index: number }> = [];
  topics.forEach((topic, index) => {
    if (!tokens.every((token) => textOf(topic).includes(token))) return;
    const title = normalizeQuery(topic.title);
    found.push({ topic, index, score: tokens.every((token) => title.includes(token)) ? 0 : 1 });
  });
  return found.sort((a, b) => a.score - b.score || a.index - b.index).map((item) => item.topic);
}
