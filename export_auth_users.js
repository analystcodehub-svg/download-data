const fs = require("fs");
const path = require("path");

let admin;
try {
  admin = require("firebase-admin");
} catch {
  admin = require("D:/work/terminal/final_work_webtrc_optimize_call_4__6sec_delay_no_hangup15sec/functions/node_modules/firebase-admin");
}

const serviceAccount = require("./serviceAccountKey.json");

admin.initializeApp({
  credential: admin.credential.cert(serviceAccount),
});

function csvEscape(val) {
  if (val === null || val === undefined) return "";
  const str = typeof val === "object" ? JSON.stringify(val) : String(val);
  if (/[",\r\n]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

async function listAllUsers() {
  const users = [];
  let nextPageToken;
  do {
    const result = await admin.auth().listUsers(1000, nextPageToken);
    for (const u of result.users) {
      users.push({
        uid: u.uid,
        displayName: u.displayName || "",
        phoneNumber: u.phoneNumber || "",
        email: u.email || "",
        disabled: u.disabled,
        creationTime: u.metadata.creationTime || "",
        lastSignInTime: u.metadata.lastSignInTime || "",
        providers: (u.providerData || []).map((p) => p.providerId).join(";"),
      });
    }
    nextPageToken = result.pageToken;
  } while (nextPageToken);
  return users;
}

async function main() {
  const outDir = path.join(__dirname, "exports");
  fs.mkdirSync(outDir, { recursive: true });

  const users = await listAllUsers();

  // Cross-reference with experts.json to tag female (expert) vs male/other
  const expertsPath = path.join(outDir, "experts.json");
  const experts = fs.existsSync(expertsPath)
    ? JSON.parse(fs.readFileSync(expertsPath, "utf8"))
    : {};

  const enriched = users.map((u) => {
    const expert = experts[u.uid];
    return {
      ...u,
      role: expert ? "female_expert" : "male_or_user",
      expertNickname: expert ? expert.nickname || "" : "",
    };
  });

  fs.writeFileSync(
    path.join(outDir, "auth_users.json"),
    JSON.stringify(enriched, null, 2),
    "utf8"
  );

  const headers = [
    "uid",
    "role",
    "displayName",
    "expertNickname",
    "phoneNumber",
    "email",
    "creationTime",
    "lastSignInTime",
    "providers",
    "disabled",
  ];

  const rows = [
    headers.join(","),
    ...enriched.map((u) => headers.map((h) => csvEscape(u[h])).join(",")),
  ];

  const csvPath = path.join(outDir, "auth_users.csv");
  fs.writeFileSync(csvPath, "\uFEFF" + rows.join("\r\n"), "utf8");

  const femaleCount = enriched.filter((u) => u.role === "female_expert").length;
  const maleCount = enriched.length - femaleCount;

  console.log(`Total Auth users: ${enriched.length}`);
  console.log(`Female (experts): ${femaleCount}, Male/other users: ${maleCount}`);
  console.log(`Saved: ${csvPath}`);
}

main()
  .then(() => process.exit(0))
  .catch((err) => {
    console.error("Failed:", err);
    process.exit(1);
  });
