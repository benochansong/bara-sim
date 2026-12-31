# STEP 58 · PI 수위 제어

[실행한 프롬프트](PROMPT.ko.md) · LAB → PI feedback

각 초 시작의 수위 오차로 명령을 정하고 같은 초 끝의 수위로 추종 오차를 누적했다. 장시간 포화 후 오차가 사라지는 사례, P 단독과 PI의 마지막 60초 평균 절대오차, 무이득을 검사했다. [PI 제어와 적분 포화](https://www.apmonitor.com/pdc/index.php/Main/QuizProportionalIntegralControl)를 참고했다. 제어 성능은 예제의 표본 간격과 수조 치수에 의존한다.

## 검증

[계산 및 가정](../../src/core/lab/cases/58.ts) · [수치 검증](../../tests/lab/58.mjs)

초기 입력으로 실행한 지표를 화면 순서대로 기록했다. 단위는 각 지표에 표시된다.

`STEP 58 PASS 2543.93 1.78045 0 58.9165`

`node tests/lab.mjs`로 등록된 전체 사례를 재검사한다. 해석실의 입력은 프로젝트에 공유되므로 초기값과 비교할 때는 입력 초기화를 사용한다.
