# STEP 23 · 변동하중 피로 비교

[실행한 프롬프트](PROMPT.ko.md) · [플랫폼](../../README.md)

DYNAMICS → Fatigue에서 연결부를 가상 축 부재로 보고 센서 바로 아래 연결의 탄성력을 사용한다. 응력(MPa)은 초기 응력에 응력집중계수 × 탄성력(N) / 면적(mm²)을 더한 값이다. 지지부 감쇠력, 다축 응력 및 외부 가속도는 여기에 포함되지 않는다.

[레인플로우 집계 원리와 공개 예제](https://www.mathworks.com/help/signal/ref/rainflow.html)를 참고했다. 평탄부와 중간점을 제거한 뒤 최근 범위가 앞 범위를 감싸면 내부의 전 사이클 혹은 시작 경계의 반 사이클을 집계한다. 끝에 남은 구간은 각각 반 사이클로 처리한다. 시간 좌표는 쌍을 이루는 반전점의 시각이다.

[평균응력 보정](https://help.altair.com/hwdesktop/hlife/topics/solvers/os/analysis_fatigue_stress_life_approach_r.htm)을 선택하면 σₑ = σₐ / (1 − max(0, σₘ)/Sᵤ)를 사용한다. σₐ는 응력 범위의 반이다. 블록당 손상은 Σ (nᵢ/Nref) × (σₑᵢ/Sref)ᵐ 이고 누적값은 독립 블록 수를 곱한다. 블록을 이어 붙여 경계 사이클까지 재구성한 값과는 다를 수 있다. 인장 측 최대 응력 또는 기준 진폭이 가정 인장강도 이상이면 집계를 거부한다.

공개 반전점 예제의 7개 집계 항목에서 범위·평균·횟수를 대조한다. 기준 진폭 100 MPa, 기준 10⁶회에서 −100 → 100 → −100 MPa의 블록 손상은 10⁻⁶이다. 인장 평균응력 100 MPa, 인장강도 400 MPa, 지수 4이면 보정 배수는 (4/3)⁴이다. 단조 이력, 상수 이력, 반복수와 초과 입력도 검사한다.

이상화한 단일 기울기 곡선과 선형 누적 가정이며 실제 수명, 재료 허용치 또는 안전성을 제공하지 않는다. `src/core/dynamics/fatigue.ts`, `src/workspaces/dynamics/Fatigue.tsx`, 입력 모델, 화면 등록 및 테스트를 추가·갱신했다.

수치 재현은 저장소에서 `node tests/dynamics.mjs`를 사용한다. Chrome 자동화는 `npm run build` 후 `node tests/browser.mjs dynamics23`로 실행한다.
