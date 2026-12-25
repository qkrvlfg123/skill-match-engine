/* ============================================================
   selftest_rerun.js — verify_rerun.js 의 역방향 시험
   ------------------------------------------------------------
   실행: node test/selftest_rerun.js

   verify_rerun.js 가 "일치함" 을 내는 것만으로는 그 확인이 무엇을 막고 있는지 알 수 없습니다.
   이 스크립트는 저장소를 임시 폴더로 복사해 한 곳씩 일부러 어긋나게 바꾸고,
   verify_rerun.js 가 **실패(종료코드 1)로 보고하는지** 확인합니다.

   잡히지 않는 변경은 덮지 못하는 범위이므로 근거와 함께 아래에 남깁니다.
   원본 파일은 바꾸지 않습니다.
   ============================================================ */
"use strict";

var fs = require("fs");
var os = require("os");
var path = require("path");
var cp = require("child_process");

var ROOT = path.join(__dirname, "..");
var COPY_DIRS = ["js", "test", "examples"];
var COPY_FILES = ["verify_rerun.js"];

var JOBS = "examples/sample_jobs.js";
var DEMO = "examples/demo.js";
var SCORER = "js/scorer.js";

/* (사례, 설명, 바꿀 파일, 찾을 문자열, 바꿀 문자열, 기대) */
var CASES = [
  ["V01", "예제 공고에 연봉 필드를 넣음", JOBS,
    'company: "가상 A사"', 'company: "가상 A사", salary: "5,000만원"', "잡힘"],
  ["V02", "예제 공고의 필수 역량을 비움", JOBS,
    "required: [", "required: [] || [", "잡힘"],
  ["V03", "예제 회사 이름을 실명으로 바꿈", JOBS,
    '"가상 A사"', '"서울아산병원"', "잡힘"],
  ["V04", "데모가 현재 시각을 찍게 만듦", DEMO,
    '"use strict";', '"use strict";\nconsole.log(new Date().toString());', "잡힘"],
  ["V05", "같은 역량을 필수와 우대에 동시에 둠", JOBS,
    'preferred: ["대시보드"', 'preferred: ["sql", "대시보드"', "잡힘"],
  ["V06", "점수 산출에 로케일 정렬을 끼워 넣음", SCORER,
    "var dict = window.JOBFIT_SYNONYMS || {};",
    "var dict = window.JOBFIT_SYNONYMS || {};\n    " +
    "Object.keys(dict).sort(function (a, b) { return a.localeCompare(b); });",
    "덮이지 않음"],
];

/* 기대를 "덮이지 않음" 으로 둔 사례의 근거.

   V06 (로케일 정렬을 끼워 넣음) — 정렬한 결과를 쓰지 않으면 출력이 바뀌지 않습니다.
     이 사례는 로케일을 바꿔 돌리는 것이 무엇을 잡고 무엇을 못 잡는지 가르는 자리입니다.
     localeCompare 로 정렬한 배열을 **버리면** 출력이 같으므로 잡히지 않습니다. 즉 조건을
     바꿔 두 번 돌리는 확인은 "로케일이 결과에 섞였는지" 를 출력으로만 판단합니다. 로케일에
     의존하는 코드가 들어왔는지 자체를 막지는 못합니다. 그것을 막으려면 코드를 읽거나
     금지 목록을 두어야 하고, 이 저장소는 전자를 택했습니다(파일이 세 개뿐입니다).
     V04 와 비교해서 읽는 자리입니다. 바뀐 값이 출력에 실제로 들어가면 잡힙니다.
*/

function copyDir(src, dst) {
  fs.mkdirSync(dst, { recursive: true });
  fs.readdirSync(src, { withFileTypes: true }).forEach(function (e) {
    var s = path.join(src, e.name), d = path.join(dst, e.name);
    if (e.isDirectory()) copyDir(s, d);
    else if (e.isFile()) fs.copyFileSync(s, d);
  });
}

function makeCopy() {
  var tmp = fs.mkdtempSync(path.join(os.tmpdir(), "smengine_rerun_selftest_"));
  COPY_DIRS.forEach(function (rel) {
    var src = path.join(ROOT, rel);
    if (fs.existsSync(src)) copyDir(src, path.join(tmp, rel));
  });
  COPY_FILES.forEach(function (rel) {
    fs.copyFileSync(path.join(ROOT, rel), path.join(tmp, rel));
  });
  return tmp;
}

function rmrf(p) {
  try { fs.rmSync(p, { recursive: true, force: true }); } catch (e) { /* 무시 */ }
}

function patch(tmp, rel, oldText, newText) {
  var file = path.join(tmp, rel);
  var src = fs.readFileSync(file, "utf8");
  var n = src.split(oldText).length - 1;
  if (n === 0) return "바꿀 문자열을 찾지 못했다: " + oldText.slice(0, 30);
  fs.writeFileSync(file, src.replace(oldText, newText), "utf8");
  return null;
}

function runVerifier(tmp) {
  var r = cp.spawnSync(process.execPath, [path.join(tmp, "verify_rerun.js")],
    { cwd: tmp, encoding: "utf8", timeout: 600000 });
  return { code: r.status === 0 ? 0 : 1, out: (r.stdout || "") + (r.stderr || "") };
}

function firstComplaint(out) {
  var lines = out.split(/\r?\n/);
  var seen = false;
  for (var i = 0; i < lines.length; i++) {
    if (/어긋난 항목/.test(lines[i])) { seen = true; continue; }
    if (seen && lines[i].trim()) return lines[i].trim().slice(0, 44);
  }
  return "-";
}

function pad(s, n) {
  s = String(s);
  var w = 0;
  for (var i = 0; i < s.length; i++) w += s.charCodeAt(i) > 0x2000 ? 2 : 1;
  return s + new Array(Math.max(1, n - w + 1)).join(" ");
}

function main() {
  console.log("verify_rerun.js 의 역방향 시험\n");
  console.log(pad("ID", 6) + pad("바꾼 내용", 38) + pad("기대", 12) + "결과");
  var deviations = [];
  CASES.forEach(function (c) {
    var id = c[0], desc = c[1], rel = c[2], oldText = c[3], newText = c[4], want = c[5];
    var tmp = makeCopy();
    var status, detail = "";
    try {
      var err = patch(tmp, rel, oldText, newText);
      if (err) {
        status = "적용 못함";
        detail = err;
      } else {
        var r = runVerifier(tmp);
        status = r.code !== 0 ? "잡힘" : "덮이지 않음";
        detail = r.code !== 0 ? firstComplaint(r.out) : "";
      }
    } finally {
      rmrf(tmp);
    }
    if (status !== want) deviations.push(id + "(기대 " + want + ", 실제 " + status + ")");
    console.log(pad(id, 6) + pad(desc, 38) + pad(want, 12) + status + "  " + detail);
  });

  var caught = CASES.filter(function (c) { return c[5] === "잡힘"; }).length;
  console.log("\n" + CASES.length + "개 중 " + caught + "개를 확인이 잡아낸다고 기대했습니다.");
  if (deviations.length) {
    console.log("기대와 다른 사례: " + deviations.join(", "));
    process.exit(1);
  }
  console.log("기대와 다른 사례 없음.");
}

main();
