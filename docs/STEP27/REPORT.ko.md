# STEP 27 · 재표본화와 대역 제한

[실행한 프롬프트](PROMPT.ko.md) · [플랫폼](../../README.md)

Signal analysis에서 파일을 읽고 Resample을 연다. Match model은 현재 계산 표본율을 복사하며 두 표본율 중 작은 값의 40%로 차단 주파수를 설정한다. 목표값을 직접 바꿀 수 있다. 미리보기는 같은 시각에서 원본의 선형 보간값과 필터 적용값을 보여 준다. Apply filter를 누르면 FFT와 Compare의 CSV 기준에 적용한다. Filtered CSV는 처리 결과, Export SI는 원본이다. Use raw data로 복원할 수 있다.

적용 시 목표 표본율을 숫자로 저장하므로 이후 모델 표본율을 바꾸더라도 처리본은 유지된다. 다시 일치시키려면 Match model을 사용한다. CSV를 교체하거나 제거하면 필터를 초기화한다. 비교 JSON은 원자료와 설정, 사용된 결과를 포함하며 HTML에도 처리 조건을 표기한다.

[재표본화 시 저역통과 처리 원리](https://docs.scipy.org/doc/scipy/reference/generated/scipy.signal.resample_poly.html)를 참고해 각 출력 시각에서 Blackman 창을 씌운 sinc 보간을 직접 계산한다. 차단 주파수는 입력 및 출력 표본율의 45% 이하로 제한한다. 반폭 R은 8 × 입력 표본율 / 차단 주파수를 올림한 값이다. R ≤ 512와 입력 길이 ≥ 2R + 1을 요구한다. 위상별 가중치 합을 1로 정규화한다. 양 끝은 반사 연장하므로 처음과 마지막 R개 입력 표본에 해당하는 구간의 해석에 주의한다. 출력은 첫 표본 시각부터 원래 끝 시각 이하의 마지막 격자까지 16~16,385개다. 계산량은 출력당 최대 1,025개 항이다.

1,024 Hz에서 DC 2와 32 Hz 코사인, 224 Hz 사인 가속도를 더하고 96 Hz 차단, 256 Hz 출력으로 시험했다. 양쪽 출력 표본 30개씩을 제외했을 때 DC와 32 Hz 성분의 합에 대한 최대 절대 오차는 1.72×10⁻⁵ m/s² 미만이었다. 411.2 Hz 변환에서 상수와 시간 범위를 확인했다. 이미 원본에 접힌 신호를 복원하거나 높은 표본율만으로 대역폭을 늘릴 수는 없다.

`src/core/dynamics/resample.ts`, `src/workspaces/dynamics/Conditioning.tsx`와 설정·신호·비교·보고서·테스트를 변경했다.

수치 재현은 저장소에서 `node tests/dynamics.mjs`를 사용한다. Chrome 자동화는 `npm run build` 후 `node tests/browser.mjs dynamics27`로 실행한다.
