export const engineering: Record<string, string> = {}
function pair(en: string, ko: string) {
  const labels = ko.split('|')
  en.split('|').forEach((k, i) => {
    engineering[k] = labels[i] ?? k
  })
}
pair(
  'Factory Worker|Construction Worker|Electrical Technician|Maintenance Technician|Warehouse Worker|Chemical Plant Worker|Safety Inspector|Equipment Operator',
  '공장 작업자|건설 작업자|전기 기술자|정비 기술자|창고 작업자|화학공장 작업자|안전점검자|설비 운전자',
)
pair(
  'Fixed Guard|Movable Guard|Adjustable Guard|Interlocked Guard|Safety Cover|Safety Fence|Light Curtain|Area Scanner|Emergency Stop Button|Two-Hand Control Device|Presence Sensor',
  '고정식 방호장치|가동식 방호장치|조절식 방호장치|인터록 안전문|방호 덮개|안전 울타리|광전자식 방호장치|영역 스캐너|비상정지 버튼|양수조작식 장치|존재 감지기',
)
pair(
  'Safety Railing|Safety Net|Safety Harness|Lifeline|Scaffold|Work Platform|Safety Ladder|Toe Board|Opening Cover|Barricade|Scaffold Frame|Vertical Member|Horizontal Member|Brace|Base Plate',
  '안전난간|안전망|안전대|생명줄|비계|작업발판|안전사다리|발끝막이판|개구부 덮개|차단벽|비계 틀|수직재|수평재|가새|받침판',
)
pair(
  'Circuit Breaker|Overload Relay|Earth Leakage Circuit Breaker|Insulating Barrier|Lockout Device|Warning Sign|Warning Tag|Isolation Switch|Valve Lockout|Energy Indicator',
  '차단기|과부하 계전기|누전차단기|절연 격벽|잠금 장치|경고 표지|경고 태그|격리 스위치|밸브 잠금|에너지 표시기',
)
pair(
  'Fire Extinguisher|Fire Alarm|Smoke Detector|Heat Detector|Emergency Exit Sign|Emergency Lighting|Fire Door|Sprinkler|Emergency Exit|Assembly Point|Manual Alarm Button|Blocked Route',
  '소화기|화재 경보|연기감지기|열감지기|비상구 표지|비상조명|방화문|스프링클러|비상구|집결지|수동 발신기|통행 금지',
)
pair(
  'Safety Helmet|Safety Shoes|Safety Gloves|Safety Glasses|Face Shield|Earplugs|Earmuffs|Respirator|Protective Clothing|Full Body Harness',
  '안전모|안전화|안전장갑|보안경|보안면|귀마개|귀덮개|호흡보호구|보호복|전신 안전대',
)
pair(
  'Overhead Crane|Hoist|Mobile Crane|Forklift|Chain Block|Lifting Hook|Sling|Pallet|Industrial Cart|Training Load|Chemical Container|Manhole|Gas Monitor|Noise Meter|Acoustic Screen|Local Ventilation|Training Table|Roller|Lathe|Milling Machine|Grinding Machine|Drilling Machine|Cutting Machine|Industrial Mixer',
  '천장 크레인|호이스트|이동식 크레인|지게차|체인 블록|인양 후크|슬링|팔레트|운반 대차|가상 하중|화학 용기|맨홀|가스 측정기|소음계|방음벽|국소 환기|작업대|롤러|선반|밀링기|연삭기|드릴링기|절단기|혼합기',
)
pair(
  'Entanglement|Crushing|Pinch Point|Shearing|Cutting|Falling|Falling Object|Electrical Hazard|Thermal Hazard|Chemical Exposure|Fire Hazard|Noise Hazard|Ergonomic Hazard|Vehicle Collision|Restricted Area|In-running nip|Tangential nip|Confined Space',
  '회전말림점|협착점|끼임점|전단|절단점|추락|낙하물|전기 위험|열 위험|화학물질 노출|화재 위험|소음 위험|인간공학 위험|차량 충돌|접근 제한|물림점|접선물림점|밀폐공간',
)
pair(
  'Standing|Sitting|Bending|Twisting|Reaching|Lifting|Carrying|Repetitive Motion|Pose|Task|Elimination|Substitution|Engineering|Administrative|Matrix|Control|Orbit|First person|Third person',
  '서기|앉기|굽힘|비틀기|뻗기|들기|나르기|반복 동작|자세|작업|제거|대체|공학적 대책|관리적 대책|행렬|대책|궤도|1인칭|3인칭',
)
pair(
  'Mechanical Workshop Safety|Conveyor Factory Safety|Press Machine Safety|Construction Site Safety|Scaffold Safety Training|Electrical Control Room Safety|Chemical Storage Safety|Fire Evacuation Training|Confined Space Training|Warehouse and Forklift Safety|Industrial Robot Safety|Data Center Safety|Ergonomic Workplace|Integrated Risk Assessment|Virtual Industrial Safety Training Center',
  '기계 작업장 안전|컨베이어 공장 안전|프레스 안전|건설현장 안전|비계 안전교육|전기 제어실 안전|화학물질 보관 안전|화재 대피 훈련|밀폐공간 훈련|창고·지게차 안전|산업용 로봇 안전|데이터센터 안전|인간공학 작업장|통합 위험성평가|가상 산업안전체험교육장',
)
pair(
  'Exterior Wall|Interior Wall|Floor|Ceiling|Roof|Door|Window|Column|Beam|Stair|Partition|Office|Classroom|Residential Room|Conference Room|Mechanical Room|Electrical Room|Server Room|Warehouse|Factory|Corridor|Lobby',
  '외벽|내벽|바닥|천장|지붕|문|창문|기둥|보|계단|칸막이|사무실|교실|주거실|회의실|기계실|전기실|서버실|창고|공장|복도|로비',
)
pair(
  'Air Handling Unit|Fan Coil Unit|Supply Fan|Return Fan|Exhaust Fan|Fresh Air Unit|Air Filter|Air Damper|Air Diffuser|Air Grille|Ventilation Fan|Heat Recovery Ventilator|CO2 Sensor|Air Quality Sensor|Air Conditioner',
  '공조기|팬 코일 유닛|급기 팬|환기 팬|배기 팬|외기 처리기|공기 필터|댐퍼|디퓨저|그릴|환풍기|열회수 환기장치|이산화탄소 센서|공기질 센서|에어컨',
)
pair(
  'Residential HVAC System|Office Building HVAC|School Ventilation System|Commercial Building Cooling|Central Chilled Water System|Boiler Heating System|Cooling Tower Circulation System|Heat Pump Building System|Building Water Supply System|Small Data Center|Large Data Center Cooling|Smart Building Automation|Industrial Factory HVAC|Energy Efficient Building',
  '주택 공조|사무실 공조|학교 환기|상업건물 냉방|중앙 냉수 시스템|보일러 난방|냉각탑 순환|열펌프 건물|건물 급수|소형 데이터센터|대형 데이터센터 냉각|스마트 빌딩 제어|산업 공장 공조|고효율 건물',
)
pair(
  'Six-Axis Robot Arm|SCARA Assembly Robot|Cartesian Pick and Place|Conveyor Sorting Robot|Robotic Welding Cell|Automated Packaging Cell|Robot Palletizing System|AGV Material Transport|AMR Warehouse Navigation|Multi-Robot Assembly Line|PLC Controlled Robot Cell|Integrated Smart Factory',
  '6축 로봇팔|SCARA 조립 로봇|직교 로봇 집기·이송|컨베이어 분류 로봇|용접 셀|자동 포장 셀|로봇 적재|AGV 자재 운반|AMR 창고 주행|다중 로봇 조립라인|PLC 로봇 셀|통합 스마트 공장',
)
pair(
  'Workpiece|Obstacle|Restricted area|Safety gate|Light curtain|Charge dock|Workbench|Assembly station|Weld station|Inspection station|Storage rack|Safety fence|Area sensor|IK target|Revolute|Prismatic|Continuous|Fixed|Tool|Base|Frame|World|User|Joint',
  '작업물|장애물|제한 구역|안전문|광전자식 방호장치|충전소|작업대|조립대|용접대|검사대|저장 랙|안전 울타리|영역 센서|IK 목표|회전|직선|연속|고정|도구|기준|좌표계|세계|사용자|관절',
)
