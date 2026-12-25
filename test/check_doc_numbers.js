#!/usr/bin/env node
// README 검증 표의 숫자가 검사 도구의 실제 출력과 맞는지 대조.
//
// 실행:  node test/check_doc_numbers.js
//        node test/check_doc_numbers.js --selftest   반대 방향 시험
//
// 왜 따로 있는가에 해당하는 설명
// 검사 도구들은 각자 통과·탐지 건수를 찍지만, README 표에 적어 둔 숫자와 맞춰
// 보지는 않습니다. 그래서 표의 수를 고쳐도(또는 규칙이 늘어 실제 수가 바뀌어도)
// 아무 검사가 실패하지 않습니다. 2026-12-06 에 확인했습니다.

'use strict';
const { execFileSync } = require('child_process');
const fs = require('fs');
const path = require('path');

const ROOT = path.dirname(__dirname);
const NL = String.fromCharCode(10);
const fails = [];
let checks = 0;

function ok(cond, msg) {
  checks += 1;
  if (!cond) fails.push(msg);
}

function run(rel) {
  return execFileSync(process.execPath, [path.join(ROOT, rel)], {
    cwd: ROOT, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'],
  });
}

// '| 이름 |' 으로 시작하는 표 줄의 결과 칸을 집어냅니다.
function resultCell(doc, label) {
  const head = '| ' + label + ' |';
  const hits = doc.split(/\r?\n/).filter((ln) => ln.startsWith(head));
  if (hits.length !== 1) {
    fails.push(`표 줄 '${label}' 이 ${hits.length}줄 있습니다(1줄이어야 합니다)`);
    return '';
  }
  const cells = hits[0].trim().replace(/^\||\|$/g, '').split('|').map((c) => c.trim());
  if (cells.length < 3) {
    fails.push(`표 줄 '${label}' 에 칸이 ${cells.length}개뿐입니다`);
    return '';
  }
  return cells[2];
}

// 문자열에서 n 번째 정수를 꺼냅니다.
function nums(text) {
  return (text.match(/\d+/g) || []).map(Number);
}

function main() {
  const doc = fs.readFileSync(path.join(ROOT, 'README.md'), 'utf8');

  const scorer = nums(/통과 (\d+)건 \/ 실패 (\d+)건/.exec(run('test/scorer.test.js'))[0]);
  const mut = nums(/(\d+)개 중 (\d+)개를 테스트가 잡아냈습니다\. 기대와 다른 사례 (\d+)개/
    .exec(run('test/selftest_mutations.js'))[0]);
  const rerunOut = run('verify_rerun.js');
  const rerunSelf = nums(/(\d+)개 중 (\d+)개를 확인이 잡아낸다고 기대했습니다/
    .exec(run('test/selftest_rerun.js'))[0]);
  const nScripts = nums(/스크립트 (\d+)개를 두 조건/.exec(rerunOut)[0])[0];
  const nJobs = nums(/회사 이름 (\d+)건 전부 가상 표기/.exec(rerunOut)[0])[0];

  ok(scorer[1] === 0, `scorer.test.js 에 실패가 ${scorer[1]}건 있습니다`);
  ok(mut[2] === 0, `selftest_mutations.js 에 기대와 다른 사례가 ${mut[2]}건 있습니다`);

  const rows = [
    ['규칙이 의도대로 동작', [scorer[0]], '통과 건수'],
    ['그 테스트가 실제로 무엇을 막는지', [mut[0], mut[1], mut[2]], '변형 탐지'],
    ['같은 입력에 같은 출력', [nScripts], '스크립트 수'],
    ['예제 데이터가 가상이고 결측이 없음', [nJobs], '공고 수'],
    ['그 확인이 어긋남을 잡아냄', [rerunSelf[1], 0], '재실행 역방향'],
  ];
  for (const [label, want, name] of rows) {
    const cell = resultCell(doc, label);
    if (!cell) { ok(false, `${name}: 결과 칸을 집어내지 못했습니다`); continue; }
    const got = nums(cell);
    ok(got.length === want.length,
      `${name}: 결과 칸의 숫자가 ${got.length}개인데 ${want.length}개를 기대했습니다 (${cell})`);
    want.forEach((w, i) => {
      ok(got[i] === w, `${name}[${i}]: README ${got[i]} != 실제 ${w}`);
    });
  }

  // 변경 가짓수는 결과 칸이 아니라 방법 칸에 적혀 있습니다.
  const mline = doc.split(NL).filter((ln) => ln.startsWith('| 그 확인이 어긋남을 잡아냄 |'));
  if (mline.length !== 1) {
    fails.push(`'그 확인이 어긋남을 잡아냄' 줄이 ${mline.length}줄 있습니다`);
  } else {
    const m = new RegExp('([0-9]+)가지 변경').exec(mline[0]);
    ok(m !== null, "방법 칸에서 'N가지 변경' 을 찾지 못했다");
    if (m) ok(Number(m[1]) === rerunSelf[0],
      `변경 가짓수: README ${m[1]} != 실제 ${rerunSelf[0]}`);
  }

  if (fails.length) {
    console.log(`README 검증 표 대조 실패 ${fails.length}건 / 검사 ${checks}개`);
    fails.forEach((f) => console.log('  -', f));
    return 1;
  }
  console.log(`README 검증 표 ${checks}개 전부 검사 도구의 실제 출력과 일치`);
  return 0;
}

function selftest() {
  const src = path.join(ROOT, 'README.md');
  const orig = fs.readFileSync(src, 'utf8');
  const me = __filename;
  const base = require('child_process').spawnSync(process.execPath, [me],
    { cwd: ROOT, encoding: 'utf8' });
  if (base.status !== 0) {
    console.log('기준 상태에서 이미 실패합니다. 시험이 뜻을 갖지 못합니다');
    console.log(base.stdout);
    return 1;
  }
  const cases = [
    ['| 58건 통과 |', '| 99건 통과 |', '통과 건수'],
    ['**17건 중 15건 탐지', '**99건 중 15건 탐지', '변형 전체 수'],
    ['17건 중 15건 탐지', '17건 중 99건 탐지', '변형 탐지 수'],
    ['| 스크립트 3개 일치 |', '| 스크립트 9개 일치 |', '스크립트 수'],
    ['| 공고 6건 통과 |', '| 공고 9건 통과 |', '공고 수'],
    ['| 5건 탐지, 기대와 다른 사례 0건 |', '| 9건 탐지, 기대와 다른 사례 0건 |',
      '재실행 탐지 수'],
  ];
  let caught = 0; let skipped = 0;
  try {
    for (const [a, b, label] of cases) {
      const n = orig.split(a).length - 1;
      if (n !== 1) { console.log(`  건너뜀  ${label} ('${a}' 가 ${n}번)`); skipped += 1; continue; }
      fs.writeFileSync(src, orig.replace(a, b), 'utf8');
      const r = require('child_process').spawnSync(process.execPath, [me],
        { cwd: ROOT, encoding: 'utf8' });
      const hit = r.status !== 0;
      if (hit) caught += 1;
      console.log(`  ${hit ? '잡음  ' : '못 잡음'}  ${label}`);
    }
  } finally {
    fs.writeFileSync(src, orig, 'utf8');
  }
  const want = cases.length - skipped;
  console.log(`반대 방향 시험 ${caught} / ${want}`);
  return caught === want && skipped === 0 ? 0 : 1;
}

process.exit(process.argv.includes('--selftest') ? selftest() : main());
