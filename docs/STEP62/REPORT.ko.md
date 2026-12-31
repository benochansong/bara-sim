# STEP 62 · 태양광 발전

[실행한 프롬프트](PROMPT.ko.md) · LAB → Solar production

일조 구간에 코사인 일사량을 두고 25°C를 기준으로 출력을 보정했다. 무일사, 정오 대칭, 온도 상승에 따른 출력 감소와 인버터 제한 수지를 검사했다. [pvlib의 PVWatts 직류 출력식](https://pvlib-python.readthedocs.io/en/v0.5.0/generated/pvlib.pvsystem.pvwatts_dc.html)을 참고했다. 일사량과 셀 온도는 단순 가정이며 기상 예보와 음영을 사용하지 않는다.

## 검증

[계산 및 가정](../../src/core/lab/cases/62.ts) · [수치 검증](../../tests/lab/62.mjs)

초기 입력으로 실행한 지표를 화면 순서대로 기록했다. 단위는 각 지표에 표시된다.

`STEP 62 PASS 362.96 380.373 2.19751 50.769`

`node tests/lab.mjs`로 등록된 전체 사례를 재검사한다. 해석실의 입력은 프로젝트에 공유되므로 초기값과 비교할 때는 입력 초기화를 사용한다.
