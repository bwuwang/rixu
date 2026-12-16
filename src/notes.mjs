const noteDomains = [
  { name: "学习", tone: "sage", terms: [
    ["复习", /复习|错题|考试|备考/iu], ["刷题", /刷题|算法题|习题/iu],
    ["英语", /英语|单词|听力|四级|六级/iu], ["阅读", /阅读|读书|课本|摘抄/iu], ["学习", /学习|课程|课业|笔记/iu],
  ] },
  { name: "生活", tone: "sand", terms: [
    ["收纳", /收纳|整理房间|书桌/iu], ["做饭", /做饭|食谱|晚餐|早餐|便当|买菜/iu],
    ["运动", /跑步|散步|运动|健身/iu], ["日常", /生活|购物清单|洗衣|家务/iu],
  ] },
  { name: "产品", tone: "moss", terms: [
    ["产品", /产品|功能|需求/iu], ["交互", /交互|界面|按钮|用户体验|用户反馈/iu],
    ["原型", /原型|迭代|\bapp\b|\bux\b/iu], ["日序", /日序|待办应用/iu],
  ] },
  { name: "创意", tone: "lilac", terms: [
    ["写作", /短篇|写作|故事|小说/iu], ["绘画", /插画|绘画|素描|配色灵感/iu],
    ["创作", /创作|创意|摄影|视频脚本/iu],
  ] },
  { name: "旅行", terms: [
    ["行程", /旅行|旅游|旅行路线|旅行攻略/iu], ["交通", /机票|高铁票|订酒店/iu],
  ] },
  { name: "理财", terms: [
    ["收支", /记账|支出预算|每月开销|存钱计划/iu],
  ] },
];

export function initialNoteTopics() {
  return noteDomains.slice(0, 4).map(({ name, tone }, index) => ({ id: `note-topic-${index + 1}`, name, tone }));
}

export function noteKey(value) {
  return value.normalize("NFKC").trim().toLowerCase();
}

export function findNoteTopic(topics, name) {
  return topics.find((topic) => noteKey(topic.name) === noteKey(name));
}

function ruleTitle(text) {
  const first = text.trim().split(/[。！？!?\n]/u, 1)[0].trim() || text.trim();
  const characters = Array.from(first);
  return characters.length > 24 ? `${characters.slice(0, 24).join("")}…` : first;
}

export function archiveNoteLocally(text, topics) {
  const input = noteKey(text);
  const named = topics.filter(({ name }) => {
    const key = noteKey(name);
    return key.length >= 2 && input.includes(key);
  });
  const matches = noteDomains.map(({ name, terms }) => ({
    name, tags: terms.filter(([, pattern]) => pattern.test(input)).map(([tag]) => tag),
  })).filter(({ tags }) => tags.length).sort((a, b) => b.tags.length - a.tags.length);
  const strongest = matches.filter(({ tags }) => tags.length === matches[0]?.tags.length);
  const existing = strongest.filter(({ name }) => findNoteTopic(topics, name));
  const best = existing.length === 1 ? existing[0] : strongest.length === 1 ? strongest[0] : null;
  const topic = named.length === 1 ? named[0] : named.length === 0 && best ? findNoteTopic(topics, best.name) : null;
  const first = matches.find((match) => match.name === topic?.name) ?? best;
  const related = matches.filter((match) => match !== first).flatMap((match) => match.tags);
  const tags = [...new Set([...(first?.tags.slice(0, 2) ?? []), ...related, ...(first?.tags.slice(2) ?? [])])].slice(0, 3);
  return {
    title: ruleTitle(text), topicId: topic?.id ?? "", tags,
    suggestedTopic: !topic && named.length === 0 && best ? best.name : "",
  };
}

function archiveLabel(value, limit) {
  if (typeof value !== "string") return null;
  const label = value.trim();
  return label && label.length <= limit && !/[\u0000-\u001f\u007f]/u.test(label) ? label : null;
}

export function validateNoteArchive(value, topics) {
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;
  const keys = new Set(["title", "topic", "tags", "suggestedTopic"]);
  if (Object.keys(value).length !== keys.size || Object.keys(value).some((key) => !keys.has(key))) return null;
  const title = archiveLabel(value.title, 48);
  const topicName = value.topic === null ? "" : archiveLabel(value.topic, 18);
  const suggestion = value.suggestedTopic === null ? "" : archiveLabel(value.suggestedTopic, 18);
  if (!title || topicName === null || suggestion === null || (topicName && suggestion)) return null;
  if (!Array.isArray(value.tags) || value.tags.length > 3) return null;
  const tags = value.tags.map((tag) => archiveLabel(tag, 16));
  if (tags.some((tag) => tag === null) || new Set(tags.map(noteKey)).size !== tags.length) return null;
  const topic = findNoteTopic(topics, topicName || suggestion);
  if (topicName && !topic) return null;
  return { title, topicId: topic?.id ?? "", tags, suggestedTopic: topic ? "" : suggestion };
}
