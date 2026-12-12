const fs = require("fs");
const path = require("path");

// Use firebase-admin from local node_modules if present, otherwise from the project's functions/node_modules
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

const db = admin.firestore();

/**
 * Recursively convert Firestore types (Timestamp, GeoPoint, DocumentReference, Buffer)
 * into plain JSON-serializable values.
 */
function serializeValue(val) {
  if (val === null || val === undefined) return val;
  if (typeof val.toDate === "function") {
    return val.toDate().toISOString();
  }
  if (val instanceof admin.firestore.GeoPoint) {
    return { _latitude: val.latitude, _longitude: val.longitude };
  }
  if (val instanceof admin.firestore.DocumentReference) {
    return val.path;
  }
  if (Buffer.isBuffer(val)) {
    return val.toString("base64");
  }
  if (Array.isArray(val)) {
    return val.map(serializeValue);
  }
  if (typeof val === "object") {
    const out = {};
    for (const [k, v] of Object.entries(val)) {
      out[k] = serializeValue(v);
    }
    return out;
  }
  return val;
}

/**
 * Export a collection and any nested subcollections recursively.
 */
async function exportCollection(colRef) {
  const snapshot = await colRef.get();
  const docs = {};

  for (const doc of snapshot.docs) {
    const docData = serializeValue(doc.data());
    const subcollections = await doc.ref.listCollections();
    if (subcollections.length > 0) {
      docData._subcollections = {};
      for (const subCol of subcollections) {
        docData._subcollections[subCol.id] = await exportCollection(subCol);
      }
    }
    docs[doc.id] = docData;
  }

  return docs;
}

async function main() {
  const outDir = path.join(__dirname, "exports");
  fs.mkdirSync(outDir, { recursive: true });

  const collections = await db.listCollections();
  const allData = {};
  const summary = [];

  for (const col of collections) {
    console.log(`Exporting collection: ${col.id}...`);
    const colData = await exportCollection(col);
    allData[col.id] = colData;

    const count = Object.keys(colData).length;
    summary.push({ collection: col.id, documents: count });

    const colFile = path.join(outDir, `${col.id}.json`);
    fs.writeFileSync(colFile, JSON.stringify(colData, null, 2), "utf8");
  }

  const allFile = path.join(outDir, "all_collections.json");
  fs.writeFileSync(allFile, JSON.stringify(allData, null, 2), "utf8");

  console.log("\nExport complete!");
  console.table(summary);
  console.log(`Files saved in: ${outDir}`);
}

main()
  .then(() => process.exit(0))
  .catch((err) => {
    console.error("Export failed:", err);
    process.exit(1);
  });
