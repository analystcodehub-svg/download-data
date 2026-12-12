const fs = require("fs");
const path = require("path");

const outDir = path.join(__dirname, "exports");
const authUsers = JSON.parse(fs.readFileSync(path.join(outDir, "auth_users.json"), "utf8"));
const experts = JSON.parse(fs.readFileSync(path.join(outDir, "experts.json"), "utf8"));

const testNumbers = [
  "+915555555555",
  "+913333333333",
  "+919999999999",
  "+917777777777",
  "+916666666666",
  "+914444444444",
  "+911010101010",
  "+912222222222",
  "+911111111111",
  "+918888888888",
];

function csvEscape(val) {
  if (val === null || val === undefined) return "";
  const str = String(val);
  return /[",\r\n]/.test(str) ? `"${str.replace(/"/g, '""')}"` : str;
}

const rows = ["phoneNumber,otp,gender,uid,name,in_experts,in_auth"];

for (const phone of testNumbers) {
  const authMatch = authUsers.find((u) => u.phoneNumber === phone);
  const expertMatch = authMatch ? experts[authMatch.uid] : null;
  const gender = expertMatch ? "female" : authMatch ? "male" : "unknown (not logged in yet)";
  const name = expertMatch?.nickname || authMatch?.displayName || "";

  rows.push(
    [
      phone,
      "123456",
      gender,
      authMatch ? authMatch.uid : "",
      name,
      expertMatch ? "yes" : "no",
      authMatch ? "yes" : "no",
    ]
      .map(csvEscape)
      .join(",")
  );
}

const outPath = path.join(outDir, "test_users_with_gender.csv");
fs.writeFileSync(outPath, "\uFEFF" + rows.join("\r\n"), "utf8");
console.log("Written:", outPath);
