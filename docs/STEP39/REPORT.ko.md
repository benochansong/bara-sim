# STEP 39 · 배관 수격 과도응답

[실행한 프롬프트](PROMPT.ko.md) · LAB → Pressure waves

[저수조와 말단 밸브의 수격 파동](https://projekter.aau.dk/projekter/files/281130695/Modelling_of_a_Two_Phase_Water_Hammer.pdf#page=11)을 단상 무마찰식으로 단순화했다. Δx = L/40, Δt = Δx/a로 두 특성량 Δp ± ρav를 한 칸씩 이동한다. 상류 Δp는 0이며 밸브 유속은 선형으로 줄어든다. 순간 폐쇄는 0초 직후를 첫 행에 기록한다. 초기 ρav와 2L/a 뒤의 반사를 대조한다. 음의 변화량은 절대압력이 아니다. 배관 압력 등급 판정이나 실제 밸브 명령에 사용할 수 없다.

## 검증

[계산 및 가정](../../src/core/lab/cases/39.ts) · [수치 검증](../../tests/lab/39.mjs)

초기 입력으로 실행한 지표를 화면 순서대로 기록했다. 단위는 각 지표에 표시된다.

`STEP 39 PASS 1016.55 -1016.55 0.4 1016.55`

`node tests/lab.mjs`로 등록된 전체 사례를 재검사한다. 해석실의 입력은 프로젝트에 공유되므로 초기값과 비교할 때는 입력 초기화를 사용한다.
