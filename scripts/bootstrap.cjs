// For an empty migrated installation. Supply the real values through the environment.
const load = require("jiti").createJiti(__filename);
const { createSite } = load("../components/site-content.ts");
function field(name, max = 60) {
  const v = process.env[name]?.trim();
  if (!v || v.length > max || v.includes("\0"))
    throw Error("Set " + name + " (up to " + max + " characters)");
  return v;
}
const literal = (s) => "'" + s.replaceAll("'", "''") + "'";
const branches = [0, 1].map((i) =>
  ["BRANCH", "TIN", "CODE"].map((k) =>
    field(k + "_" + i, k === "CODE" ? 16 : 60),
  ),
);
const admin = field("ADMIN_NAME"),
  city = field("CITY"),
  brand = field("BRAND", 24);
const site = createSite(brand, city, branches[0][0], 1, 0);
site.branches = ["A", "B"];
for (const locale of ["en", "am"]) site[locale].branchB = branches[1][0];
console.log(
  "SET NAMES utf8mb4; SET sql_mode='STRICT_ALL_TABLES,NO_BACKSLASH_ESCAPES'; START TRANSACTION;",
);
branches.forEach((row, i) =>
  console.log(
    "INSERT INTO branches(id,name,tin,code) VALUES(" +
      i +
      "," +
      row.map(literal).join(",") +
      ");",
  ),
);
console.log(
  "INSERT INTO staff(id,name,job,area,active) VALUES(1," +
    literal(admin) +
    ",'System admin','All branches',1);",
);
console.log("INSERT INTO sites(slug,revision,offline) VALUES('gelead',1,1);");
console.log(
  "INSERT INTO site_versions(slug,stage,content) VALUES('gelead','published'," +
    literal(JSON.stringify(site)) +
    ");",
);
console.log("COMMIT;");
