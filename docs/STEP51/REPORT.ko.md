# STEP 51 · 펌프 성능곡선

[실행한 프롬프트](PROMPT.ko.md) · LAB → Pump curves

CSV는 flow_Lps,head_m,efficiency_pct 헤더와 3~500개의 양수 시험점으로 구성한다. 유량은 증가하고 양정은 일정하거나 감소해야 한다. 유량과 양정을 속도비와 그 제곱으로 환산하고 종합 효율로 전력을 계산한다. 입력값의 단위나 순서가 틀리면 기존 곡선을 유지한다. 보간 중점, 반속에서의 전력비 1/8, 범위 밖 오류를 검사했다. 제조사 자료를 내장하지 않았으며, 초기값은 가상의 시험 데이터다. [Hydraulic Institute의 곡선 및 상사 법칙](https://datatool.pumps.org/pump-fundamentals/pump-curves.html)을 참고했다.

## 검증

[계산 및 가정](../../src/core/lab/cases/51.ts) · [수치 검증](../../tests/lab/51.mjs)

초기 입력으로 실행한 지표를 화면 순서대로 기록했다. 단위는 각 지표에 표시된다.

`STEP 51 PASS 27 79 4.68291 16`

`node tests/lab.mjs`로 등록된 전체 사례를 재검사한다. 해석실의 입력은 프로젝트에 공유되므로 초기값과 비교할 때는 입력 초기화를 사용한다.
