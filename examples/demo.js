/* ============================================================
   demo.js — 엔진을 node 에서 바로 돌려 보는 데모
   ------------------------------------------------------------
   실행: node examples/demo.js
   의존성 없음. node 표준 모듈(fs·path·vm)만 씁니다.

   scorer.js 와 synonyms.js 는 브라우저용 파일이라 window 전역에 붙습니다.
   고치지 않고 돌리기 위해 vm 으로 window 를 갖춘 컨텍스트를 만들어 평가합니다.
   ============================================================ */
"use strict";

var fs = require("fs");
var path = require("path");
var vm = require("vm");

var ROOT = path.join(__dirname, "..");
var SAMPLE_JOBS = require("./sample_jobs.js");

function loadScorer() {
  var sandbox = { console: console };
  sandbox.window = sandbox;
  vm.createContext(sandbox);
  ["js/data/synonyms.js", "js/scorer.js"].forEach(function (rel) {
    vm.runInContext(fs.readFileSync(path.join(ROOT, rel), "utf8"), sandbox, { filename: rel });
  });
  return sandbox.window.JobFitScorer;
}

var Scorer = loadScorer();

// 가상 이력서. 표기를 일부러 한글·약어로 섞어 두었습니다(파이썬, HRV, 팝니다스).
var RESUME = [
  "파이썬으로 데이터 분석과 전처리를 했고 판다스·넘파이를 씀.",
  "PPG 신호에서 HRV 지표를 뽑아 스트레스 추정 모델을 만들었다.",
  "PyTorch 로 CNN 분류 모델을 학습시켜 본 경험이 있다.",
  "SQL 로 집계 쿼리를 작성하고 결과를 표로 정리했다."
].join(" ");

var profile = Scorer.buildProfile({ resumeText: RESUME, form: null, repos: [], pinned: [] });

var rows = SAMPLE_JOBS.map(function (job) {
  return { job: job, r: Scorer.scoreJob(profile, job) };
}).sort(function (a, b) { return b.r.score - a.r.score; });

console.log("=== 가상 이력서 대 가상 공고 6건 ===");
console.log("전략:", profile.strategy, "/ 이력서 인식:", profile.hasResume ? "있음" : "없음");
console.log("");
rows.forEach(function (x) {
  console.log(String(x.r.score).padStart(3) + "점  " + x.job.title + " (" + x.job.company + ")");
  console.log("        겹치는 필수: " + (x.r.matchedRequired.join(", ") || "없음"));
  console.log("        부족한 필수: " + (x.r.missingRequired.join(", ") || "없음"));
  if (x.r.suggestions.length) {
    console.log("        채우면 오르는 폭: " + x.r.suggestions.map(function (s) {
      return s.term + " +" + s.gain;
    }).join(", "));
  }
});

console.log("");
console.log("=== 전체 공고에서 자주 빠지는 역량 (필수 2점, 우대 1점) ===");
Scorer.topGaps(profile, SAMPLE_JOBS, 5).forEach(function (g) {
  console.log("  " + g.term + " — 가중 합 " + g.weight);
});
