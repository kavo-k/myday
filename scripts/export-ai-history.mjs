// Exports only public conversation records. Never copies reasoning, compaction
// summaries, system/developer instructions, or approval-review conversations.
import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import { DatabaseSync } from "node:sqlite";

const args = Object.fromEntries(
  process.argv.slice(2).map((arg) => {
    const at = arg.indexOf("=");
    if (!arg.startsWith("--") || at < 0)
      throw Error("Use --key=value arguments");
    return [arg.slice(2, at), arg.slice(at + 1)];
  }),
);
for (const key of [
  "source",
  "attachment",
  "private-env",
  "private-sqlite",
  "through",
])
  if (!args[key]) throw Error(`Missing --${key}`);
const output = path.resolve(args.out ?? "docs/ai-history");
const write = (name, content) => {
  const file = path.join(output, name);
  if (args.verify === "true") {
    if (fs.readFileSync(file, "utf8") !== content)
      throw Error(`Export differs from source: ${name}`);
  } else fs.writeFileSync(file, content);
};
const bytes = fs.readFileSync(args.source);
const lines = bytes.toString("utf8").split(/\r?\n/);
const records = lines
  .map((line, index) => {
    if (!line.trim()) return null;
    try {
      return { ...JSON.parse(line), sourceLine: index + 1 };
    } catch {
      throw Error(`Invalid JSONL at line ${index + 1}`);
    }
  })
  .filter(Boolean);
const meta = records.find((r) => r.type === "session_meta")?.payload;
if (!meta || typeof meta.source !== "string" || !/[\\/]myday$/i.test(meta.cwd))
  throw Error(
    "Expected a primary MyDay user session, not a service/subagent log",
  );
const cutoff = records.findLast(
  (r) =>
    r.timestamp === args.through &&
    r.type === "response_item" &&
    r.payload.type === "message" &&
    r.payload.role === "assistant" &&
    ["final_answer", "final"].includes(r.payload.phase ?? r.payload.channel),
);
if (!cutoff)
  throw Error("--through must identify an actual completed public answer");
const included = records.filter((r) => r.sourceLine <= cutoff.sourceLine);
const hash = (value) => crypto.createHash("sha256").update(value).digest("hex");

// Values are held in memory only, never printed or included in the manifest.
const secrets = new Set(["myday_local_admin", "myday_local_dev"]);
for (const line of fs
  .readFileSync(args["private-env"], "utf8")
  .split(/\r?\n/)) {
  const m = line.match(/^([A-Z_]+)\s*=\s*(.*?)\s*$/);
  if (!m) continue;
  const value = m[2].replace(/^['"]|['"]$/g, "");
  if (/URL/.test(m[1])) {
    try {
      const u = new URL(value);
      if (u.password) {
        secrets.add(u.password);
        secrets.add(decodeURIComponent(u.password));
      }
    } catch {
      /* Not a URL. */
    }
  } else if (/PASSWORD|TOKEN|SECRET|API_KEY/.test(m[1]) && value)
    secrets.add(value);
}
const personal = new Set();
const privateDb = new DatabaseSync(args["private-sqlite"], { readOnly: true });
try {
  for (const sql of [
    "SELECT name,birthday FROM User",
    "SELECT name FROM Habit",
    "SELECT title FROM Event",
  ])
    for (const row of privateDb.prepare(sql).all())
      for (const value of Object.values(row))
        if (typeof value === "string" && value.length >= 3) personal.add(value);
} finally {
  privateDb.close();
}
const redact = (value) => {
  let text = String(value).replace(/\r\n/g, "\n");
  for (const secret of [...secrets].sort((a, b) => b.length - a.length))
    if (secret.length >= 3) text = text.split(secret).join("[REDACTED]");
  for (const item of [...personal].sort((a, b) => b.length - a.length))
    text = text.split(item).join("[REDACTED: personal data]");
  text = text.replace(
    /postgres(?:ql)?:\/\/([^\s:@/]+):([^\s@]+)@/gi,
    (s, user) => `postgresql://${user}:[REDACTED]@`,
  );
  text = text.replace(
    /(?:gh[pousr]_[A-Za-z0-9]{20,}|github_pat_[A-Za-z0-9_]{30,}|sk-[A-Za-z0-9_-]{24,}|AKIA[A-Z0-9]{16})/g,
    "[REDACTED]",
  );
  text = text.replace(/(Bearer\s+)[A-Za-z0-9._~+\/-]+/gi, "$1[REDACTED]");
  text = text.replace(
    /-----BEGIN (?:RSA |OPENSSH |EC )?PRIVATE KEY-----[\s\S]*?-----END (?:RSA |OPENSSH |EC )?PRIVATE KEY-----/g,
    "[REDACTED: private key]",
  );
  text = text.replace(
    /C:[\\/]+Users[\\/]+[^\\/\s"'<>]+[\\/]+Desktop[\\/]+myday/gi,
    "[WORKSPACE]",
  );
  text = text.replace(/C:[\\/]+Users[\\/]+[^\\/\s"'<>]+/gi, "[USER_HOME]");
  text = text.replace(
    /[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/gi,
    "[REDACTED: email]",
  );
  text = text.replace(
    /data:image\/[^;]+;base64,[A-Za-z0-9+/=\r\n]+/g,
    "[изображение не включено]",
  );
  return text;
};
const fence = (text, lang = "text") => {
  const longest = Math.max(
    2,
    ...[...text.matchAll(/`+/g)].map((m) => m[0].length),
  );
  const marker = "`".repeat(longest + 1);
  return `${marker}${lang}\n${text.replace(/\n$/, "")}\n${marker}`;
};
const publicText = (content) =>
  (Array.isArray(content) ? content : [])
    .filter((c) => ["input_text", "output_text", "text"].includes(c.type))
    .map((c) => c.text ?? "")
    .join("\n");
const parts = [
  {
    file: "01-initial-development.md",
    title: "Первоначальная разработка",
    end: "2026-12-11T16:54:39.433Z",
  },
  {
    file: "02-design.md",
    title: "Переработка интерфейса и референс",
    end: "2026-12-11T20:06:24.864Z",
  },
  {
    file: "03-postgresql.md",
    title: "Переход на PostgreSQL и проверки",
    end: "2026-12-11T20:29:25.182Z",
  },
  {
    file: "04-docker-and-testing.md",
    title: "Размер интерфейса, Docker, тестирование и публикация",
    end: "9999",
  },
].map((p) => ({
  ...p,
  messages: [],
  tools: [],
  chunks: [],
  first: null,
  last: null,
}));
const manifest = {
  version: 1,
  sessionId: meta.id,
  sourceFile: path.basename(args.source),
  sourcePrefixLines: cutoff.sourceLine,
  sourcePrefixSha256: hash(lines.slice(0, cutoff.sourceLine).join("\n") + "\n"),
  throughUtc: args.through,
  source: meta.source,
  originator: meta.originator,
  notes:
    "Only public response_item records; hashes of published bodies are after redaction. Source line numbers refer to the unmodified local JSONL.",
  counts: {
    user: 0,
    assistant: 0,
    toolCalls: 0,
    toolResults: 0,
    omittedInputImages: 0,
  },
  entries: [],
  attachments: [],
};
let messageNumber = 0,
  toolNumber = 0;
const calls = new Map();
for (const r of included) {
  if (r.type !== "response_item") continue;
  const v = r.payload;
  const p = parts.find((p) => r.timestamp < p.end);
  if (!p) throw Error("No chronological part");
  let kind,
    body,
    title,
    omission = null;
  if (v.type === "message") {
    const text = publicText(v.content);
    if (
      v.role === "user" &&
      !text.trimStart().startsWith("<environment_context>")
    ) {
      kind = "user";
      title = "Пользователь";
    } else if (
      v.role === "assistant" &&
      ["commentary", "final_answer", "final"].includes(v.phase ?? v.channel)
    ) {
      kind = "assistant";
      title =
        (v.phase ?? v.channel) === "commentary"
          ? "Codex — сообщение о ходе работы"
          : "Codex — ответ";
    } else continue;
    body = redact(text);
    const images = v.content.filter((c) =>
      ["input_image", "image"].includes(c.type),
    ).length;
    if (images) {
      body += `\n\n[Примечание экспорта: ${images} изображение из сообщения не включено в текстовую копию; см. README.]`;
      manifest.counts.omittedInputImages += images;
    }
    const id = `M${String(++messageNumber).padStart(3, "0")}`;
    p.chunks.push(
      `## ${id} · ${title}\n\n${r.timestamp} · строка JSONL ${r.sourceLine}\n\n${fence(body)}\n`,
    );
    manifest.counts[kind]++;
    p.messages.push(id);
    manifest.entries.push({
      id,
      kind,
      file: p.file,
      sourceLine: r.sourceLine,
      timestamp: r.timestamp,
      bodySha256: hash(body.replace(/\n$/, "")),
    });
  } else if (["custom_tool_call", "function_call"].includes(v.type)) {
    kind = "toolCall";
    calls.set(v.call_id, v.name);
    title = `Вызов ${v.namespace ? v.namespace + "." : ""}${v.name}`;
    body = redact(v.input ?? v.arguments ?? "");
    if (body.length > 2400) {
      omission =
        "Полный код большого вызова исключён как машинный журнал; результат приведён отдельной записью.";
      body = `[Сокращено: ${body.length} символов кода. ${omission}]`;
    }
    manifest.counts.toolCalls++;
  } else if (
    ["custom_tool_call_output", "function_call_output"].includes(v.type)
  ) {
    kind = "toolResult";
    title = `Результат ${calls.get(v.call_id) ?? "инструмента"}`;
    const chunks = Array.isArray(v.output)
      ? v.output
      : [
          {
            type: "input_text",
            text:
              typeof v.output === "string"
                ? v.output
                : JSON.stringify(v.output),
          },
        ];
    body = chunks
      .map((c) => {
        if (!["input_text", "output_text", "text"].includes(c.type))
          return "[Нетекстовый результат инструмента не включён]";
        const t = c.text ?? "";
        try {
          const o = JSON.parse(t);
          if (o && typeof o.output === "string")
            return `${o.exit_code !== undefined ? `exit_code: ${o.exit_code}\n` : ""}${o.output}`;
        } catch {}
        return t;
      })
      .join("\n");
    body = redact(body);
    if (body.length > 6000) {
      omission =
        "Длинный машинный результат сокращён: сохранены начало и конец, средняя часть исключена.";
      const start = body.slice(0, 3000).lastIndexOf("\n");
      const tail = body.indexOf("\n", body.length - 2000);
      const a = start >= 0 ? start : 3000,
        b = tail >= 0 ? tail : body.length - 2000;
      body =
        body.slice(0, a) +
        `\n\n[Сокращено: ${b - a} символов машинного вывода]\n\n` +
        body.slice(b);
    }
    manifest.counts.toolResults++;
  } else continue;
  p.first ??= r.timestamp;
  p.last = r.timestamp;
  if (kind.startsWith("tool")) {
    const id = `T${String(++toolNumber).padStart(3, "0")}`;
    p.chunks.push(
      `<details>\n<summary>${id} · ${title} · ${r.timestamp} · строка ${r.sourceLine}</summary>\n\n${fence(body)}\n\n</details>\n`,
    );
    p.tools.push(id);
    manifest.entries.push({
      id,
      kind,
      file: p.file,
      sourceLine: r.sourceLine,
      timestamp: r.timestamp,
      bodySha256: hash(body.replace(/\n$/, "")),
      ...(omission ? { omission } : {}),
    });
  }
}
fs.mkdirSync(output, { recursive: true });
for (const p of parts) {
  const header = `# ${p.title}\n\nЧасть одной сессии Codex ${meta.id}, а не отдельный диалог.\n\nПериод: ${p.first} — ${p.last}. Времена взяты из журнала, UTC (Москва: UTC+3).\n\n${p.messages.length} сообщений пользователя/Codex; ${p.tools.length} записей инструментов. Текст сообщений сохранён с отмеченным обезличиванием. Блоки инструментов раскрываются отдельно; сокращения обозначены внутри.\n\n[Содержание и ограничения экспорта](README.md)\n\n`;
  write(p.file, header + p.chunks.join("\n"));
}
const attachment = redact(fs.readFileSync(args.attachment, "utf8"));
const attachmentFile = "00-original-request.md";
write(
  attachmentFile,
  "# Исходное задание из вложения пользователя\n\nЭто содержимое реально сохранившегося файла `Pasted text.txt`, на который ссылается сообщение M001 (строка 14 журнала). Отдельная дата создания файла не трактуется как дата сообщения.\n\n" +
    fence(attachment) +
    "\n",
);
manifest.attachments.push({
  file: attachmentFile,
  originalName: "Pasted text.txt",
  referencedBy: "M001",
  bodySha256: hash(attachment.replace(/\n$/, "")),
});
manifest.parts = parts.map(({ file, title, first, last, messages, tools }) => ({
  file,
  title,
  first,
  last,
  messages: messages.length,
  toolRecords: tools.length,
}));
manifest.excludedRecordTypes = [
  "reasoning",
  "compacted",
  "system/developer messages",
  "event_msg duplicates",
  "environment_context",
  "world_state",
  "token_usage_record",
  "turn_context",
  "service/subagent sessions",
];
write("manifest.json", JSON.stringify(manifest, null, 2) + "\n");
console.log(
  JSON.stringify(
    {
      sessionId: meta.id,
      counts: manifest.counts,
      parts: manifest.parts,
      throughUtc: manifest.throughUtc,
    },
    null,
    2,
  ),
);
