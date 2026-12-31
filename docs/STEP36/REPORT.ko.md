# STEP 36 · 배관 압력 손실

[실행한 프롬프트](PROMPT.ko.md) · LAB → Pipe head loss

[관로 수두 손실의 기본식](https://aquanuity.com/wp-content/uploads/2024/04/EPANET_USERS_MANUAL_2.2.0.pdf#page=32)을 따라 (fL/D + K)v²/(2g)를 계산한다. 천이 구간 2,000~4,000에서는 양 끝 마찰계수를 선형 연결한 근사식을 사용한다. 정지 시 수두 손실은 0이다. 층류 압력을 Hagen–Poiseuille 식과 대조하고 과도한 상대조도를 거부한다. 비압축성 단상 가정이며 기체 압축이나 상변화를 포함하지 않는다.

## 검증

[계산 및 가정](../../src/core/lab/cases/36.ts) · [수치 검증](../../tests/lab/36.mjs)

초기 입력으로 실행한 지표를 화면 순서대로 기록했다. 단위는 각 지표에 표시된다.

`STEP 36 PASS 22.4194 1.01859 101655 0.0201518`

`node tests/lab.mjs`로 등록된 전체 사례를 재검사한다. 해석실의 입력은 프로젝트에 공유되므로 초기값과 비교할 때는 입력 초기화를 사용한다.
