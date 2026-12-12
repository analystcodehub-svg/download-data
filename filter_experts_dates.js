const fs = require("fs");
const path = require("path");

const outDir = path.join(__dirname, "exports");
const expertsPath = path.join(outDir, "experts.json");
const experts = JSON.parse(fs.readFileSync(expertsPath, "utf8"));
const targetDates = new Set(["2026-12-08", "2026-12-09"]);

function csvEscape(val) {
  if (val === null || val === undefined) return "";
  const str = typeof val === "object" ? JSON.stringify(val) : String(val);
  if (/[",\r\n]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

function safeName(str) {
  return String(str || "unknown")
    .trim()
    .replace(/[^a-zA-Z0-9_-]+/g, "_")
    .replace(/^_+|_+$/g, "")
    .slice(0, 40);
}

function formatIST(isoStr) {
  if (!isoStr) return { date: "", time: "", dateTimeIST: "" };
  const d = new Date(isoStr);
  if (Number.isNaN(d.getTime())) return { date: "", time: "", dateTimeIST: "" };

  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Kolkata",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hour12: false,
  })
    .formatToParts(d)
    .reduce((acc, p) => {
      acc[p.type] = p.value;
      return acc;
    }, {});

  const date = `${parts.year}-${parts.month}-${parts.day}`;
  const time24 = `${parts.hour}:${parts.minute}:${parts.second}`;
  const time12 = new Intl.DateTimeFormat("en-IN", {
    timeZone: "Asia/Kolkata",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hour12: true,
  }).format(d);

  return { date, time: time12, dateTimeIST: `${date} ${time24}` };
}

const filtered = Object.entries(experts)
  .map(([id, data]) => ({ id, data, ist: formatIST(data.updatedAt) }))
  .filter(({ ist }) => targetDates.has(ist.date))
  .sort((a, b) => new Date(b.data.updatedAt) - new Date(a.data.updatedAt));

const headers = [
  "id",
  "date",
  "time",
  "updatedAt_IST",
  "nickname",
  "mobileNumber",
  "referralCode",
  "audioVerificationUrl",
  "localAudioFile",
  "fcmToken",
];

const rows = [headers.map(csvEscape).join(",")];
const counts = { "2026-12-09": 0, "2026-12-08": 0 };

for (const { id, data, ist } of filtered) {
  counts[ist.date] = (counts[ist.date] || 0) + 1;
  const nick = safeName(data.nickname) || "expert";
  const localAudioFile = data.audioVerificationUrl
    ? path.join("audio_2026-12-08_to_2026-12-09", `${ist.date}_${nick}_${id}.m4a`)
    : "";

  rows.push(
    [
      id,
      ist.date,
      ist.time,
      ist.dateTimeIST,
      data.nickname || "",
      data.mobileNumber || "",
      data.referralCode || "",
      data.audioVerificationUrl || "",
      localAudioFile,
      data.fcmToken || "",
    ]
      .map(csvEscape)
      .join(",")
  );
}

const outPath = path.join(outDir, "experts_2026-12-08_to_2026-12-09.csv");
fs.writeFileSync(outPath, "\uFEFF" + rows.join("\r\n"), "utf8");

const simpleRows = [
  "name,date,phone_no",
  ...filtered.map(({ data, ist }) =>
    [data.nickname || "", ist.date, data.mobileNumber || ""].map(csvEscape).join(",")
  ),
];
const simplePath = path.join(outDir, "experts_name_date_phone_2026-12-08_to_2026-12-09.csv");
fs.writeFileSync(simplePath, "\uFEFF" + simpleRows.join("\r\n"), "utf8");

console.log(`Written: ${outPath}`);
console.log(`Written: ${simplePath}`);
console.log(`Total experts: ${filtered.length}`);
console.log(`2026-12-09: ${counts["2026-12-09"]}, 2026-12-08: ${counts["2026-12-08"]}`);
