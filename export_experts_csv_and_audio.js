const fs = require("fs");
const path = require("path");
const https = require("https");

const expertsPath = path.join(__dirname, "exports", "experts.json");
const outDir = path.join(__dirname, "exports");
const audioDir = path.join(outDir, "audio_verification");

fs.mkdirSync(audioDir, { recursive: true });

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

function getTodayIST() {
  return formatIST(new Date().toISOString()).date;
}

function downloadFile(url, destPath) {
  return new Promise((resolve, reject) => {
    const file = fs.createWriteStream(destPath);
    https
      .get(url, (res) => {
        if (res.statusCode >= 300 && res.statusCode < 400 && res.headers.location) {
          file.close();
          fs.unlinkSync(destPath);
          return downloadFile(res.headers.location, destPath).then(resolve, reject);
        }
        if (res.statusCode !== 200) {
          file.close();
          fs.unlink(destPath, () => {});
          return reject(new Error(`HTTP ${res.statusCode} for ${url}`));
        }
        res.pipe(file);
        file.on("finish", () => file.close(() => resolve(destPath)));
      })
      .on("error", (err) => {
        file.close();
        fs.unlink(destPath, () => {});
        reject(err);
      });
  });
}

async function main() {
  // Sort entries by updatedAt descending (newest first); entries without updatedAt go last
  const entries = Object.entries(experts).sort(([, a], [, b]) => {
    const ta = a.updatedAt ? new Date(a.updatedAt).getTime() : 0;
    const tb = b.updatedAt ? new Date(b.updatedAt).getTime() : 0;
    return tb - ta;
  });

  const allKeys = new Set();
  for (const [, data] of entries) {
    for (const k of Object.keys(data)) {
      allKeys.add(k);
    }
  }

  const preferredOrder = [
    "nickname",
    "mobileNumber",
    "referralCode",
    "updatedAt",
    "audioVerificationUrl",
    "fcmToken",
  ];
  const remainingKeys = [...allKeys].filter((k) => !preferredOrder.includes(k)).sort();
  const orderedDataKeys = [
    ...preferredOrder.filter((k) => allKeys.has(k)),
    ...remainingKeys,
  ];

  const headers = [
    "id",
    "date",
    "time",
    "updatedAt_IST",
    ...orderedDataKeys,
    "localAudioFile",
  ];
  const rows = [headers.map(csvEscape).join(",")];

  const audioHeaders = [
    "id",
    "date",
    "time",
    "updatedAt_IST",
    "nickname",
    "mobileNumber",
    "updatedAt",
    "audioVerificationUrl",
    "localAudioFile",
  ];
  const audioRows = [audioHeaders.map(csvEscape).join(",")];

  let downloadedCount = 0;
  let skippedExisting = 0;
  let failedCount = 0;

  for (const [id, data] of entries) {
    const { date, time, dateTimeIST } = formatIST(data.updatedAt);
    let localAudioFile = "";

    if (data.audioVerificationUrl) {
      const nick = safeName(data.nickname);
      const fileName = `${id}_${nick || "expert"}.m4a`;
      const destPath = path.join(audioDir, fileName);

      if (fs.existsSync(destPath) && fs.statSync(destPath).size > 0) {
        localAudioFile = path.join("audio_verification", fileName);
        skippedExisting++;
      } else {
        try {
          await downloadFile(data.audioVerificationUrl, destPath);
          localAudioFile = path.join("audio_verification", fileName);
          downloadedCount++;
        } catch (err) {
          console.error(`Failed to download audio for ${id}:`, err.message);
          failedCount++;
        }
      }

      audioRows.push(
        [
          id,
          date,
          time,
          dateTimeIST,
          data.nickname || "",
          data.mobileNumber || "",
          data.updatedAt || "",
          data.audioVerificationUrl,
          localAudioFile,
        ]
          .map(csvEscape)
          .join(",")
      );
    }

    const row = [
      id,
      date,
      time,
      dateTimeIST,
      ...orderedDataKeys.map((k) => data[k]),
      localAudioFile,
    ].map(csvEscape);
    rows.push(row.join(","));
  }

  const today = getTodayIST();
  const expertsCsvContent = "\uFEFF" + rows.join("\r\n");
  const audioCsvContent = "\uFEFF" + audioRows.join("\r\n");

  const datedExpertsFile = path.join(outDir, `experts_${today}.csv`);
  const datedAudioFile = path.join(outDir, `audio_verification_${today}.csv`);

  fs.writeFileSync(path.join(outDir, "experts.csv"), expertsCsvContent, "utf8");
  fs.writeFileSync(datedExpertsFile, expertsCsvContent, "utf8");
  fs.writeFileSync(path.join(outDir, "audio_verification.csv"), audioCsvContent, "utf8");
  fs.writeFileSync(datedAudioFile, audioCsvContent, "utf8");

  console.log(`Written: ${datedExpertsFile} (${entries.length} rows)`);
  console.log(`Written: ${datedAudioFile} (${audioRows.length - 1} rows)`);
  console.log(
    `Audio files -> newly downloaded: ${downloadedCount}, already present: ${skippedExisting}, failed: ${failedCount}`
  );
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
