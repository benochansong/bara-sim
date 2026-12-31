# STEP 26 · 센서 채널과 단위 검증

[실행한 프롬프트](PROMPT.ko.md) · [플랫폼](../../README.md)

DYNAMICS → Signal analysis → Import CSV에서 구분자가 쉼표, 세미콜론 또는 탭인 파일을 연다. 기존 t_s와 a_m_s2 열이 함께 있으면 초와 m/s²로 즉시 읽는다. 그 외 파일은 처음 세 행을 보여 준다. 시간과 가속도 열 및 단위를 선택하고 필요한 경우 영점과 배율을 변경한다. 선택한 열의 미리보기를 확인한 다음 Apply record로 확정한다. Cancel import는 기존 데이터를 유지한다.

변환 순서는 (입력 − 영점) × 배율 × 단위 환산계수다. [NIST 표준중력](https://physics.nist.gov/cgi-bin/cuu/Value?gn=)에 따라 1 g = 9.80665 m/s²를 사용한다. mg는 표준중력의 1/1000이다. mm/s²의 환산계수는 0.001이다. 영점은 입력 열 단위다. 배율의 부호로 축 방향을 바꿀 수 있다.

- SI 내보내기는 초와 m/s² 두 열이다. 프로젝트와 비교용 JSON에는 변환된 단일 채널, 파일명, 원래 열 이름과 변환 설정을 저장한다. 비교 HTML에도 출처를 표시한다. 원본의 나머지 열은 저장하지 않는다.
- UTF-8, 최대 4 MB, 2~64열, 등간격 16~16,385행을 처리한다. 한 행에 하나의 표본이 필요하다. 인용부호 안의 구분자와 겹따옴표를 인식한다. 줄바꿈을 포함하는 필드나 소수점 쉼표는 지원하지 않는다. 표본 간격 상대 오차 한도는 10⁻⁵다.
- 2 ms 간격 → 500 Hz, 3 mg에서 2 mg를 빼고 배율 2를 적용한 0.0196133 m/s², 단위별 환산, 잘못된 열·시간·값, SI 왕복과 저장을 검사한다. 사용자가 선택한 단위나 장비의 교정 상태를 자동 인증하지 않는다.

`src/core/dynamics/instrument.ts`, `src/workspaces/dynamics/Instrument.tsx`와 기존 입력·보고서·테스트를 갱신했다.

수치 재현은 저장소에서 `node tests/dynamics.mjs`를 사용한다. Chrome 자동화는 `npm run build` 후 `node tests/browser.mjs dynamics26`로 실행한다.
