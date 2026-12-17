/* ============================================================
   sample_jobs.js — 데모용 가상 공고 6건
   ------------------------------------------------------------
   실제 채용 공고가 아닙니다. 회사명·조건은 엔진 동작을 보이기 위해 지은 값이고,
   연봉은 넣지 않았습니다. 엔진이 요구하는 형태만 보여 주는 것이 목적입니다.

   공고 하나의 형태
     id         구분용 문자열
     company    회사명(표시용. 점수에 쓰이지 않음)
     title      직무명(표시용)
     required   필수 역량. 충족률에 가중치 0.6
     preferred  우대 역량. 가중치 0.3
     keywords   그 외 언급 키워드. 가중치 0.1
   ============================================================ */
"use strict";

var SAMPLE_JOBS = [
  {
    id: "sample-1", company: "가상 A사", title: "데이터 분석가",
    required: ["python", "sql", "통계"],
    preferred: ["대시보드", "a/b 테스트"],
    keywords: ["지표 설계", "리포팅"]
  },
  {
    id: "sample-2", company: "가상 B사", title: "ML 엔지니어",
    required: ["python", "머신러닝", "pytorch"],
    preferred: ["mlops", "docker"],
    keywords: ["실험 관리"]
  },
  {
    id: "sample-3", company: "가상 C사", title: "의료영상 AI 연구원",
    required: ["딥러닝", "의료영상", "python"],
    preferred: ["segmentation", "디지털 병리"],
    keywords: ["dicom"]
  },
  {
    id: "sample-4", company: "가상 D사", title: "생체신호 분석",
    required: ["생체신호", "시계열", "python"],
    preferred: ["심박변이도", "신호처리"],
    keywords: ["웨어러블"]
  },
  {
    id: "sample-5", company: "가상 E사", title: "바이오인포매틱스",
    required: ["ngs", "python", "linux"],
    preferred: ["r", "워크플로"],
    keywords: ["변이검출"]
  },
  {
    id: "sample-6", company: "가상 F사", title: "데이터 엔지니어",
    required: ["sql", "airflow", "spark"],
    preferred: ["kubernetes", "aws"],
    keywords: ["파이프라인"]
  }
];

if (typeof module !== "undefined" && module.exports) {
  module.exports = SAMPLE_JOBS;
} else {
  window.SAMPLE_JOBS = SAMPLE_JOBS;
}
