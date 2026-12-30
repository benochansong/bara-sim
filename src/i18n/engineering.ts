export const engineering: Record<string, string> = {}
pair(
  'mode|camera|split|Operations|Long-term|Network|aircraft|architecture|empty Kg|max Kg|payload Kg|seats|people|person Kg|cargo Kg|span M|area M2|alpha|cd|camber|thickness|flap|spoiler|aileron|rudder|elevator|rotors|diameter M|rpm|reverse|motor KW|efficiency|cruise MS|limit MS|aux KW|pack KWh|pack Wh Kg|voltage|soc|health|reserve|discharge KW|charge KW|charge Efficiency|temp C|height M|heading|throttle|climb MS|depart S|fare|hours|inspect H|maintenance|inside|explode',
  '모드|시점|분할 화면|운영|장기 분석|네트워크|항공기|기체 형식|공허 kg|최대 kg|탑재 kg|좌석|인원|체중 kg|화물 kg|날개폭 m|면적 m²|받음각 °|항력계수|캠버|두께|플랩|스포일러|보조익|방향타|승강타|로터 수|직경 m|회전수 rpm|역회전|모터 kW|효율|순항 m/s|최대 m/s|보조 kW|팩 kWh|팩 Wh/kg|전압 V|잔량 %|건강도|예비 %|방전 kW|충전 kW|충전 효율|온도 °C|고도 m|방향 °|출력|상승 m/s|출발 초|운임|시간|점검 주기 h|정비 중|내부 보기|분해 보기',
)
pair(
  'enabled|latitude|longitude|zone|day|hour|density|direction|speed|dni|wind MS|cloud|demand|flow|policy|import KW|export KW|peak KW|response|grid Kg KWh|interval|panel|pv Eff|count|rated KW|eff|gamma|tracking|tilt|azimuth|track W|shade|site M2|spacing M|aisles|hub M|blades|cp|cut In|rated MS|cut Out|curve|head M|flow M3s|volume M3|inflow|capacity KWh|standby KW|charge Eff|discharge Eff|source|priority|base KW|branch|length Km|primary V|turns|line KW|transform Eff|reactance|Fixed|Single|Dual|Critical|Essential|Flexible|Deferrable|Grid connected|Islanded|Renewable priority|Cost|Peak shaving|Backup',
  '활성|위도|경도|시간대|연중 일수|시각|밀도|풍향 °|배속|직달 W/m²|풍속 m/s|운량|수요 계수|유량 계수|배분 전략|구매 kW|판매 kW|피크 kW|수요 감축률|계통 kg/kWh|간격 분|패널|모듈 효율|개수|정격 kW|효율|온도계수|추적|경사 °|방위각 °|추적 W|음영률|부지 m²|간격 m|통로 비율|허브 m|날개 수|출력계수|기동 m/s|정격 m/s|정지 m/s|출력곡선|낙차 m|유량 m³/s|저수량 m³|유입 m³/s|용량 kWh|대기 kW|충전 효율|방전 효율|출처|우선순위|기본 kW|분기|길이 km|1차 전압 V|권수비|선로 kW|변압 효율|리액턴스|고정|단축|양축|중요|필수|유연|이연|계통 연계|독립운전|재생 우선|비용|피크 저감|예비',
)
pair(
  'Parked|Boarding|Pre-flight|Takeoff|Climb|Hover|Transition|Cruise|Descent|Approach|Landing|Disembarking|Charging|Complete|Unavailable|Cancelled|Route|Hold|Land|Wing|Multi|Tilt|Separation|Maintenance|Overload|Energy / wind|Port power deficit|Unserved demand|Balance failure|Busbar|Grid Connection Point|Solar Array|Photovoltaic Panel|Solar Tracker|Wind Turbine|ESS Container|Data Center|EV Charging Station|UAM Vertiport|Hydroelectric Generator|Pumped Hydro Storage|Commercial Building|Residential Building|Passenger Air Taxi|Light Aircraft|Electric Aircraft|Quadcopter|Lift and Cruise eVTOL|Tiltrotor eVTOL|Urban Vertiport|Regional Vertiport|Rural Vertiport|Flight Waypoint|Restricted Zone',
  '주기|탑승|출발 준비|이륙|상승|정지비행|전환|순항|하강|접근|착륙|하차|충전|완료|사용 불가|취소|경로|유지|착륙|고정익|다중 로터|틸트|접근 경고|정비|과적|에너지·바람|버티포트 전력 부족|전력 공급 부족|수급 불일치|모선|계통 접속점|태양광 배열|태양광 패널|태양광 추적기|풍력 터빈|ESS 컨테이너|데이터센터|전기차 충전소|버티포트|수력 발전기|양수 저장|상업 건물|주거 건물|여객 에어택시|경항공기|전기 항공기|쿼드콥터|양력·순항 분리형 eVTOL|틸트로터 eVTOL|도심 버티포트|지역 버티포트|농촌 버티포트|비행 경유점|제한 구역',
)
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
