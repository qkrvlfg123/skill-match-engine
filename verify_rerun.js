// 재실행 일치 확인 + 예제 데이터 점검
//
//     node verify_rerun.js
//
// 왜 두 번 돌리는지
//     이 엔진에는 난수가 없습니다. 그래도 "같은 입력에 같은 결과"가 저절로 보장되지는 않습니다.
//     객체 열거 순서, 로케일에 따라 달라지는 문자열 정렬, 작업 폴더 경로, 날짜가 결과에
//     섞이면 실행마다 출력이 흔들립니다. 그래서 두 번째 실행은 조건을 바꿉니다 —
//     복사한 임시 폴더에서 돌리고, TZ 와 LC_ALL·LANG 을 다른 값으로 둡니다.
//     한글 역량 이름을 정렬하는 코드가 들어오면 로케일 차이가 바로 드러납니다.
//
// 덮지 못하는 범위
//     Node 버전 차이는 비교하지 않습니다(한 버전에서만 돌립니다). 엔진이 맞는 점수를 내는지는
//     test/scorer.test.js 가, 그 테스트가 무엇을 막는지는 test/selftest_mutations.js 가 봅니다.
//     이 파일은 "같은 입력에 같은 출력"과 예제 데이터의 꼴만 봅니다.

const fs = require("fs");
const os = require("os");
const path = require("path");
const crypto = require("crypto");
const { execFileSync } = require("child_process");

const ROOT = __dirname;
const SCRIPTS = [
  "test/scorer.test.js",
  "test/selftest_mutations.js",
  "examples/demo.js",
];
const COPY = ["js", "test", "examples"];

const CONDITIONS = [
  { tag: "A", env: { TZ: "UTC", LC_ALL: "C", LANG: "C" } },
  { tag: "B", env: { TZ: "Asia/Seoul", LC_ALL: "ko_KR.UTF-8", LANG: "ko_KR.UTF-8" } },
];

function copyTree(src, dst) {
  fs.mkdirSync(dst, { recursive: true });
  for (const name of fs.readdirSync(src)) {
    const s = path.join(src, name);
    const d = path.join(dst, name);
    if (fs.statSync(s).isDirectory()) copyTree(s, d);
    else fs.copyFileSync(s, d);
  }
}

function stage(tag) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "smengine_" + tag + "_"));
  for (const name of COPY) copyTree(path.join(ROOT, name), path.join(dir, name));
  return dir;
}

function runOnce(dir, script, env) {
  try {
    const out = execFileSync(process.execPath, [path.join(dir, script)], {
      cwd: dir,
      env: Object.assign({}, process.env, env),
      encoding: "utf8",
    });
    return { code: 0, out: out };
  } catch (e) {
    return { code: e.status === undefined ? 1 : e.status, out: (e.stdout || "") + (e.stderr || "") };
  }
}

// 경로는 실행마다 다르므로 비교 전에 지웁니다. 지우고 나서도 남은 차이가 진짜 차입니다.
function normalize(text, dir) {
  return text.split(dir).join("<DIR>").split("\r\n").join("\n");
}

function sha256(file) {
  return crypto.createHash("sha256").update(fs.readFileSync(file)).digest("hex");
}

// ── 예제 데이터 점검 ────────────────────────────────────────────────
// 가상 데이터라는 전제가 지켜지는지와 결측이 없는지를 봅니다. 전제가 깨지면(실명 회사나
// 연봉이 들어오면) 공개 저장소에 둘 수 없는 데이터가 됩니다.
function checkSampleData(bad, report) {
  const file = path.join(ROOT, "examples", "sample_jobs.js");
  const text = fs.readFileSync(file, "utf8");
  const jobs = requireFresh(file);

  if (!Array.isArray(jobs) || jobs.length === 0) {
    bad.push("examples/sample_jobs.js 가 공고 배열을 내보내지 않음");
    return;
  }
  const missing = [];
  for (const j of jobs) {
    for (const key of ["company", "title", "required", "preferred", "keywords"]) {
      const v = j[key];
      const empty = v === undefined || v === null || v === "" ||
        (Array.isArray(v) && v.length === 0);
      if (empty) missing.push((j.company || "?") + "." + key);
    }
  }
  if (missing.length) bad.push("예제 공고에 빈 항목: " + missing.join(", "));
  else report.push("예제 공고 " + jobs.length + "건 - company·title·required·preferred·keywords 결측 없음");

  // 연봉·보수 관련 필드가 없어야 합니다(원본 사이트의 추정 연봉을 가져오지 않았다는 전제).
  const payKeys = jobs.flatMap((j) => Object.keys(j)).filter((k) => /salary|pay|연봉|보수/i.test(k));
  if (payKeys.length) bad.push("예제 공고에 보수 관련 필드가 있음: " + payKeys.join(", "));
  else report.push("예제 공고에 연봉·보수 필드 없음");

  // 회사 이름이 모두 "가상 ...사" 꼴인지. 실명이 섞이면 가상 데이터라는 전제가 깨집니다.
  const notFictional = jobs.map((j) => j.company).filter((c) => !/^가상 /.test(c));
  if (notFictional.length) bad.push("가상 회사 꼴이 아닌 이름: " + notFictional.join(", "));
  else report.push("회사 이름 " + jobs.length + "건 전부 가상 표기");

  // 같은 역량이 required 와 preferred 에 동시에 들어가면 가중치가 두 번 적용됩니다.
  const dup = [];
  for (const j of jobs) {
    const req = new Set(j.required || []);
    for (const p of j.preferred || []) if (req.has(p)) dup.push(j.company + ":" + p);
  }
  if (dup.length) bad.push("required 와 preferred 에 겹치는 역량: " + dup.join(", "));
  else report.push("required·preferred 겹침 없음");

  report.push("examples/sample_jobs.js sha256 " + sha256(file).slice(0, 16) + "…");
}

function requireFresh(file) {
  delete require.cache[require.resolve(file)];
  const mod = require(file);
  return mod.SAMPLE_JOBS || mod.jobs || mod;
}

// ── 재실행 비교 ────────────────────────────────────────────────────
// ------------------------------------------------------- 이 검사의 역방향 시험
// 왜 필요한지: 이 검사가 '확인됨' 이라고 적는 것만 봐서는 판정이 실제로 작동하는지
// 알 수 없습니다. 2026-12-06 에 파이썬 저장소 7개에서, 대조 도구가 두 번 똑같이 실패해도
// 통과로 적히는 구멍이 드러났습니다. 이 파일은 그 구멍이 없지만(146행), 그 사실을 지키는
// 시험이 없었습니다.
// 대조(변조하지 않은 상태가 통과하는지)는 CI 가 이미 verify_rerun.js 를 그냥 돌리므로
// 그 실행이 맡습니다. 여기서는 변조한 쪽만 돌립니다.

function selftestCopy(dst) {
  const out = execFileSync("git", ["-C", ROOT, "ls-files"], { encoding: "utf8" });
  for (const rel of out.split(String.fromCharCode(10))) {
    if (!rel) continue;
    const src = path.join(ROOT, rel);
    if (!fs.existsSync(src) || !fs.statSync(src).isFile()) continue;
    const tgt = path.join(dst, rel);
    fs.mkdirSync(path.dirname(tgt), { recursive: true });
    fs.copyFileSync(src, tgt);
  }
}

function selftest() {
  const NLC = String.fromCharCode(10);
  const cases = [
    {
      name: "J01 스크립트가 0 이 아닌 코드로 끝남",
      expect: "실패(코드 3)",
      mutate: function (d) {
        fs.writeFileSync(path.join(d, "examples", "demo.js"), "process.exit(3);" + NLC);
        return "examples/demo.js 를 종료 코드 3 으로 끝나게 바꿈";
      },
    },
    {
      name: "J02 출력이 조건에 따라 달라짐",
      expect: "두 조건의 출력이 다름",
      mutate: function (d) {
        fs.writeFileSync(path.join(d, "test", "scorer.test.js"),
          "console.log('TZ', process.env.TZ, 'LANG', process.env.LANG);" + NLC);
        return "test/scorer.test.js 가 TZ·LANG 을 찍고 끝나게 바꿈";
      },
    },
    {
      name: "J03 예제 공고에 빈 항목이 생김",
      expect: "예제 공고에 빈 항목",
      mutate: function (d) {
        const p = path.join(d, "examples", "sample_jobs.js");
        let s = fs.readFileSync(p, "utf8");
        s = s.replace(/title:\s*"[^"]*"/, 'title: ""');
        fs.writeFileSync(p, s);
        return "examples/sample_jobs.js 의 title 하나를 빈 값으로 바꿈";
      },
    },
  ];

  const results = [];
  for (const c of cases) {
    const d = fs.mkdtempSync(path.join(os.tmpdir(), "sme_selftest_"));
    let what = "";
    try {
      selftestCopy(d);
      what = c.mutate(d);
      let code = 0;
      let out = "";
      try {
        out = execFileSync(process.execPath, [path.join(d, "verify_rerun.js")],
          { cwd: d, encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] });
      } catch (e) {
        code = e.status === undefined ? 1 : e.status;
        out = (e.stdout || "") + (e.stderr || "");
      }
      const said = out.indexOf(c.expect) !== -1;
      const ok = code !== 0 && said;
      let why = "종료 코드 " + code + " · " + what;
      if (!said) why += ', 기대 문구 "' + c.expect + '" 가 출력에 없음';
      results.push({ name: c.name, ok: ok, why: why });
    } finally {
      fs.rmSync(d, { recursive: true, force: true });
    }
  }

  console.log("=== 재실행 일치 검사의 역방향 시험 ===");
  console.log("변조한 사본에서 미달(종료 코드 0 아님)이 떠야 통과다.");
  console.log("");
  for (const r of results) {
    console.log("  [" + (r.ok ? "잡아냄" : "놓침") + "] " + r.name + " - " + r.why);
  }
  const n = results.filter(function (r) { return r.ok; }).length;
  console.log("");
  console.log(n + " / " + results.length + " 통과");
  if (n !== results.length) process.exit(1);
}

function main() {
  const bad = [];
  const report = [];
  console.log("=== 재실행 일치 확인 ===");
  console.log("환경: node " + process.version);

  console.log("\n[예제 데이터 점검]");
  checkSampleData(bad, report);

  console.log("\n[같은 스크립트를 조건을 바꿔 두 번]");
  const runs = {};
  const dirs = {};
  for (const cond of CONDITIONS) {
    const dir = stage(cond.tag);
    dirs[cond.tag] = dir;
    runs[cond.tag] = {};
    for (const script of SCRIPTS) {
      const r = runOnce(dir, script, cond.env);
      if (r.code !== 0) {
        bad.push("run" + cond.tag + " " + script + " 실패(코드 " + r.code + ")\n" + r.out.slice(-800));
      }
      runs[cond.tag][script] = normalize(r.out, dir) + "\n[종료코드 " + r.code + "]";
      console.log("    " + script + " (" + cond.tag + ") 완료");
    }
  }

  const differ = SCRIPTS.filter((s) => runs.A[s] !== runs.B[s]);
  if (differ.length) {
    for (const s of differ) {
      const a = runs.A[s].split("\n");
      const b = runs.B[s].split("\n");
      const i = a.findIndex((line, k) => line !== b[k]);
      bad.push("두 조건의 출력이 다름: " + s + "\n    A: " + (a[i] || "(없음)") +
        "\n    B: " + (b[i] || "(없음)"));
    }
  } else {
    report.push("스크립트 " + SCRIPTS.length + "개를 두 조건(작업 폴더 경로·TZ·로케일)으로 " +
      "돌려 출력과 종료 코드가 일치");
  }

  for (const tag of Object.keys(dirs)) fs.rmSync(dirs[tag], { recursive: true, force: true });

  console.log("\n=== 결과 ===");
  for (const line of report) console.log("  " + line);
  if (bad.length) {
    console.log("\n=== 어긋난 항목 ===");
    for (const line of bad) console.log("  " + line);
    console.log("\n확인 실패 - " + bad.length + "건");
    process.exit(1);
  }
  console.log("\n재실행 일치 확인됨");
}

if (process.argv.indexOf("--selftest") !== -1) {
  selftest();
} else {
  main();
}
