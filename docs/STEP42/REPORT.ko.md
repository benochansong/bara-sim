# STEP 42 · 완전혼합 축열조

[실행한 프롬프트](PROMPT.ko.md) · LAB → Mixed tank

[혼합식 축열조의 에너지 수지](https://energyplus.net/assets/nrel_custom/pdfs/pdfs_v22.2.0/EngineeringReference.pdf#page=1543)를 바탕으로 C dT/dt = P + UA(T외기−T) + ṁcp(T유입−T)를 해석적으로 적분한다. 물의 밀도 1 kg/L, 비열 4,180 J/(kg·K)을 가정한다. 0~100°C 미만 범위로 제한하고 평형, 자연 냉각, 총열량 잔차를 검증한다.

## 검증

[계산 및 가정](../../src/core/lab/cases/42.ts) · [수치 검증](../../tests/lab/42.mjs)

초기 입력으로 실행한 지표를 화면 순서대로 기록했다. 단위는 각 지표에 표시된다.

`STEP 42 PASS 26.4767 1.0527 87.3337 7.10543e-15`

`node tests/lab.mjs`로 등록된 전체 사례를 재검사한다. 해석실의 입력은 프로젝트에 공유되므로 초기값과 비교할 때는 입력 초기화를 사용한다.
