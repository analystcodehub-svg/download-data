const fs = require("fs");
const path = require("path");

const outDir = path.join(__dirname, "exports");
const expertsPath = path.join(outDir, "experts.json");
const sourceAudioDir = path.join(outDir, "audio_verification");

const targetDates = new Set(["2026-12-08", "2026-12-09"]);
const folderName = "audio_2026-12-08_to_2026-12-09";
const destAudioDir = path.join(outDir, folderName);
fs.mkdirSync(destAudioDir, { recursive: true });

const experts = JSON.parse(fs.readFileSync(expertsPath, "utf8"));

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

  return {
    date,
    time: time12,
    dateTimeIST: `${date} ${time24}`,
  };
}

const entries = Object.entries(experts)
  .map(([id, data]) => ({ id, data, ist: formatIST(data.updatedAt) }))
  .filter(({ data, ist }) => data.audioVerificationUrl && targetDates.has(ist.date))
  .sort((a, b) => new Date(b.data.updatedAt) - new Date(a.data.updatedAt));

const headers = [
  "id",
  "date",
  "time",
  "updatedAt_IST",
  "nickname",
  "mobileNumber",
  "audioVerificationUrl",
  "localAudioFile",
];
const rows = [headers.map(csvEscape).join(",")];

const countsByDate = { "2026-12-09": 0, "2026-12-08": 0 };

for (const { id, data, ist } of entries) {
  const nick = safeName(data.nickname) || "expert";
  const srcFile = path.join(sourceAudioDir, `${id}_${nick}.m4a`);
  const datedFileName = `${ist.date}_${nick}_${id}.m4a`;
  const destFile = path.join(destAudioDir, datedFileName);

  if (fs.existsSync(srcFile)) {
    fs.copyFileSync(srcFile, destFile);
  }

  countsByDate[ist.date] = (countsByDate[ist.date] || 0) + 1;

  rows.push(
    [
      id,
      ist.date,
      ist.time,
      ist.dateTimeIST,
      data.nickname || "",
      data.mobileNumber || "",
      data.audioVerificationUrl,
      path.join(folderName, datedFileName),
    ]
      .map(csvEscape)
      .join(",")
  );
}

const csvPath = path.join(outDir, "audio_verification_2026-12-08_to_2026-12-09.csv");
fs.writeFileSync(csvPath, "\uFEFF" + rows.join("\r\n"), "utf8");

console.log(`CSV written: ${csvPath}`);
console.log(`Audio folder: ${destAudioDir}`);
console.log(`Total files: ${entries.length}`);
console.log(`2026-12-09 (Aaj): ${countsByDate["2026-12-09"]}`);
console.log(`2026-12-08 (Kal): ${countsByDate["2026-12-08"]}`);
